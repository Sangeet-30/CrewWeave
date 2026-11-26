import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'http';
import request from 'supertest';
import mongoose from 'mongoose';
import { io as ioClient } from 'socket.io-client';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/database.js';
import { corsOptions } from '../config/cors.js';
import { initSocket, validateSocketOrigin } from '../sockets/socketHandler.js';
import { generateAccessToken } from '../utils/jwt.js';
import User from '../models/User.js';
import Workspace from '../models/Workspace.js';
import WorkspaceMember, { ROLES } from '../models/WorkspaceMember.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectSocket(baseUrl, { token, origin, referer, transports = ['polling', 'websocket'], extraHeaders = {} } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { ...extraHeaders };
    if (token) headers.cookie = `accessToken=${token}`;
    if (origin !== undefined) headers.origin = origin;
    if (referer !== undefined) headers.referer = referer;

    const client = ioClient(baseUrl, {
      forceNew: true,
      transports,
      reconnection: false,
      timeout: 5000,
      extraHeaders: headers,
    });

    const onConnect = () => {
      cleanup();
      resolve(client);
    };
    const onError = (err) => {
      cleanup();
      try {
        client.disconnect();
      } catch {
        // Ignore cleanup disconnect failure
      }
      reject(err);
    };
    const cleanup = () => {
      client.off('connect', onConnect);
      client.off('connect_error', onError);
    };

    client.on('connect', onConnect);
    client.on('connect_error', onError);
  });
}

function emitWithAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (response) => resolve(response));
  });
}

function collectEvents(socket, eventNames) {
  const received = [];
  for (const name of eventNames) {
    socket.on(name, (payload) => {
      received.push({ event: name, payload });
    });
  }
  return received;
}

function waitForEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for event "${eventName}"`));
    }, timeoutMs);
    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(eventName, handler);
  });
}

describe('Socket.IO Project-Room Authorization, Event Isolation & Origin Hardening', () => {
  let httpServer;
  let ioServer;
  let baseUrl;
  const openClients = [];

  let ownerUser;
  let memberA;
  let memberB;
  let managerOutsider;
  let managerInsider;
  let outsideWsUser;

  let ws1;
  let ws2;
  let projectA;
  let projectB;
  let taskInA;

  let ownerToken;
  let memberAToken;
  let memberBToken;
  let managerOutsiderToken;
  let managerInsiderToken;
  let outsideWsToken;

  const csrfToken = 'socket_sec_csrf';

  const trackClient = (client) => {
    openClients.push(client);
    return client;
  };

  const authHeadersFor = (userToken) => ({
    cookie: [`accessToken=${userToken}`, `csrfToken=${csrfToken}`],
    csrf: csrfToken,
  });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await connectDB();

    httpServer = http.createServer(app);
    ioServer = initSocket(httpServer, corsOptions);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', resolve);
    });
    const addr = httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const passwordHash = await User.hashPassword('Password123!');
    [ownerUser, memberA, memberB, managerOutsider, managerInsider, outsideWsUser] = await User.create([
      { name: 'Socket Owner', email: 'sock-owner@test.io', passwordHash },
      { name: 'Project Member A', email: 'sock-member-a@test.io', passwordHash },
      { name: 'Outsider Member B', email: 'sock-member-b@test.io', passwordHash },
      { name: 'Outsider Manager', email: 'sock-mgr-out@test.io', passwordHash },
      { name: 'Insider Manager', email: 'sock-mgr-in@test.io', passwordHash },
      { name: 'Other Workspace User', email: 'sock-other-ws@test.io', passwordHash },
    ]);

    ws1 = await Workspace.create({ name: 'Socket Security WS 1', owner: ownerUser._id });
    ws2 = await Workspace.create({ name: 'Socket Security WS 2', owner: outsideWsUser._id });

    await WorkspaceMember.create([
      { workspace: ws1._id, user: ownerUser._id, role: ROLES.OWNER },
      { workspace: ws1._id, user: memberA._id, role: ROLES.MEMBER },
      { workspace: ws1._id, user: memberB._id, role: ROLES.MEMBER },
      { workspace: ws1._id, user: managerOutsider._id, role: ROLES.MANAGER },
      { workspace: ws1._id, user: managerInsider._id, role: ROLES.MANAGER },
      { workspace: ws2._id, user: outsideWsUser._id, role: ROLES.OWNER },
      // Also make memberA a member of ws2 for cross-workspace switch tests
      { workspace: ws2._id, user: memberA._id, role: ROLES.MEMBER },
    ]);

    // Project A inside ws1: includes ownerUser, memberA, managerInsider (excludes memberB & managerOutsider)
    projectA = await Project.create({
      workspace: ws1._id,
      name: 'Confidential Project A',
      description: 'Top secret roadmap',
      owner: ownerUser._id,
      manager: managerInsider._id,
      managers: [managerInsider._id],
      members: [ownerUser._id, managerInsider._id, memberA._id],
    });

    // Project B inside ws2
    projectB = await Project.create({
      workspace: ws2._id,
      name: 'Workspace 2 Project B',
      owner: outsideWsUser._id,
      members: [outsideWsUser._id, memberA._id],
    });

    taskInA = await Task.create({
      workspace: ws1._id,
      project: projectA._id,
      title: 'Confidential Task A',
      status: 'todo',
      priority: 'high',
      reporter: ownerUser._id,
      assignee: memberA._id,
    });

    ownerToken = generateAccessToken(ownerUser);
    memberAToken = generateAccessToken(memberA);
    memberBToken = generateAccessToken(memberB);
    managerOutsiderToken = generateAccessToken(managerOutsider);
    managerInsiderToken = generateAccessToken(managerInsider);
    outsideWsToken = generateAccessToken(outsideWsUser);
  }, 60000);

  afterEach(() => {
    while (openClients.length > 0) {
      const c = openClients.pop();
      try {
        c.removeAllListeners();
        c.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  });

  afterAll(async () => {
    if (ioServer) {
      await new Promise((resolve) => ioServer.close(resolve));
    } else if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await disconnectDB();
  }, 30000);

  describe('A. Project-Room Authorization & Membership Revocation', () => {
    it('allows authorized project member, assigned manager, and workspace owner to join Project A, while rejecting outsiders and invalid IDs', async () => {
      const sockA = trackClient(await connectSocket(baseUrl, { token: memberAToken }));
      const sockMgrIn = trackClient(await connectSocket(baseUrl, { token: managerInsiderToken }));
      const sockOwner = trackClient(await connectSocket(baseUrl, { token: ownerToken }));
      const sockB = trackClient(await connectSocket(baseUrl, { token: memberBToken }));
      const sockMgrOut = trackClient(await connectSocket(baseUrl, { token: managerOutsiderToken }));
      const sockOtherWs = trackClient(await connectSocket(baseUrl, { token: outsideWsToken }));

      // Require active workspace before allowing any project-room join (even for authorized users)
      const noWorkspaceRes = await emitWithAck(sockA, 'join_project', projectA._id.toString());
      expect(noWorkspaceRes.ok).toBe(false);

      // Authorized joins after joining active workspace
      expect(await emitWithAck(sockA, 'join_workspace', ws1._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockMgrIn, 'join_workspace', ws1._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockOwner, 'join_workspace', ws1._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockB, 'join_workspace', ws1._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockMgrOut, 'join_workspace', ws1._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockOtherWs, 'join_workspace', ws2._id.toString())).toMatchObject({ ok: true });

      expect(await emitWithAck(sockA, 'join_project', projectA._id.toString())).toMatchObject({
        ok: true,
        projectId: projectA._id.toString(),
      });
      expect(await emitWithAck(sockMgrIn, 'join_project', projectA._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockOwner, 'join_project', projectA._id.toString())).toMatchObject({ ok: true });

      // Account B (same workspace, outside Project A) is rejected
      const resB = await emitWithAck(sockB, 'join_project', projectA._id.toString());
      expect(resB.ok).toBe(false);

      // Manager outside Project A is rejected (permission policy requires explicit project assignment)
      const resMgrOut = await emitWithAck(sockMgrOut, 'join_project', projectA._id.toString());
      expect(resMgrOut.ok).toBe(false);

      // User from another workspace is rejected
      const resOtherWs = await emitWithAck(sockOtherWs, 'join_project', projectA._id.toString());
      expect(resOtherWs.ok).toBe(false);

      // Invalid project IDs are rejected cleanly
      const resInvalid = await emitWithAck(sockA, 'join_project', 'invalid-project-id');
      expect(resInvalid.ok).toBe(false);
      const resMissing = await emitWithAck(sockA, 'join_project', new mongoose.Types.ObjectId().toString());
      expect(resMissing.ok).toBe(false);

      // Confirm unauthorized sockets are not in project:<projectA> room on server
      const roomSockets = await ioServer.in(`project:${projectA._id.toString()}`).fetchSockets();
      const joinedUserIds = roomSockets.map((s) => s.userId);
      expect(joinedUserIds).toContain(memberA._id.toString());
      expect(joinedUserIds).toContain(managerInsider._id.toString());
      expect(joinedUserIds).toContain(ownerUser._id.toString());
      expect(joinedUserIds).not.toContain(memberB._id.toString());
      expect(joinedUserIds).not.toContain(managerOutsider._id.toString());
      expect(joinedUserIds).not.toContain(outsideWsUser._id.toString());
    });

    it('cleans up stale project rooms on workspace switching and blocks cross-workspace project joins', async () => {
      const sockA = trackClient(await connectSocket(baseUrl, { token: memberAToken }));

      expect(await emitWithAck(sockA, 'join_workspace', ws1._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(sockA, 'join_project', projectA._id.toString())).toMatchObject({ ok: true });

      // Joining Project B (ws2) while active workspace is ws1 is blocked
      const crossJoin = await emitWithAck(sockA, 'join_project', projectB._id.toString());
      expect(crossJoin.ok).toBe(false);

      // Switching active workspace to ws2 automatically evicts Project A from ws1
      expect(await emitWithAck(sockA, 'join_workspace', ws2._id.toString())).toMatchObject({ ok: true });
      const projASockets = await ioServer.in(`project:${projectA._id.toString()}`).fetchSockets();
      expect(projASockets.some((s) => s.userId === memberA._id.toString())).toBe(false);

      // Now joining Project B inside active ws2 succeeds
      expect(await emitWithAck(sockA, 'join_project', projectB._id.toString())).toMatchObject({ ok: true });
    });

    it('prevents workspace switching race conditions when an earlier join resolves after a newer join, leave, or failed switch', async () => {
      const sockRace = trackClient(await connectSocket(baseUrl, { token: memberAToken }));

      // Simulate slow DB lookup for ws1 while ws2 resolves immediately
      const realFindOne = WorkspaceMember.findOne.bind(WorkspaceMember);
      let releaseSlowWs1Lookup;
      const slowWs1Gate = new Promise((resolve) => {
        releaseSlowWs1Lookup = resolve;
      });
      let ws1LookupEnteredResolve;
      const ws1LookupEntered = new Promise((resolve) => {
        ws1LookupEnteredResolve = resolve;
      });

      const findOneSpy = vi.spyOn(WorkspaceMember, 'findOne').mockImplementation(async (query, ...rest) => {
        const res = await realFindOne(query, ...rest);
        if (String(query?.workspace) === ws1._id.toString() && String(query?.user) === memberA._id.toString()) {
          ws1LookupEnteredResolve?.();
          await slowWs1Gate;
        }
        return res;
      });

      try {
        // 1. Fire slow join_workspace(ws1), wait until DB query is in flight, then switch quickly to ws2
        const staleJoinWs1Promise = emitWithAck(sockRace, 'join_workspace', ws1._id.toString());
        await ws1LookupEntered;

        const fastJoinWs2Res = await emitWithAck(sockRace, 'join_workspace', ws2._id.toString());
        expect(fastJoinWs2Res).toMatchObject({ ok: true, workspaceId: ws2._id.toString() });

        // Join Project B inside ws2 while ws1 is still pending
        expect(await emitWithAck(sockRace, 'join_project', projectB._id.toString())).toMatchObject({ ok: true });

        // Release slow ws1 lookup AFTER ws2 has already completed
        releaseSlowWs1Lookup();
        const staleJoinWs1Res = await staleJoinWs1Promise;
        expect(staleJoinWs1Res.ok).toBe(false);
        expect(staleJoinWs1Res.stale).toBe(true);

        // Server room state MUST remain strictly in ws2 & projectB (stale ws1 must NOT overwrite)
        const ws1Sockets = await ioServer.in(`workspace:${ws1._id.toString()}`).fetchSockets();
        const ws2Sockets = await ioServer.in(`workspace:${ws2._id.toString()}`).fetchSockets();
        const projBSockets = await ioServer.in(`project:${projectB._id.toString()}`).fetchSockets();
        expect(ws1Sockets.some((s) => s.id === sockRace.id)).toBe(false);
        expect(ws2Sockets.some((s) => s.id === sockRace.id)).toBe(true);
        expect(projBSockets.some((s) => s.id === sockRace.id)).toBe(true);
      } finally {
        findOneSpy.mockRestore();
      }

      // 2. Failed workspace switch clears previous workspace & project rooms consistently
      const wsTempBlocked = await Workspace.create({ name: 'Unauthorized WS', owner: outsideWsUser._id });
      const failedSwitchRes = await emitWithAck(sockRace, 'join_workspace', wsTempBlocked._id.toString());
      expect(failedSwitchRes.ok).toBe(false);

      const ws2AfterFail = await ioServer.in(`workspace:${ws2._id.toString()}`).fetchSockets();
      const projBAfterFail = await ioServer.in(`project:${projectB._id.toString()}`).fetchSockets();
      expect(ws2AfterFail.some((s) => s.id === sockRace.id)).toBe(false);
      expect(projBAfterFail.some((s) => s.id === sockRace.id)).toBe(false);
      expect((await emitWithAck(sockRace, 'join_project', projectB._id.toString())).ok).toBe(false);

      // 3. Invalid workspace ID also fails consistently without leaving stale state
      expect((await emitWithAck(sockRace, 'join_workspace', ws1._id.toString())).ok).toBe(true);
      expect((await emitWithAck(sockRace, 'join_workspace', 'invalid-ws-id')).ok).toBe(false);
      const ws1AfterInvalid = await ioServer.in(`workspace:${ws1._id.toString()}`).fetchSockets();
      expect(ws1AfterInvalid.some((s) => s.id === sockRace.id)).toBe(false);

      // 4. Reconnection can cleanly rejoin authorized workspace and project afterwards
      sockRace.disconnect();
      const reconnectedRaceSock = trackClient(await connectSocket(baseUrl, { token: memberAToken }));
      expect((await emitWithAck(reconnectedRaceSock, 'join_project', projectA._id.toString())).ok).toBe(false);
      expect((await emitWithAck(reconnectedRaceSock, 'join_workspace', ws1._id.toString())).ok).toBe(true);
      expect((await emitWithAck(reconnectedRaceSock, 'join_project', projectA._id.toString())).ok).toBe(true);
    });

    it('evicts socket immediately when project membership or workspace membership is revoked and blocks re-joining', async () => {
      const tempMember = await User.create({
        name: 'Temp Member',
        email: 'sock-temp@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const wsTemp = await Workspace.create({ name: 'Revoke Test WS', owner: ownerUser._id });
      await WorkspaceMember.create({ workspace: wsTemp._id, user: ownerUser._id, role: ROLES.OWNER });
      const tempMembership = await WorkspaceMember.create({
        workspace: wsTemp._id,
        user: tempMember._id,
        role: ROLES.MEMBER,
      });
      const tempProj = await Project.create({
        workspace: wsTemp._id,
        name: 'Revoke Proj',
        owner: ownerUser._id,
        members: [ownerUser._id, tempMember._id],
      });

      const tempSock = trackClient(await connectSocket(baseUrl, { token: generateAccessToken(tempMember) }));
      expect(await emitWithAck(tempSock, 'join_workspace', wsTemp._id.toString())).toMatchObject({ ok: true });
      expect(await emitWithAck(tempSock, 'join_project', tempProj._id.toString())).toMatchObject({ ok: true });

      const ownerAuth = authHeadersFor(ownerToken);

      // 1. Revoke project membership via API -> immediately evicted from project room & blocked from re-joining
      const patchRes = await request(app)
        .patch(`/api/v1/projects/${tempProj._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ members: [] });
      expect(patchRes.status).toBe(200);

      await wait(50);
      let socketsInRoom = await ioServer.in(`project:${tempProj._id.toString()}`).fetchSockets();
      expect(socketsInRoom.some((s) => s.userId === tempMember._id.toString())).toBe(false);
      expect((await emitWithAck(tempSock, 'join_project', tempProj._id.toString())).ok).toBe(false);

      // Re-add user to project, rejoin, then remove them from workspace completely
      await request(app)
        .patch(`/api/v1/projects/${tempProj._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ members: [tempMember._id.toString()] });
      expect((await emitWithAck(tempSock, 'join_project', tempProj._id.toString())).ok).toBe(true);

      const delMemRes = await request(app)
        .delete(`/api/v1/workspaces/${wsTemp._id}/members/${tempMembership._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf);
      expect(delMemRes.status).toBe(200);

      await wait(50);
      const wsSockets = await ioServer.in(`workspace:${wsTemp._id.toString()}`).fetchSockets();
      expect(wsSockets.some((s) => s.userId === tempMember._id.toString())).toBe(false);
      socketsInRoom = await ioServer.in(`project:${tempProj._id.toString()}`).fetchSockets();
      expect(socketsInRoom.some((s) => s.userId === tempMember._id.toString())).toBe(false);

      expect((await emitWithAck(tempSock, 'join_workspace', wsTemp._id.toString())).ok).toBe(false);
      expect((await emitWithAck(tempSock, 'join_project', tempProj._id.toString())).ok).toBe(false);
    });
  });

  describe('B. Realtime Event Isolation Between Authorized & Unauthorized Workspace Members', () => {
    it('delivers Project A task/comment/dependency/activity/project events strictly to Account A while isolating Account B and preserving workspace-wide events', async () => {
      const sockA = trackClient(await connectSocket(baseUrl, { token: memberAToken }));
      const sockB = trackClient(await connectSocket(baseUrl, { token: memberBToken }));

      // Both belong to ws1, only Account A is authorized for Project A
      expect((await emitWithAck(sockA, 'join_workspace', ws1._id.toString())).ok).toBe(true);
      expect((await emitWithAck(sockA, 'join_project', projectA._id.toString())).ok).toBe(true);

      expect((await emitWithAck(sockB, 'join_workspace', ws1._id.toString())).ok).toBe(true);
      expect((await emitWithAck(sockB, 'join_project', projectA._id.toString())).ok).toBe(false);

      const trackedEvents = [
        'task:created',
        'task:updated',
        'task:moved',
        'task:deleted',
        'comment:created',
        'comment:deleted',
        'dependency:created',
        'dependency:deleted',
        'project:created',
        'project:updated',
        'project:completed',
        'project:reopened',
        'project:deleted',
        'tasks:bulk_completed',
        'activity:created',
      ];
      const receivedA = collectEvents(sockA, trackedEvents);
      const receivedB = collectEvents(sockB, trackedEvents);

      const ownerAuth = authHeadersFor(ownerToken);
      const memberAAuth = authHeadersFor(memberAToken);

      // 1. Create another task inside Project A
      const createTaskRes = await request(app)
        .post(`/api/v1/projects/${projectA._id}/tasks`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ title: 'Secret Isolated Task 2', assignee: memberA._id.toString(), priority: 'urgent' });
      expect(createTaskRes.status).toBe(201);
      const createdTask2 = createTaskRes.body.data;

      // 2. Move & update task
      const moveRes = await request(app)
        .patch(`/api/v1/tasks/${createdTask2._id}/move`)
        .set('Cookie', memberAAuth.cookie)
        .set('X-CSRF-Token', memberAAuth.csrf)
        .send({ status: 'in_progress', order: 0 });
      expect(moveRes.status).toBe(200);

      const updateRes = await request(app)
        .patch(`/api/v1/tasks/${createdTask2._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ title: 'Secret Isolated Task 2 Renamed' });
      expect(updateRes.status).toBe(200);

      // 3. Create and delete comment inside Project A
      const commentRes = await request(app)
        .post(`/api/v1/tasks/${createdTask2._id}/comments`)
        .set('Cookie', memberAAuth.cookie)
        .set('X-CSRF-Token', memberAAuth.csrf)
        .send({ content: 'Confidential discussion on Project A' });
      expect(commentRes.status).toBe(201);
      const commentId = commentRes.body.data._id;

      const delCommentRes = await request(app)
        .delete(`/api/v1/comments/${commentId}`)
        .set('Cookie', memberAAuth.cookie)
        .set('X-CSRF-Token', memberAAuth.csrf);
      expect(delCommentRes.status).toBe(200);

      // 4. Create and delete task dependency inside Project A
      const depRes = await request(app)
        .post(`/api/v1/tasks/${createdTask2._id}/dependencies`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ dependsOnTaskId: taskInA._id.toString(), dependencyType: 'blocks' });
      expect(depRes.status).toBe(201);
      const depId = depRes.body.data._id;

      const delDepRes = await request(app)
        .delete(`/api/v1/dependencies/${depId}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf);
      expect(delDepRes.status).toBe(200);

      // 5. Delete task
      const delTaskRes = await request(app)
        .delete(`/api/v1/tasks/${createdTask2._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf);
      expect(delTaskRes.status).toBe(200);

      // 6. Create another secret project (Account A IS in it, Account B is NOT) -> Account B must NOT receive project:created
      const createProjRes = await request(app)
        .post(`/api/v1/workspaces/${ws1._id}/projects`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ name: 'Private Project C', members: [memberA._id.toString()] });
      expect(createProjRes.status).toBe(201);

      // 7. Update Project A (complete + reopen)
      const completeProjRes = await request(app)
        .patch(`/api/v1/projects/${projectA._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ status: 'completed' });
      expect(completeProjRes.status).toBe(200);

      const reopenProjRes = await request(app)
        .patch(`/api/v1/projects/${projectA._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ status: 'in_progress' });
      expect(reopenProjRes.status).toBe(200);

      await wait(150);

      // Assert Account A received all expected Project A & authorized project:created events
      const eventsA = new Set(receivedA.map((e) => e.event));
      expect(eventsA.has('task:created')).toBe(true);
      expect(eventsA.has('task:moved')).toBe(true);
      expect(eventsA.has('task:updated')).toBe(true);
      expect(eventsA.has('task:deleted')).toBe(true);
      expect(eventsA.has('comment:created')).toBe(true);
      expect(eventsA.has('comment:deleted')).toBe(true);
      expect(eventsA.has('dependency:created')).toBe(true);
      expect(eventsA.has('dependency:deleted')).toBe(true);
      expect(eventsA.has('project:created')).toBe(true);
      expect(eventsA.has('project:completed')).toBe(true);
      expect(eventsA.has('tasks:bulk_completed')).toBe(true);
      expect(eventsA.has('project:reopened')).toBe(true);
      expect(eventsA.has('project:updated')).toBe(true);
      expect(eventsA.has('activity:created')).toBe(true);

      // Assert Account B received ZERO Project A / private project events
      expect(receivedB).toHaveLength(0);

      // 8. Genuine workspace-wide event (workspace settings update) reaches BOTH Account A and Account B cleanly with no project data
      receivedA.length = 0;
      receivedB.length = 0;
      const wsUpdateRes = await request(app)
        .patch(`/api/v1/workspaces/${ws1._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ description: 'Updated shared workspace description' });
      expect(wsUpdateRes.status).toBe(200);

      await wait(100);
      expect(receivedA.some((e) => e.event === 'activity:created')).toBe(true);
      const wsActB = receivedB.find((e) => e.event === 'activity:created');
      expect(wsActB).toBeDefined();
      expect(wsActB.payload.project).toBeUndefined();
      expect(wsActB.payload.action).toBe('updated workspace settings');

      // 9. Delete Private Project C -> verify cleanup of project room on deletion
      const isolatedProjCId = createProjRes.body.data._id.toString();
      expect((await emitWithAck(sockA, 'join_project', isolatedProjCId)).ok).toBe(true);
      const delPromise = waitForEvent(sockA, 'project:deleted');
      const delProjRes = await request(app)
        .delete(`/api/v1/projects/${isolatedProjCId}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf);
      expect(delProjRes.status).toBe(200);
      const deletedPayload = await delPromise;
      expect(String(deletedPayload.projectId)).toBe(isolatedProjCId);

      await wait(50);
      const deletedRoomSockets = await ioServer.in(`project:${isolatedProjCId}`).fetchSockets();
      expect(deletedRoomSockets).toHaveLength(0);
    });
  });

  describe('C. Explicit WebSocket & Polling Handshake Origin Validation', () => {
    it('enforces exact Origin matching across both polling and websocket transports in production and development', async () => {
      const prevEnv = process.env.NODE_ENV;
      const prevClientUrl = process.env.CLIENT_URL;
      const prevAllowedOrigins = process.env.ALLOWED_ORIGINS;

      try {
        // Production config with explicit allowed origins
        process.env.NODE_ENV = 'production';
        process.env.CLIENT_URL = 'https://app.crewweave.io';
        process.env.ALLOWED_ORIGINS = 'https://admin.crewweave.io:8443';

        for (const transport of ['polling', 'websocket']) {
          // 1. Exact configured CLIENT_URL origin accepted
          const okClient = trackClient(
            await connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'https://app.crewweave.io',
              transports: [transport],
            })
          );
          expect(okClient.connected).toBe(true);
          okClient.disconnect();

          // 2. Exact ALLOWED_ORIGINS entry with custom port accepted
          const okAltClient = trackClient(
            await connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'https://admin.crewweave.io:8443',
              transports: [transport],
            })
          );
          expect(okAltClient.connected).toBe(true);
          okAltClient.disconnect();

          // 3. Untrusted origin rejected
          await expect(
            connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'https://evil-attacker.com',
              transports: [transport],
            })
          ).rejects.toThrow();

          // 4. Malicious prefix-matching origin rejected
          await expect(
            connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'https://app.crewweave.io.evil.com',
              transports: [transport],
            })
          ).rejects.toThrow();

          // 5. Wrong scheme rejected
          await expect(
            connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'http://app.crewweave.io',
              transports: [transport],
            })
          ).rejects.toThrow();

          // 6. Wrong port rejected
          await expect(
            connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'https://app.crewweave.io:9000',
              transports: [transport],
            })
          ).rejects.toThrow();

          // 7. Malformed / "null" / path-carrying Origin rejected
          for (const badOrigin of ['null', '', 'not-a-valid-url', 'https://app.crewweave.io/path', 'javascript:alert(1)']) {
            await expect(
              connectSocket(baseUrl, {
                token: ownerToken,
                origin: badOrigin,
                transports: [transport],
              })
            ).rejects.toThrow();
          }

          // 8. Production localhost origin rejected unless explicitly configured
          await expect(
            connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'http://localhost:5173',
              transports: [transport],
            })
          ).rejects.toThrow();
        }

        // 9. Intentionally allow non-browser clients omitting Origin & Referer (still cookie-authenticated)
        const nonBrowserClient = trackClient(
          await connectSocket(baseUrl, {
            token: ownerToken,
            transports: ['websocket'],
          })
        );
        expect(nonBrowserClient.connected).toBe(true);
        nonBrowserClient.disconnect();

        // Untrusted Referer when Origin is absent is still rejected
        await expect(
          connectSocket(baseUrl, {
            token: ownerToken,
            referer: 'https://app.crewweave.io.evil.com/hijack',
            transports: ['polling'],
          })
        ).rejects.toThrow();

        // 10. Production allows localhost ONLY when explicitly configured in ALLOWED_ORIGINS / CLIENT_URL
        process.env.ALLOWED_ORIGINS = 'https://admin.crewweave.io:8443, http://localhost:5173';
        const explicitProdLocalhost = trackClient(
          await connectSocket(baseUrl, {
            token: ownerToken,
            origin: 'http://localhost:5173',
            transports: ['websocket'],
          })
        );
        expect(explicitProdLocalhost.connected).toBe(true);
        explicitProdLocalhost.disconnect();

        // 11. Development environment accepts http://localhost:5173 on both transports
        process.env.NODE_ENV = 'development';
        process.env.CLIENT_URL = 'http://localhost:5173';
        process.env.ALLOWED_ORIGINS = '';
        for (const transport of ['polling', 'websocket']) {
          const devClient = trackClient(
            await connectSocket(baseUrl, {
              token: ownerToken,
              origin: 'http://localhost:5173',
              transports: [transport],
            })
          );
          expect(devClient.connected).toBe(true);
          devClient.disconnect();
        }

        // Direct unit check on validateSocketOrigin policy helper
        expect(validateSocketOrigin({ headers: { origin: 'https://evil.test' } }).allowed).toBe(false);
        expect(validateSocketOrigin({ headers: { origin: 'http://localhost:5173' } }).allowed).toBe(true);
      } finally {
        process.env.NODE_ENV = prevEnv;
        process.env.CLIENT_URL = prevClientUrl;
        process.env.ALLOWED_ORIGINS = prevAllowedOrigins;
      }
    });
  });

  describe('D. Project Visibility Policy Consistency (REST & Socket.IO)', () => {
    it('enforces uniform access rules for assigned users, reporters, explicit members, workspace Admins, and unauthorized workspace members', async () => {
      const passwordHash = await User.hashPassword('Password123!');
      const [wsAdmin, explicitMember, taskAssignee, taskReporter, outsiderMember] = await User.create([
        { name: 'Policy Admin', email: 'policy-admin@test.io', passwordHash },
        { name: 'Policy Explicit Member', email: 'policy-explicit@test.io', passwordHash },
        { name: 'Policy Assignee', email: 'policy-assignee@test.io', passwordHash },
        { name: 'Policy Reporter', email: 'policy-reporter@test.io', passwordHash },
        { name: 'Policy Outsider', email: 'policy-outsider@test.io', passwordHash },
      ]);

      const policyWs = await Workspace.create({ name: 'Visibility Policy WS', owner: ownerUser._id });
      await WorkspaceMember.create([
        { workspace: policyWs._id, user: ownerUser._id, role: ROLES.OWNER },
        { workspace: policyWs._id, user: wsAdmin._id, role: ROLES.ADMIN },
        { workspace: policyWs._id, user: explicitMember._id, role: ROLES.MEMBER },
        { workspace: policyWs._id, user: taskAssignee._id, role: ROLES.MEMBER },
        { workspace: policyWs._id, user: taskReporter._id, role: ROLES.TEAM_LEADER },
        { workspace: policyWs._id, user: outsiderMember._id, role: ROLES.MEMBER },
      ]);

      // Only ownerUser and explicitMember are on Project.members; taskAssignee & taskReporter are NOT in Project.members
      const policyProj = await Project.create({
        workspace: policyWs._id,
        name: 'Visibility Scoped Project',
        owner: ownerUser._id,
        members: [ownerUser._id, explicitMember._id],
      });

      const assignedTask = await Task.create({
        workspace: policyWs._id,
        project: policyProj._id,
        title: 'Task With Non-Member Assignee & Reporter',
        reporter: taskReporter._id,
        assignee: taskAssignee._id,
        status: 'todo',
      });

      const adminToken = generateAccessToken(wsAdmin);
      const explicitToken = generateAccessToken(explicitMember);
      const assigneeToken = generateAccessToken(taskAssignee);
      const reporterToken = generateAccessToken(taskReporter);
      const outsiderToken = generateAccessToken(outsiderMember);

      // 1. Authorized roles (Admin, explicit member, task assignee, task reporter) succeed on REST & Socket.IO
      for (const tok of [adminToken, explicitToken, assigneeToken, reporterToken]) {
        const cookieHdr = [`accessToken=${tok}`];
        expect((await request(app).get(`/api/v1/projects/${policyProj._id}`).set('Cookie', cookieHdr)).status).toBe(200);
        expect((await request(app).get(`/api/v1/projects/${policyProj._id}/tasks`).set('Cookie', cookieHdr)).status).toBe(200);
        expect((await request(app).get(`/api/v1/analytics/projects/${policyProj._id}`).set('Cookie', cookieHdr)).status).toBe(200);

        const listRes = await request(app)
          .get(`/api/v1/workspaces/${policyWs._id}/projects`)
          .set('Cookie', cookieHdr);
        expect(listRes.status).toBe(200);
        expect(listRes.body.data.some((p) => String(p._id) === policyProj._id.toString())).toBe(true);

        const sock = trackClient(await connectSocket(baseUrl, { token: tok }));
        expect((await emitWithAck(sock, 'join_workspace', policyWs._id.toString())).ok).toBe(true);
        expect((await emitWithAck(sock, 'join_project', policyProj._id.toString())).ok).toBe(true);
      }

      // 2. Unauthorized workspace member is blocked across ALL REST endpoints and omitted from project list + analytics
      const outsiderCookie = [`accessToken=${outsiderToken}`];
      expect((await request(app).get(`/api/v1/projects/${policyProj._id}`).set('Cookie', outsiderCookie)).status).toBe(403);
      expect((await request(app).get(`/api/v1/projects/${policyProj._id}/tasks`).set('Cookie', outsiderCookie)).status).toBe(403);
      expect((await request(app).get(`/api/v1/analytics/projects/${policyProj._id}`).set('Cookie', outsiderCookie)).status).toBe(403);
      expect((await request(app).get(`/api/v1/tasks/${assignedTask._id}`).set('Cookie', outsiderCookie)).status).toBe(403);

      const outsiderListRes = await request(app)
        .get(`/api/v1/workspaces/${policyWs._id}/projects`)
        .set('Cookie', outsiderCookie);
      expect(outsiderListRes.status).toBe(200);
      expect(outsiderListRes.body.data.some((p) => String(p._id) === policyProj._id.toString())).toBe(false);

      const outsiderAnalytics = await request(app)
        .get(`/api/v1/analytics/workspace/${policyWs._id}`)
        .set('Cookie', outsiderCookie);
      expect(outsiderAnalytics.status).toBe(200);
      expect(outsiderAnalytics.body.data.projectProgress).toHaveLength(0);

      const outsiderSock = trackClient(await connectSocket(baseUrl, { token: outsiderToken }));
      expect((await emitWithAck(outsiderSock, 'join_workspace', policyWs._id.toString())).ok).toBe(true);
      expect((await emitWithAck(outsiderSock, 'join_project', policyProj._id.toString())).ok).toBe(false);

      // 3. Once assigned task is reassigned away from taskAssignee, both REST and Socket.IO immediately revoke access
      const assigneeSock = trackClient(await connectSocket(baseUrl, { token: assigneeToken }));
      expect((await emitWithAck(assigneeSock, 'join_workspace', policyWs._id.toString())).ok).toBe(true);
      expect((await emitWithAck(assigneeSock, 'join_project', policyProj._id.toString())).ok).toBe(true);

      // Reconnection simulation: a fresh socket connection must join workspace before joining project
      const reconnectSock = trackClient(await connectSocket(baseUrl, { token: reporterToken }));
      expect((await emitWithAck(reconnectSock, 'join_project', policyProj._id.toString())).ok).toBe(false);
      expect((await emitWithAck(reconnectSock, 'join_workspace', policyWs._id.toString())).ok).toBe(true);
      expect((await emitWithAck(reconnectSock, 'join_project', policyProj._id.toString())).ok).toBe(true);

      const ownerAuth = authHeadersFor(ownerToken);
      const reassignRes = await request(app)
        .patch(`/api/v1/tasks/${assignedTask._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ assignee: explicitMember._id.toString() });
      expect(reassignRes.status).toBe(200);

      await wait(50);
      expect((await request(app).get(`/api/v1/projects/${policyProj._id}`).set('Cookie', [`accessToken=${assigneeToken}`])).status).toBe(403);
      const roomSockets = await ioServer.in(`project:${policyProj._id.toString()}`).fetchSockets();
      expect(roomSockets.some((s) => s.userId === taskAssignee._id.toString())).toBe(false);
      expect((await emitWithAck(assigneeSock, 'join_project', policyProj._id.toString())).ok).toBe(false);
    });
  });

  describe('E. Secure Realtime Project-List Updates', () => {
    it('delivers lightweight projects:list_updated events exclusively to authorized viewers without exposing data to unauthorized workspace members', async () => {
      const sockAuthorizedListViewer = trackClient(await connectSocket(baseUrl, { token: memberAToken }));
      const sockUnauthorizedListViewer = trackClient(await connectSocket(baseUrl, { token: memberBToken }));

      // Both are ONLY in workspace:ws1 (e.g., passive /app/projects list view), NOT joined to any project room
      expect((await emitWithAck(sockAuthorizedListViewer, 'join_workspace', ws1._id.toString())).ok).toBe(true);
      expect((await emitWithAck(sockUnauthorizedListViewer, 'join_workspace', ws1._id.toString())).ok).toBe(true);

      const listEventsAuth = collectEvents(sockAuthorizedListViewer, ['projects:list_updated', 'project:created']);
      const listEventsUnauth = collectEvents(sockUnauthorizedListViewer, ['projects:list_updated', 'project:created']);

      const ownerAuth = authHeadersFor(ownerToken);

      // 1. Create private Project D with Account A (Account B NOT included)
      const createRes = await request(app)
        .post(`/api/v1/workspaces/${ws1._id}/projects`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({
          name: 'Ultra Secret List Project D',
          description: 'Sensitive internal budget',
          members: [memberA._id.toString()],
        });
      expect(createRes.status).toBe(201);
      const projDId = createRes.body.data._id.toString();

      // 2. Update Project D (status change / completion)
      const patchRes = await request(app)
        .patch(`/api/v1/projects/${projDId}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ status: 'completed' });
      expect(patchRes.status).toBe(200);

      // 3. Reopen and create task inside Project D (progress update on /app/projects)
      await request(app)
        .patch(`/api/v1/projects/${projDId}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ status: 'in_progress' });

      const taskRes = await request(app)
        .post(`/api/v1/projects/${projDId}/tasks`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ title: 'List Progress Task', assignee: memberA._id.toString() });
      expect(taskRes.status).toBe(201);

      // 4. Delete Project D
      const delRes = await request(app)
        .delete(`/api/v1/projects/${projDId}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf);
      expect(delRes.status).toBe(200);

      await wait(120);

      // Account A (not joined to project:D room) received minimal list invalidations across create, update, task, and delete
      const listActionsA = listEventsAuth
        .filter((e) => e.event === 'projects:list_updated' && String(e.payload.projectId) === projDId)
        .map((e) => e.payload.action);
      expect(listActionsA).toEqual(
        expect.arrayContaining(['created', 'completed', 'reopened', 'task_created', 'deleted'])
      );

      // Verify payloads are minimal metadata (no full project name/description/members leaked in event payloads)
      for (const evt of listEventsAuth) {
        expect(evt.payload.name).toBeUndefined();
        expect(evt.payload.description).toBeUndefined();
        expect(evt.payload.members).toBeUndefined();
      }

      // Account B received ZERO list-update or project:created events for confidential Project D
      expect(listEventsUnauth).toHaveLength(0);

      // 5. Workspace role change notifies only target member with NO projectId leaked
      listEventsAuth.length = 0;
      listEventsUnauth.length = 0;
      const memberBMemberDoc = await WorkspaceMember.findOne({ workspace: ws1._id, user: memberB._id });
      const roleRes = await request(app)
        .patch(`/api/v1/workspaces/${ws1._id}/members/${memberBMemberDoc._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ role: ROLES.MANAGER });
      expect(roleRes.status).toBe(200);

      await wait(80);
      expect(listEventsUnauth.some((e) => e.event === 'projects:list_updated' && e.payload.action === 'role_changed' && e.payload.projectId === undefined)).toBe(true);
      expect(listEventsAuth).toHaveLength(0);
    });

    it('synchronizes lightweight projects:list_updated to both previous and new assignees on task reassignment while revoking previous assignee room access and isolating outsiders', async () => {
      const passwordHash = await User.hashPassword('Password123!');
      const [prevAssignee, newAssignee, outsiderUser, projectMember] = await User.create([
        { name: 'Prev Assignee', email: 'reassign-prev@test.io', passwordHash },
        { name: 'New Assignee', email: 'reassign-new@test.io', passwordHash },
        { name: 'Unrelated Outsider', email: 'reassign-outsider@test.io', passwordHash },
        { name: 'Permanent Member', email: 'reassign-member@test.io', passwordHash },
      ]);

      const wsReassign = await Workspace.create({ name: 'Reassign Sync WS', owner: ownerUser._id });
      await WorkspaceMember.create([
        { workspace: wsReassign._id, user: ownerUser._id, role: ROLES.OWNER },
        { workspace: wsReassign._id, user: prevAssignee._id, role: ROLES.MEMBER },
        { workspace: wsReassign._id, user: newAssignee._id, role: ROLES.MEMBER },
        { workspace: wsReassign._id, user: outsiderUser._id, role: ROLES.MEMBER },
        { workspace: wsReassign._id, user: projectMember._id, role: ROLES.MEMBER },
      ]);

      // prevAssignee & newAssignee are NOT in Project.members
      const reassignProj = await Project.create({
        workspace: wsReassign._id,
        name: 'Confidential Reassignment Project',
        description: 'Should not leak on list update',
        owner: ownerUser._id,
        members: [ownerUser._id, projectMember._id],
      });

      const reassignTask = await Task.create({
        workspace: wsReassign._id,
        project: reassignProj._id,
        title: 'Handoff Task',
        reporter: ownerUser._id,
        assignee: prevAssignee._id,
        status: 'todo',
      });

      const sockPrev = trackClient(await connectSocket(baseUrl, { token: generateAccessToken(prevAssignee) }));
      const sockNew = trackClient(await connectSocket(baseUrl, { token: generateAccessToken(newAssignee) }));
      const sockOutsider = trackClient(await connectSocket(baseUrl, { token: generateAccessToken(outsiderUser) }));
      const sockPerm = trackClient(await connectSocket(baseUrl, { token: generateAccessToken(projectMember) }));

      for (const s of [sockPrev, sockNew, sockOutsider, sockPerm]) {
        expect((await emitWithAck(s, 'join_workspace', wsReassign._id.toString())).ok).toBe(true);
      }

      // prevAssignee joins project room while still assigned; permanent member joins to receive task:updated
      expect((await emitWithAck(sockPrev, 'join_project', reassignProj._id.toString())).ok).toBe(true);
      expect((await emitWithAck(sockPerm, 'join_project', reassignProj._id.toString())).ok).toBe(true);

      const eventsPrev = collectEvents(sockPrev, ['projects:list_updated']);
      const eventsNew = collectEvents(sockNew, ['projects:list_updated', 'notification:new']);
      const eventsOutsider = collectEvents(sockOutsider, ['projects:list_updated', 'task:updated', 'notification:new']);
      const eventsPerm = collectEvents(sockPerm, ['task:updated']);

      const ownerAuth = authHeadersFor(ownerToken);
      const patchRes = await request(app)
        .patch(`/api/v1/tasks/${reassignTask._id}`)
        .set('Cookie', ownerAuth.cookie)
        .set('X-CSRF-Token', ownerAuth.csrf)
        .send({ assignee: newAssignee._id.toString() });
      expect(patchRes.status).toBe(200);

      await wait(120);

      // Previous assignee receives lightweight invalidation (no private project/task content)
      expect(eventsPrev).toHaveLength(1);
      expect(eventsPrev[0].payload).toMatchObject({
        workspaceId: wsReassign._id.toString(),
        projectId: reassignProj._id.toString(),
        action: 'task_assignment_changed',
      });
      expect(eventsPrev[0].payload.name).toBeUndefined();
      expect(eventsPrev[0].payload.description).toBeUndefined();
      expect(eventsPrev[0].payload.title).toBeUndefined();

      // New assignee receives lightweight invalidation AND existing task assignment notification
      expect(eventsNew.some((e) => e.event === 'projects:list_updated' && e.payload.action === 'task_assignment_changed')).toBe(true);
      expect(eventsNew.some((e) => e.event === 'notification:new' && e.payload.type === 'task_assigned')).toBe(true);

      // Existing project member still receives task:updated cleanly
      expect(eventsPerm.some((e) => e.event === 'task:updated')).toBe(true);

      // Unrelated outsider receives nothing
      expect(eventsOutsider).toHaveLength(0);

      // Previous assignee was evicted from project room and cannot rejoin
      const roomSockets = await ioServer.in(`project:${reassignProj._id.toString()}`).fetchSockets();
      expect(roomSockets.some((s) => s.userId === prevAssignee._id.toString())).toBe(false);
      expect((await emitWithAck(sockPrev, 'join_project', reassignProj._id.toString())).ok).toBe(false);
    });
  });
});
