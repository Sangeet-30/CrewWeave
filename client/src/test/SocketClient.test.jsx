import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  initSocketClient,
  joinWorkspaceRoom,
  leaveWorkspaceRoom,
  joinProjectRoom,
  leaveProjectRoom,
  getActiveSocketSubscriptions,
  disconnectSocket,
} from '../services/socket';

const listeners = new Map();
const emitted = [];

const mockSocket = {
  connected: true,
  on: vi.fn((event, handler) => {
    const existing = listeners.get(event) || [];
    existing.push(handler);
    listeners.set(event, existing);
  }),
  emit: vi.fn((event, payload, ack) => {
    emitted.push({ event, payload, ack });
  }),
  removeAllListeners: vi.fn(() => {
    listeners.clear();
  }),
  disconnect: vi.fn(() => {
    mockSocket.connected = false;
  }),
};

const mockIoFactory = vi.fn(() => mockSocket);

vi.mock('socket.io-client', () => ({
  io: (...args) => mockIoFactory(...args),
}));

function triggerServerEvent(event, payload) {
  const handlers = listeners.get(event) || [];
  handlers.forEach((fn) => fn(payload));
}

describe('Frontend Socket.IO Room Subscription & Reconnection Compatibility', () => {
  const dispatch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    emitted.length = 0;
    mockSocket.connected = true;
    disconnectSocket(true);
    vi.clearAllMocks();
    listeners.clear();
    emitted.length = 0;
  });

  it('joins workspace before projects, queues/restores subscriptions on reconnect, handles rejections, and clears on logout', () => {
    initSocketClient(dispatch);
    initSocketClient(dispatch); // second call must reuse existing socket
    expect(mockIoFactory).toHaveBeenCalledTimes(1);

    // Join workspace -> must confirm ack before project rooms are emitted
    joinWorkspaceRoom('ws_1');
    joinProjectRoom('proj_1');
    // Reference-counted duplicate join (e.g. ProjectDetailPage + TaskDetailDrawer) does not double-emit
    joinProjectRoom('proj_1');

    expect(emitted.filter((e) => e.event === 'join_workspace')).toHaveLength(1);
    expect(emitted.filter((e) => e.event === 'join_project')).toHaveLength(0);

    // Once workspace join is acknowledged, queued project room is subscribed cleanly
    emitted[0].ack?.({ ok: true, workspaceId: 'ws_1' });
    expect(emitted.filter((e) => e.event === 'join_project')).toHaveLength(1);
    expect(getActiveSocketSubscriptions()).toMatchObject({
      workspaceId: 'ws_1',
      confirmedWorkspaceId: 'ws_1',
      projectIds: ['proj_1'],
    });

    // Closing one consumer of proj_1 keeps room active
    leaveProjectRoom('proj_1');
    expect(emitted.filter((e) => e.event === 'leave_project')).toHaveLength(0);
    expect(getActiveSocketSubscriptions().projectIds).toEqual(['proj_1']);

    // Switching projects updates room subscriptions
    joinProjectRoom('proj_2');
    leaveProjectRoom('proj_1');
    expect(emitted.some((e) => e.event === 'leave_project' && e.payload === 'proj_1')).toBe(true);
    expect(emitted.some((e) => e.event === 'join_project' && e.payload === 'proj_2')).toBe(true);
    expect(getActiveSocketSubscriptions().projectIds).toEqual(['proj_2']);

    // Workspace switching clears prior workspace project subscriptions and waits for new workspace ack
    leaveWorkspaceRoom('ws_1');
    joinWorkspaceRoom('ws_2');
    expect(getActiveSocketSubscriptions().workspaceId).toBe('ws_2');
    expect(getActiveSocketSubscriptions().confirmedWorkspaceId).toBeNull();
    expect(getActiveSocketSubscriptions().projectIds).toEqual([]);

    const ws2Join = emitted.filter((e) => e.event === 'join_workspace').pop();
    ws2Join.ack?.({ ok: true, workspaceId: 'ws_2' });

    // Reconnection restores workspace FIRST, then authorized project rooms only after workspace ack succeeds
    joinProjectRoom('proj_ws2_valid');
    joinProjectRoom('proj_ws2_stale');
    emitted.length = 0;

    triggerServerEvent('connect');
    expect(emitted).toHaveLength(1);
    expect(emitted[0].event).toBe('join_workspace');
    expect(emitted[0].payload).toBe('ws_2');

    // Only after workspace ack arrives are join_project calls emitted
    emitted[0].ack?.({ ok: true, workspaceId: 'ws_2' });
    const reJoinValid = emitted.find((e) => e.event === 'join_project' && e.payload === 'proj_ws2_valid');
    const reJoinStale = emitted.find((e) => e.event === 'join_project' && e.payload === 'proj_ws2_stale');
    expect(reJoinValid).toBeDefined();
    expect(reJoinStale).toBeDefined();

    // Simulate server ack: valid ok, stale rejected
    reJoinValid.ack?.({ ok: true });
    reJoinStale.ack?.({ ok: false });
    expect(getActiveSocketSubscriptions().projectIds).toEqual(['proj_ws2_valid']);

    // Rapid workspace switch race: stale rejection for older workspace is ignored cleanly once newer workspace wins
    emitted.length = 0;
    joinWorkspaceRoom('ws_1');
    joinWorkspaceRoom('ws_2');
    const joinWs1Attempt = emitted.find((e) => e.event === 'join_workspace' && e.payload === 'ws_1');
    const joinWs2Attempt = emitted.find((e) => e.event === 'join_workspace' && e.payload === 'ws_2');
    joinWs2Attempt.ack?.({ ok: true, workspaceId: 'ws_2' });
    joinWs1Attempt.ack?.({ ok: false, stale: true });
    expect(getActiveSocketSubscriptions()).toMatchObject({
      workspaceId: 'ws_2',
      confirmedWorkspaceId: 'ws_2',
    });

    // Failed workspace join clears subscriptions and never emits project joins
    emitted.length = 0;
    joinWorkspaceRoom('ws_denied');
    const deniedWsJoin = emitted.find((e) => e.event === 'join_workspace' && e.payload === 'ws_denied');
    deniedWsJoin.ack?.({ ok: false });
    expect(getActiveSocketSubscriptions()).toMatchObject({
      workspaceId: null,
      confirmedWorkspaceId: null,
      projectIds: [],
    });

    // Incoming events invalidate expected RTK Query tags without duplicates
    dispatch.mockClear();
    triggerServerEvent('comment:deleted', { taskId: 't1', commentId: 'c1' });
    triggerServerEvent('dependency:created', { _id: 'd1' });
    triggerServerEvent('activity:created', { _id: 'a1' });
    triggerServerEvent('projects:list_updated', { workspaceId: 'ws_2', projectId: 'proj_ws2_valid', action: 'task_assignment_changed' });
    triggerServerEvent('notification:new', { type: 'project_deleted', title: 'Deleted', message: 'Removed' });
    expect(dispatch).toHaveBeenCalledTimes(6);

    const invalidatedTags = dispatch.mock.calls.flatMap((args) => args[0]?.payload || []);
    expect(invalidatedTags).toContain('Project');
    expect(invalidatedTags).toContain('Workspace');
    expect(invalidatedTags).toContain('Analytics');

    // Logout immediately disconnects and clears all room tracking & listeners
    disconnectSocket(true);
    expect(mockSocket.removeAllListeners).toHaveBeenCalled();
    expect(mockSocket.disconnect).toHaveBeenCalled();
    expect(getActiveSocketSubscriptions()).toEqual({
      connected: false,
      workspaceId: null,
      confirmedWorkspaceId: null,
      projectIds: [],
    });
  });
});
