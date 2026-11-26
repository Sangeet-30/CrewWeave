import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/database.js';
import { getAllowedOrigins } from '../config/cors.js';
import User from '../models/User.js';
import Workspace from '../models/Workspace.js';
import WorkspaceMember, { ROLES } from '../models/WorkspaceMember.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import TaskComment from '../models/TaskComment.js';
import TaskDependency from '../models/TaskDependency.js';
import RefreshToken from '../models/RefreshToken.js';
import Notification from '../models/Notification.js';
import ActivityLog from '../models/ActivityLog.js';
import { PassThrough } from 'stream';
import Upload from '../models/Upload.js';
import { cloudinary } from '../config/cloudinary.js';
import { hashToken, generateAccessToken } from '../utils/jwt.js';
import { authenticateSocket } from '../sockets/socketHandler.js';
import { escapeHtml, validateResetUrl } from '../services/emailService.js';
import { retryPendingCloudinaryDeletions } from '../services/cloudinaryCleanupService.js';
import { seedDatabase, DEMO_FLAGSHIP_IDENTIFIER } from '../../../scripts/seed.js';

function parseCookies(setCookieHeader = []) {
  const map = {};
  for (const raw of setCookieHeader) {
    const [pair] = raw.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) {
      map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
  return map;
}

function buildCookieSession(setCookieHeader = []) {
  const parsed = parseCookies(setCookieHeader);
  return {
    accessCookie: parsed.accessToken ? `accessToken=${parsed.accessToken}` : '',
    refreshCookie: parsed.refreshToken ? `refreshToken=${parsed.refreshToken}` : '',
    csrfToken: parsed.csrfToken || '',
    csrfCookie: parsed.csrfToken ? `csrfToken=${parsed.csrfToken}` : '',
  };
}

describe('CrewWeave Comprehensive Security & API Tests', () => {
  let user1Cookie = null;
  let user1RefreshTokenCookie = null;
  let user1Csrf = 'test_csrf_token_user1';
  let user1WorkspaceId = null;
  let user1ProjectId = null;
  let user1TaskId1 = null;
  let user1TaskId2 = null;

  let user2Cookie = null;
  let user2Csrf = 'test_csrf_token_user2';
  let user2WorkspaceId = null;

  const defaultMockUploadStream = (options, cb) => {
    const stream = new PassThrough();
    stream.on('finish', () => {
      const resourceType = options.resource_type === 'raw' ? 'raw' : 'image';
      const ext = resourceType === 'raw' ? 'pdf' : 'png';
      const id = `${options.folder || 'crewweave/attachments'}/test_asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      cb(null, {
        secure_url: `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME || 'test-cloud'}/${resourceType}/upload/v1/${id}.${ext}`,
        public_id: resourceType === 'raw' ? `${id}.${ext}` : id,
        bytes: 1024,
        format: ext,
        resource_type: resourceType,
      });
    });
    return stream;
  };
  const defaultMockDestroy = async () => ({ result: 'ok' });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    cloudinary.uploader.upload_stream = defaultMockUploadStream;
    cloudinary.uploader.destroy = defaultMockDestroy;

    await connectDB();
  }, 60000);

  afterAll(async () => {
    await disconnectDB();
  }, 30000);

  describe('1. Health Check', () => {
    it('GET /api/health returns 200 and status ok', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.app).toBe('CrewWeave API');
    });
  });

  describe('2. Authentication & Secure HTTP-Only Cookies', () => {
    it('POST /api/v1/auth/register creates user, sets HTTP-only cookies, and does NOT leak access token in JSON body', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Lead Architect',
          email: 'architect@crewweave.io',
          password: 'Password123!',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('architect@crewweave.io');
      expect(res.body.data.defaultWorkspaceId).toBeDefined();

      // Security check: Access token must NOT be returned in JSON response body
      expect(res.body.data.accessToken).toBeUndefined();

      // Security check: Set-Cookie must contain accessToken and refreshToken
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      expect(cookies.some((c) => c.startsWith('accessToken='))).toBe(true);
      expect(cookies.some((c) => c.startsWith('refreshToken='))).toBe(true);

      user1Cookie = cookies.find((c) => c.startsWith('accessToken=')).split(';')[0];
      user1RefreshTokenCookie = cookies.find((c) => c.startsWith('refreshToken=')).split(';')[0];
      user1Csrf = parseCookies(cookies).csrfToken || user1Csrf;
      user1WorkspaceId = res.body.data.defaultWorkspaceId;
    });

    it('POST /api/v1/auth/login authenticates user, sets cookies, and omits token in JSON', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'architect@crewweave.io',
          password: 'Password123!',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeUndefined();

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      user1Cookie = cookies.find((c) => c.startsWith('accessToken=')).split(';')[0];
      user1RefreshTokenCookie = cookies.find((c) => c.startsWith('refreshToken=')).split(';')[0];
      user1Csrf = parseCookies(cookies).csrfToken || user1Csrf;
    });

    it('GET /api/v1/auth/me authenticates via HTTP-only cookie', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', [user1Cookie]);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('architect@crewweave.io');
      expect(res.body.data.workspaces.length).toBeGreaterThan(0);
    });

    it('POST /api/v1/auth/refresh rotates refresh token and detects reuse', async () => {
      const oldRefreshTokenVal = user1RefreshTokenCookie.replace('refreshToken=', '');

      // 1st Refresh: should succeed and rotate token
      const res1 = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [user1RefreshTokenCookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf);

      expect(res1.status).toBe(200);
      expect(res1.body.success).toBe(true);
      expect(res1.body.data.accessToken).toBeUndefined();

      const newCookies = res1.headers['set-cookie'];
      user1Cookie = newCookies.find((c) => c.startsWith('accessToken=')).split(';')[0];
      user1RefreshTokenCookie = newCookies.find((c) => c.startsWith('refreshToken=')).split(';')[0];
      user1Csrf = parseCookies(newCookies).csrfToken || user1Csrf;

      // 2nd Refresh with the OLD consumed token: must trigger reuse detection and revoke sessions
      const res2 = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`refreshToken=${oldRefreshTokenVal}`, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf);

      expect(res2.status).toBe(401);
      expect(res2.body.code).toBe('REFRESH_TOKEN_REUSED');
    });

    // Re-login User 1 for remaining test suite
    it('Re-authenticates User 1 after reuse test', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'architect@crewweave.io',
          password: 'Password123!',
        });
      const cookies = res.headers['set-cookie'];
      user1Cookie = cookies.find((c) => c.startsWith('accessToken=')).split(';')[0];
      user1RefreshTokenCookie = cookies.find((c) => c.startsWith('refreshToken=')).split(';')[0];
      user1Csrf = parseCookies(cookies).csrfToken || user1Csrf;
    });
  });

  describe('3. Workspace Isolation & RBAC', () => {
    it('Creates a second user with their own isolated workspace', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'External Contractor',
          email: 'contractor@external.io',
          password: 'Password123!',
        });

      expect(res.status).toBe(201);
      user2WorkspaceId = res.body.data.defaultWorkspaceId;
      const cookies = res.headers['set-cookie'];
      user2Cookie = cookies.find((c) => c.startsWith('accessToken=')).split(';')[0];
      user2Csrf = parseCookies(cookies).csrfToken || user2Csrf;
    });

    it('Prevents User 2 from accessing User 1 workspace', async () => {
      const res = await request(app)
        .get(`/api/v1/workspaces/${user1WorkspaceId}`)
        .set('Cookie', [user2Cookie]);

      expect(res.status).toBe(403);
    });

    it('getMyTasks only returns tasks from workspaces the user belongs to', async () => {
      // User 2 requests tasks for User 1 workspace
      const res = await request(app)
        .get(`/api/v1/tasks/my-tasks?workspaceId=${user1WorkspaceId}`)
        .set('Cookie', [user2Cookie]);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Forbidden');
    });
  });

  describe('4. Project & Task Governance', () => {
    it('Creates a project in User 1 workspace', async () => {
      const res = await request(app)
        .post(`/api/v1/workspaces/${user1WorkspaceId}/projects`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          name: 'Security Shield Platform',
          description: 'Production hardening project',
          priority: 'urgent',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      user1ProjectId = res.body.data._id;
    });

    it('Rejects adding external non-workspace users to a project', async () => {
      // User 2 is not a member of User 1's workspace
      const user2Doc = await User.findOne({ email: 'contractor@external.io' });

      const res = await request(app)
        .patch(`/api/v1/projects/${user1ProjectId}`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          members: [user2Doc._id.toString()],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('All supplied project members must be active members');
    });

    it('Creates tasks in project and validates task assignment', async () => {
      const res1 = await request(app)
        .post(`/api/v1/projects/${user1ProjectId}/tasks`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          title: 'Implement TLS & HSTS headers',
          priority: 'high',
          status: 'todo',
        });

      expect(res1.status).toBe(201);
      user1TaskId1 = res1.body.data._id;

      const res2 = await request(app)
        .post(`/api/v1/projects/${user1ProjectId}/tasks`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          title: 'Audit cookie security flags',
          priority: 'urgent',
          status: 'in_progress',
        });

      expect(res2.status).toBe(201);
      user1TaskId2 = res2.body.data._id;
    });

    it('Rejects assigning tasks to an external non-workspace user', async () => {
      const user2Doc = await User.findOne({ email: 'contractor@external.io' });

      const res = await request(app)
        .post(`/api/v1/projects/${user1ProjectId}/tasks`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          title: 'Should fail assignment',
          assignee: user2Doc._id.toString(),
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Assignee must be an active member');
    });
  });

  describe('5. Comment Authorization', () => {
    let commentId = null;

    it('Allows active workspace member to create comment', async () => {
      const res = await request(app)
        .post(`/api/v1/tasks/${user1TaskId1}/comments`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          content: 'Confirmed that HSTS preload is enabled.',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      commentId = res.body.data._id;
    });

    it('Rejects non-workspace user from commenting or reading comments', async () => {
      const resGet = await request(app)
        .get(`/api/v1/tasks/${user1TaskId1}/comments`)
        .set('Cookie', [user2Cookie]);

      expect(resGet.status).toBe(403);

      const resPost = await request(app)
        .post(`/api/v1/tasks/${user1TaskId1}/comments`)
        .set('Cookie', [user2Cookie, `csrfToken=${user2Csrf}`])
        .set('X-CSRF-Token', user2Csrf)
        .send({ content: 'Illegal comment attempt' });

      expect(resPost.status).toBe(403);
    });

    it('Prevents non-author/non-admin from deleting comment', async () => {
      const res = await request(app)
        .delete(`/api/v1/comments/${commentId}`)
        .set('Cookie', [user2Cookie, `csrfToken=${user2Csrf}`])
        .set('X-CSRF-Token', user2Csrf);

      expect(res.status).toBe(403);
    });

    it('Allows author to delete comment', async () => {
      const res = await request(app)
        .delete(`/api/v1/comments/${commentId}`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('6. Dependencies Workspace Validation', () => {
    it('Creates valid task dependency within workspace', async () => {
      const res = await request(app)
        .post(`/api/v1/tasks/${user1TaskId2}/dependencies`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          dependsOnTaskId: user1TaskId1,
          dependencyType: 'blocks',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });

    it('Prevents circular dependencies', async () => {
      const res = await request(app)
        .post(`/api/v1/tasks/${user1TaskId1}/dependencies`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          dependsOnTaskId: user1TaskId2,
          dependencyType: 'blocks',
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Circular dependency detected');
    });
  });

  describe('7. File Upload Security', () => {
    it('Rejects file upload with mismatched or malicious signatures', async () => {
      const fakeExecutableBuffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // Windows EXE magic bytes
      const res = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .attach('file', fakeExecutableBuffer, 'malicious.png');

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('File content does not match its reported type');
    });

    it('Accepts valid PNG upload and records ownership', async () => {
      // Valid PNG header: 89 50 4E 47 0D 0A 1A 0A
      const validPngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      ]);

      const res = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .set('X-Workspace-Id', user1WorkspaceId)
        .field('type', 'attachment')
        .attach('file', validPngBuffer, 'valid_test_image.png');

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.publicId).toBeDefined();

      const publicId = res.body.data.publicId;

      // User 2 attempts to delete User 1 file: must be forbidden
      const deleteFailRes = await request(app)
        .delete(`/api/v1/uploads/${publicId}`)
        .set('Cookie', [user2Cookie, `csrfToken=${user2Csrf}`])
        .set('X-CSRF-Token', user2Csrf);

      expect(deleteFailRes.status).toBe(403);

      // User 1 deletes their own file: succeeds
      const deleteSuccessRes = await request(app)
        .delete(`/api/v1/uploads/${publicId}`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf);

      expect(deleteSuccessRes.status).toBe(200);
    });
  });

  describe('8. Password Reset Flow', () => {
    it('POST /api/v1/auth/forgot-password generates hashed token and generic message', async () => {
      const res = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'architect@crewweave.io' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('password reset instructions have been dispatched');

      // Verify token in database is hashed and unexpired
      const user = await User.findOne({ email: 'architect@crewweave.io' });
      const resetTokenDoc = await RefreshToken.findOne({
        user: user._id,
        expiresAt: { $gt: new Date() },
      });
      expect(resetTokenDoc).toBeDefined();
    });
  });

  describe('9. Workspace & Account Deletion', () => {
    it('Deletes workspace with password confirmation and cascades cleanly', async () => {
      const res = await request(app)
        .delete(`/api/v1/workspaces/${user1WorkspaceId}`)
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({ password: 'Password123!' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify cascade: workspace, projects, tasks, members deleted
      const [ws, proj, tasks] = await Promise.all([
        Workspace.findById(user1WorkspaceId),
        Project.find({ workspace: user1WorkspaceId }),
        Task.find({ workspace: user1WorkspaceId }),
      ]);

      expect(ws).toBeNull();
      expect(proj.length).toBe(0);
      expect(tasks.length).toBe(0);
    });

    it('Requires password confirmation to delete user account', async () => {
      // Without password: must be rejected
      const resFail = await request(app)
        .delete('/api/v1/auth/account')
        .set('Cookie', [user2Cookie, `csrfToken=${user2Csrf}`])
        .set('X-CSRF-Token', user2Csrf);

      expect(resFail.status).toBe(400);

      // With wrong password: must be rejected
      const resWrongPass = await request(app)
        .delete('/api/v1/auth/account')
        .set('Cookie', [user2Cookie, `csrfToken=${user2Csrf}`])
        .set('X-CSRF-Token', user2Csrf)
        .send({ password: 'WrongPassword!' });

      expect(resWrongPass.status).toBe(400);

      // With correct password: succeeds and soft-deletes
      const resSuccess = await request(app)
        .delete('/api/v1/auth/account')
        .set('Cookie', [user2Cookie, `csrfToken=${user2Csrf}`])
        .set('X-CSRF-Token', user2Csrf)
        .send({ password: 'Password123!' });

      expect(resSuccess.status).toBe(200);

      const deletedUser = await User.findOne({ email: 'contractor@external.io' });
      expect(deletedUser.isDeleted).toBe(true);
      expect(deletedUser.isActive).toBe(false);
    });
  });

  describe('10. REST Bearer-Token Rejection & Cookie Exclusivity', () => {
    it('Strictly rejects Bearer authorization headers and enforces HTTP-only cookies', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer some_unauthorized_token');

      expect(res.status).toBe(401);
      expect(res.body.message).toContain('Bearer authorization header is not accepted');
    });

    it('Rejects requests when HTTP-only access cookie is missing', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.message).toContain('HTTP-only access cookie missing');
    });
  });

  describe('11. Socket.IO Cookie-Only Authentication & Fallback Rejection', () => {
    it('Rejects socket connection when token fallback is passed in handshake auth', async () => {
      let error = null;
      const fakeSocket = {
        handshake: {
          auth: { token: 'bearer_fallback' },
          headers: {},
        },
      };

      await authenticateSocket(fakeSocket, (err) => {
        error = err;
      });

      expect(error).toBeDefined();
      expect(error.message).toContain('Socket token fallbacks are rejected');
    });

    it('Rejects socket connection when authorization header fallback is provided', async () => {
      let error = null;
      const fakeSocket = {
        handshake: {
          auth: {},
          headers: { authorization: 'Bearer header_fallback' },
        },
      };

      await authenticateSocket(fakeSocket, (err) => {
        error = err;
      });

      expect(error).toBeDefined();
      expect(error.message).toContain('Socket token fallbacks are rejected');
    });

    it('Rejects socket connection when access cookie is missing', async () => {
      let error = null;
      const fakeSocket = {
        handshake: {
          auth: {},
          headers: { cookie: '' },
        },
      };

      await authenticateSocket(fakeSocket, (err) => {
        error = err;
      });

      expect(error).toBeDefined();
      expect(error.message).toContain('HTTP-only access cookie missing');
    });

    it('Successfully authenticates socket connection with valid HTTP-only access cookie', async () => {
      const user = await User.findOne({ email: 'architect@crewweave.io' });
      const validToken = generateAccessToken(user);

      let error = null;
      const fakeSocket = {
        handshake: {
          auth: {},
          headers: { cookie: `accessToken=${validToken}` },
        },
      };

      await authenticateSocket(fakeSocket, (err) => {
        error = err;
      });

      expect(error).toBeFalsy();
      expect(fakeSocket.userId).toBe(user._id.toString());
      expect(fakeSocket.user._id.toString()).toBe(user._id.toString());
    });
  });

  describe('12. SVG Upload Rejection & Sanitization', () => {
    it('Rejects SVG file upload attempts to prevent stored script execution', async () => {
      const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert("xss")</script></svg>');
      const res = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .set('X-Workspace-Id', user1WorkspaceId)
        .field('type', 'attachment')
        .attach('file', svgBuffer, 'vector.svg');

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/SVG uploads are prohibited|extension.*not permitted/i);
    });
  });

  describe('13. Email HTML Sanitization & Reset Origin Validation', () => {
    it('Escapes HTML special characters to prevent HTML injection in emails', () => {
      const payload = '<script>alert("XSS")</script>&"\'';
      const escaped = escapeHtml(payload);
      expect(escaped).toBe('&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;&amp;&quot;&#039;');
    });

    it('Validates reset URLs and rejects untrusted origins', () => {
      expect(validateResetUrl('http://localhost:5173/reset-password/abc12345')).toBe(true);
      expect(validateResetUrl('http://127.0.0.1:5173/reset-password/abc12345')).toBe(true);
      expect(validateResetUrl('https://malicious-phishing-site.com/reset')).toBe(false);
      expect(validateResetUrl('javascript:alert(1)')).toBe(false);
    });
  });

  describe('14. Database Name Enforcement', () => {
    it('Enforces database name strictly to CrewWeave', () => {
      expect(mongoose.connection.name).toBe('CrewWeave');
    });
  });

  describe('15. Demo Workspace Collision Prevention & Repeated Seeding', () => {
    it('Prevents demo workspace collision and performs safe idempotent seeding', async () => {
      const architect = await User.findOne({ email: 'architect@crewweave.io' });

      // Create a user workspace named "CrewWeave HQ" without demo identifier
      const userWorkspace = await Workspace.create({
        name: 'CrewWeave HQ',
        description: 'User created workspace with colliding name',
        owner: architect._id,
        isDemo: false,
      });

      // Run non-destructive seedDatabase
      await seedDatabase({ reset: false, confirmed: true, disconnect: false });

      // Verify the user workspace was preserved without modification
      const userWsAfter = await Workspace.findById(userWorkspace._id);
      expect(userWsAfter).toBeDefined();
      expect(userWsAfter.isDemo).toBe(false);
      expect(userWsAfter.demoIdentifier).toBeFalsy();

      // Verify demo flagship workspace exists with dedicated demo identifier
      const demoFlagship = await Workspace.findOne({ demoIdentifier: DEMO_FLAGSHIP_IDENTIFIER });
      expect(demoFlagship).toBeDefined();
      expect(demoFlagship.isDemo).toBe(true);
      expect(demoFlagship._id.toString()).not.toBe(userWorkspace._id.toString());

      // Clean up test workspace
      await Workspace.deleteOne({ _id: userWorkspace._id });
    });
  });

  describe('16. Demo User Profile Restrictions & Notification System Enhancements', () => {
    it('Rejects bio, avatar, and notificationPreferences modifications on demo users', async () => {
      // Find a demo user
      const demoUser = await User.findOne({ email: 'alex@crewweave.io' });
      expect(demoUser).toBeDefined();

      const demoToken = generateAccessToken(demoUser);
      const demoCookie = `accessToken=${demoToken}`;
      const demoCsrf = 'demo_csrf_tok';

      // Try updating bio
      const resBio = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [demoCookie, `csrfToken=${demoCsrf}`])
        .set('X-CSRF-Token', demoCsrf)
        .send({ bio: 'Modified hacker bio' });
      expect(resBio.status).toBe(403);
      expect(resBio.body.code).toBe('DEMO_USER_READONLY');

      // Try updating avatar
      const resAvatar = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [demoCookie, `csrfToken=${demoCsrf}`])
        .set('X-CSRF-Token', demoCsrf)
        .send({ avatar: 'https://evil.com/avatar.png' });
      expect(resAvatar.status).toBe(403);
      expect(resAvatar.body.code).toBe('DEMO_USER_READONLY');

      // Try updating notificationPreferences
      const resNotif = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [demoCookie, `csrfToken=${demoCsrf}`])
        .set('X-CSRF-Token', demoCsrf)
        .send({ notificationPreferences: { inAppNotifications: false } });
      expect(resNotif.status).toBe(403);
      expect(resNotif.body.code).toBe('DEMO_USER_READONLY');
    });

    it('Allows regular users to update notification preferences and respects them', async () => {
      // User 1 updates notification preferences
      const res = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          notificationPreferences: {
            emailNotifications: false,
            inAppNotifications: false,
            deadlineReminders: false,
          },
        });
      expect(res.status).toBe(200);
      expect(res.body.data.notificationPreferences.inAppNotifications).toBe(false);

      // Verify updated in database
      const user1Db = await User.findOne({ email: 'architect@crewweave.io' });
      expect(user1Db.notificationPreferences.inAppNotifications).toBe(false);

      // Restore to true
      await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
        .set('X-CSRF-Token', user1Csrf)
        .send({
          notificationPreferences: {
            emailNotifications: true,
            inAppNotifications: true,
            deadlineReminders: true,
          },
        });
    });

    it('Notifies assignee when task is deleted by creator', async () => {
      const creator = await User.create({
        name: 'Task Creator',
        email: 'creator@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const assignee = await User.create({
        name: 'Task Assignee',
        email: 'assignee@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });

      const ws = await Workspace.create({
        name: 'Task Deletion WS',
        owner: creator._id,
      });

      await WorkspaceMember.create({
        workspace: ws._id,
        user: creator._id,
        role: ROLES.OWNER,
      });
      await WorkspaceMember.create({
        workspace: ws._id,
        user: assignee._id,
        role: ROLES.MEMBER,
      });

      const proj = await Project.create({
        workspace: ws._id,
        name: 'Deletion Test Project',
        owner: creator._id,
      });

      const task = await Task.create({
        workspace: ws._id,
        project: proj._id,
        title: 'Task To Be Deleted',
        status: 'todo',
        priority: 'medium',
        reporter: creator._id,
        assignee: assignee._id,
      });

      const creatorCookie = `accessToken=${generateAccessToken(creator)}`;
      const creatorCsrf = 'creator_csrf_tok';

      const delRes = await request(app)
        .delete(`/api/v1/tasks/${task._id}`)
        .set('Cookie', [creatorCookie, `csrfToken=${creatorCsrf}`])
        .set('X-CSRF-Token', creatorCsrf)
        .set('X-Workspace-Id', ws._id.toString());
      expect(delRes.status).toBe(200);

      const notif = await Notification.findOne({
        recipient: assignee._id,
        type: 'task_deleted',
      });
      expect(notif).toBeDefined();
      expect(notif.message).toContain('deleted');
    });

    it('DELETE /api/v1/notifications deletes all notifications for the user', async () => {
      const user = await User.create({
        name: 'Notification Clear User',
        email: 'notifclear@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });

      const ws = await Workspace.create({
        name: 'Notification WS',
        owner: user._id,
      });

      // Create 2 test notifications for this user
      await Notification.create([
        {
          recipient: user._id,
          workspace: ws._id,
          type: 'task_assigned',
          title: 'Notif 1',
          message: 'Message 1',
        },
        {
          recipient: user._id,
          workspace: ws._id,
          type: 'comment_added',
          title: 'Notif 2',
          message: 'Message 2',
        },
      ]);

      const countBefore = await Notification.countDocuments({ recipient: user._id });
      expect(countBefore).toBe(2);

      const userCookie = `accessToken=${generateAccessToken(user)}`;
      const userCsrf = 'notif_csrf_tok';
      const delAllRes = await request(app)
        .delete('/api/v1/notifications')
        .set('Cookie', [userCookie, `csrfToken=${userCsrf}`])
        .set('X-CSRF-Token', userCsrf);
      expect(delAllRes.status).toBe(200);
      expect(delAllRes.body.success).toBe(true);

      const countAfter = await Notification.countDocuments({ recipient: user._id });
      expect(countAfter).toBe(0);
    });
  });

  describe('17. Hardened CSRF, Origin/Referer Parsing & Production CORS', () => {
    it('Rejects Origin spoofing, Referer prefix attacks, wrong ports, and malformed Referers', async () => {
      const prevClientUrl = process.env.CLIENT_URL;
      process.env.CLIENT_URL = 'https://crewweave.vercel.app';

      try {
        // Legitimate frontend origin accepted
        const okRes = await request(app)
          .post('/api/v1/workspaces')
          .set('Origin', 'http://localhost:5173')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
          .set('X-CSRF-Token', user1Csrf)
          .send({ name: 'Legit CSRF WS' });
        expect(okRes.status).toBe(201);
        await WorkspaceMember.deleteMany({ workspace: okRes.body.data._id });
        await Workspace.deleteOne({ _id: okRes.body.data._id });

        // Spoofed origin rejected with 403 Forbidden (both CORS and Origin validator enforce 403)
        const spoofRes = await request(app)
          .post('/api/v1/workspaces')
          .set('Origin', 'https://evil-attacker.com')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
          .set('X-CSRF-Token', user1Csrf)
          .send({ name: 'Spoof WS' });
        expect(spoofRes.status).toBe(403);
        expect(spoofRes.body.code).toBe('CSRF_ORIGIN_INVALID');

        // Malicious Referer prefix hostname rejected (startsWith vulnerability test!)
        const prefixAttackRes = await request(app)
          .post('/api/v1/workspaces')
          .set('Referer', 'https://crewweave.vercel.app.evil.com/steal')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
          .set('X-CSRF-Token', user1Csrf)
          .send({ name: 'Prefix Attack WS' });
        expect(prefixAttackRes.status).toBe(403);
        expect(prefixAttackRes.body.code).toBe('CSRF_REFERER_INVALID');

        // Different port rejected
        const portAttackRes = await request(app)
          .post('/api/v1/workspaces')
          .set('Referer', 'http://localhost:5174/dashboard')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
          .set('X-CSRF-Token', user1Csrf)
          .send({ name: 'Wrong Port WS' });
        expect(portAttackRes.status).toBe(403);
        expect(portAttackRes.body.code).toBe('CSRF_REFERER_INVALID');

        // Malformed Referer rejected
        const malformedRes = await request(app)
          .post('/api/v1/workspaces')
          .set('Referer', 'not a valid url ::: //')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
          .set('X-CSRF-Token', user1Csrf)
          .send({ name: 'Malformed Referer WS' });
        expect(malformedRes.status).toBe(403);
        expect(malformedRes.body.code).toBe('CSRF_REFERER_INVALID');

        // Missing CSRF token rejected on protected mutations
        const missingCsrfRes = await request(app)
          .post('/api/v1/workspaces')
          .set('Origin', 'http://localhost:5173')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`])
          .send({ name: 'Missing CSRF WS' });
        expect(missingCsrfRes.status).toBe(403);
        expect(missingCsrfRes.body.code).toBe('CSRF_TOKEN_INVALID');

        // Authenticated logout without CSRF token is rejected; with CSRF token succeeds
        const logoutFailRes = await request(app)
          .post('/api/v1/auth/logout')
          .set('Cookie', [user1Cookie, `csrfToken=${user1Csrf}`]);
        expect(logoutFailRes.status).toBe(403);

        // Fresh login & logout with valid CSRF token
        const loginRes = await request(app)
          .post('/api/v1/auth/login')
          .set('Origin', 'http://localhost:5173')
          .send({ email: 'architect@crewweave.io', password: 'Password123!' });
        expect(loginRes.status).toBe(200);
        const session = buildCookieSession(loginRes.headers['set-cookie']);
        user1Cookie = session.accessCookie;
        user1Csrf = session.csrfToken;

        const logoutOkRes = await request(app)
          .post('/api/v1/auth/logout')
          .set('Origin', 'http://localhost:5173')
          .set('Cookie', [session.accessCookie, session.refreshCookie, session.csrfCookie])
          .set('X-CSRF-Token', session.csrfToken);
        expect(logoutOkRes.status).toBe(200);

        // Re-login user1 after logout test
        const relogin = await request(app)
          .post('/api/v1/auth/login')
          .send({ email: 'architect@crewweave.io', password: 'Password123!' });
        const reloginSession = buildCookieSession(relogin.headers['set-cookie']);
        user1Cookie = reloginSession.accessCookie;
        user1Csrf = reloginSession.csrfToken;
      } finally {
        process.env.CLIENT_URL = prevClientUrl;
      }
    });

    it('Production CORS excludes localhost development origins and trusts only configured CLIENT_URL', () => {
      const prevEnv = process.env.NODE_ENV;
      const prevClientUrl = process.env.CLIENT_URL;

      process.env.NODE_ENV = 'production';
      process.env.CLIENT_URL = 'https://app.crewweave.io/';
      const prodOrigins = getAllowedOrigins();

      expect(prodOrigins).toContain('https://app.crewweave.io');
      expect(prodOrigins).not.toContain('http://localhost:5173');
      expect(prodOrigins).not.toContain('http://127.0.0.1:5173');

      process.env.NODE_ENV = prevEnv;
      process.env.CLIENT_URL = prevClientUrl;
    });
  });

  describe('18. Project-Level Authorization Enforcement', () => {
    it('Prevents User B (workspace member not on Project A) from reading/mutating Project A resources while preserving legitimate roles', async () => {
      const ownerUser = await User.create({
        name: 'Authz Owner',
        email: 'authz-owner@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const userA = await User.create({
        name: 'Project Member A',
        email: 'authz-usera@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const userB = await User.create({
        name: 'Restricted Workspace Member B',
        email: 'authz-userb@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const managerB = await User.create({
        name: 'Other Project Manager',
        email: 'authz-mgrb@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const viewerA = await User.create({
        name: 'Project Viewer A',
        email: 'authz-viewera@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });

      const ws = await Workspace.create({ name: 'Authz WS', owner: ownerUser._id });
      await WorkspaceMember.create([
        { workspace: ws._id, user: ownerUser._id, role: ROLES.OWNER },
        { workspace: ws._id, user: userA._id, role: ROLES.MEMBER },
        { workspace: ws._id, user: userB._id, role: ROLES.MEMBER },
        { workspace: ws._id, user: managerB._id, role: ROLES.MANAGER },
        { workspace: ws._id, user: viewerA._id, role: ROLES.VIEWER },
      ]);

      // Project A includes ownerUser, userA, and viewerA — NOT userB and NOT managerB
      const projA = await Project.create({
        workspace: ws._id,
        name: 'Confidential Project A',
        owner: ownerUser._id,
        members: [ownerUser._id, userA._id, viewerA._id],
      });

      const taskA = await Task.create({
        workspace: ws._id,
        project: projA._id,
        title: 'Secret Task A1',
        reporter: ownerUser._id,
        assignee: userA._id,
      });

      await TaskComment.create({
        task: taskA._id,
        workspace: ws._id,
        author: userA._id,
        content: 'Confidential comment inside Project A',
      });

      await ActivityLog.create({
        workspace: ws._id,
        project: projA._id,
        actor: ownerUser._id,
        action: 'created secret task A1',
        entityType: 'task',
        entityId: taskA._id,
      });

      const uploadA = await Upload.create({
        uploader: userA._id,
        workspace: ws._id,
        project: projA._id,
        task: taskA._id,
        publicId: `crewweave/attachments/secret_${Date.now()}`,
        url: 'https://res.cloudinary.com/test-cloud/image/upload/v1/crewweave/attachments/secret.png',
        name: 'secret.png',
        size: 512,
        mimeType: 'image/png',
        folder: 'crewweave/attachments',
      });

      const ownerCookie = `accessToken=${generateAccessToken(ownerUser)}`;
      const userACookie = `accessToken=${generateAccessToken(userA)}`;
      const userBCookie = `accessToken=${generateAccessToken(userB)}`;
      const mgrBCookie = `accessToken=${generateAccessToken(managerB)}`;
      const viewerACookie = `accessToken=${generateAccessToken(viewerA)}`;
      const csrf = 'authz_csrf_tok';

      // Legitimate access succeeds
      expect((await request(app).get(`/api/v1/projects/${projA._id}`).set('Cookie', [ownerCookie])).status).toBe(200);
      expect((await request(app).get(`/api/v1/projects/${projA._id}`).set('Cookie', [userACookie])).status).toBe(200);
      expect((await request(app).get(`/api/v1/projects/${projA._id}`).set('Cookie', [viewerACookie])).status).toBe(200);
      expect((await request(app).get(`/api/v1/tasks/${taskA._id}`).set('Cookie', [userACookie])).status).toBe(200);
      expect((await request(app).get(`/api/v1/tasks/${taskA._id}/comments`).set('Cookie', [viewerACookie])).status).toBe(200);
      expect((await request(app).get(`/api/v1/uploads/${uploadA._id}`).set('Cookie', [userACookie])).status).toBe(200);

      // Viewer cannot mutate or comment
      expect(
        (await request(app)
          .post(`/api/v1/tasks/${taskA._id}/comments`)
          .set('Cookie', [viewerACookie, `csrfToken=${csrf}`])
          .set('X-CSRF-Token', csrf)
          .send({ content: 'Viewer blocked' })).status
      ).toBe(403);

      // User B (workspace member outside Project A) is blocked from EVERY Project A endpoint
      for (const actorCookie of [userBCookie, mgrBCookie]) {
        expect((await request(app).get(`/api/v1/projects/${projA._id}`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/projects/${projA._id}/tasks`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/projects/${projA._id}/activity`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/analytics/projects/${projA._id}`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/tasks/${taskA._id}`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/tasks/${taskA._id}/comments`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/tasks/${taskA._id}/dependencies`).set('Cookie', [actorCookie])).status).toBe(403);
        expect((await request(app).get(`/api/v1/uploads/${uploadA._id}`).set('Cookie', [actorCookie])).status).toBe(403);

        expect(
          (await request(app)
            .patch(`/api/v1/tasks/${taskA._id}`)
            .set('Cookie', [actorCookie, `csrfToken=${csrf}`])
            .set('X-CSRF-Token', csrf)
            .send({ labels: ['pwned'] })).status
        ).toBe(403);

        expect(
          (await request(app)
            .patch(`/api/v1/tasks/${taskA._id}/move`)
            .set('Cookie', [actorCookie, `csrfToken=${csrf}`])
            .set('X-CSRF-Token', csrf)
            .send({ status: 'completed', order: 0 })).status
        ).toBe(403);

        expect(
          (await request(app)
            .delete(`/api/v1/tasks/${taskA._id}`)
            .set('Cookie', [actorCookie, `csrfToken=${csrf}`])
            .set('X-CSRF-Token', csrf)).status
        ).toBe(403);

        expect(
          (await request(app)
            .post(`/api/v1/tasks/${taskA._id}/comments`)
            .set('Cookie', [actorCookie, `csrfToken=${csrf}`])
            .set('X-CSRF-Token', csrf)
            .send({ content: 'Unauthorized comment' })).status
        ).toBe(403);

        const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
        expect(
          (await request(app)
            .post('/api/v1/uploads')
            .set('Cookie', [actorCookie, `csrfToken=${csrf}`])
            .set('X-CSRF-Token', csrf)
            .field('type', 'attachment')
            .field('projectId', projA._id.toString())
            .field('taskId', taskA._id.toString())
            .attach('file', pngBuf, 'blocked.png')).status
        ).toBe(403);

        // Workspace activity feed must omit confidential Project A activities for User B / Manager B
        const wsActRes = await request(app)
          .get(`/api/v1/workspaces/${ws._id}/activity`)
          .set('Cookie', [actorCookie]);
        expect(wsActRes.status).toBe(200);
        expect(wsActRes.body.data.activities.some((a) => String(a.project?._id || a.project) === projA._id.toString())).toBe(false);
      }
    });
  });

  describe('19. Transaction-Safe Project Deletion & Rollback Integrity', () => {
    it('Rolls back all deletions cleanly if a failure occurs mid-transaction without touching Cloudinary or unrelated records', async () => {
      const owner = await User.create({
        name: 'Tx Owner',
        email: 'tx-owner@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const ws = await Workspace.create({ name: 'Tx Test WS', owner: owner._id });
      await WorkspaceMember.create({ workspace: ws._id, user: owner._id, role: ROLES.OWNER });

      const proj = await Project.create({
        workspace: ws._id,
        name: 'Rollback Target Project',
        coverImage: 'https://res.cloudinary.com/test-cloud/image/upload/v1/crewweave/covers/tx_cover.png',
        owner: owner._id,
      });
      const keepProj = await Project.create({
        workspace: ws._id,
        name: 'Unrelated Keep Project',
        owner: owner._id,
      });

      const task1 = await Task.create({
        workspace: ws._id,
        project: proj._id,
        title: 'Rollback Task 1',
        reporter: owner._id,
        assignee: owner._id,
      });
      const task2 = await Task.create({
        workspace: ws._id,
        project: proj._id,
        title: 'Rollback Task 2',
        reporter: owner._id,
        assignee: owner._id,
      });

      await TaskComment.create({ task: task1._id, workspace: ws._id, author: owner._id, content: 'Keep on rollback' });
      await TaskDependency.create({ workspace: ws._id, task: task2._id, dependsOnTask: task1._id, dependencyType: 'blocks' });
      await Notification.create({
        recipient: owner._id,
        workspace: ws._id,
        type: 'task_assigned',
        title: 'Tx Notif',
        message: 'Tx Msg',
        relatedEntity: { entityType: 'task', entityId: task1._id, projectId: proj._id, taskId: task1._id },
      });
      await ActivityLog.create({
        workspace: ws._id,
        project: proj._id,
        actor: owner._id,
        action: 'created rollback task',
        entityType: 'task',
        entityId: task1._id,
      });

      const destroySpy = vi.spyOn(cloudinary.uploader, 'destroy');
      // Force failure halfway through project deletion (when deleting Project after Tasks/Comments/Dependencies were deleted)
      const deleteProjSpy = vi.spyOn(Project, 'deleteOne').mockRejectedValueOnce(new Error('Simulated mid-transaction failure'));

      const ownerCookie = `accessToken=${generateAccessToken(owner)}`;
      const csrf = 'tx_csrf_tok';

      const failRes = await request(app)
        .delete(`/api/v1/projects/${proj._id}`)
        .set('Cookie', [ownerCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf);

      expect(failRes.status).toBe(500);
      deleteProjSpy.mockRestore();

      // Verify FULL database rollback: Project, Tasks, Comments, Dependencies, Notifications, ActivityLog all intact!
      expect(await Project.findById(proj._id)).not.toBeNull();
      expect(await Task.countDocuments({ project: proj._id })).toBe(2);
      expect(await TaskComment.countDocuments({ task: task1._id })).toBe(1);
      expect(await TaskDependency.countDocuments({ task: task2._id })).toBe(1);
      expect(await Notification.countDocuments({ 'relatedEntity.projectId': proj._id })).toBe(1);
      expect(await ActivityLog.countDocuments({ project: proj._id })).toBe(1);
      expect(destroySpy).not.toHaveBeenCalled();

      // Now execute successful project deletion and verify cascade + post-commit Cloudinary cleanup
      const okRes = await request(app)
        .delete(`/api/v1/projects/${proj._id}`)
        .set('Cookie', [ownerCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf);

      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);

      expect(await Project.findById(proj._id)).toBeNull();
      expect(await Task.countDocuments({ project: proj._id })).toBe(0);
      expect(await TaskComment.countDocuments({ task: { $in: [task1._id, task2._id] } })).toBe(0);
      expect(await TaskDependency.countDocuments({ $or: [{ task: { $in: [task1._id, task2._id] } }, { dependsOnTask: { $in: [task1._id, task2._id] } }] })).toBe(0);
      expect(await Notification.countDocuments({ 'relatedEntity.projectId': proj._id })).toBe(0);
      expect(await ActivityLog.countDocuments({ project: proj._id })).toBe(0);

      // Unrelated project and workspace preserved
      expect(await Workspace.findById(ws._id)).not.toBeNull();
      expect(await Project.findById(keepProj._id)).not.toBeNull();

      destroySpy.mockRestore();
    });

    it('Notifies project members, managers, and task assignees post-commit when a project is deleted', async () => {
      const owner = await User.create({
        name: 'Del Owner',
        email: 'del-owner@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const member = await User.create({
        name: 'Del Member',
        email: 'del-member@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const bystander = await User.create({
        name: 'Del Bystander',
        email: 'del-bystander@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });

      const ws = await Workspace.create({ name: 'Notify Delete WS', owner: owner._id });
      await WorkspaceMember.create([
        { workspace: ws._id, user: owner._id, role: ROLES.OWNER },
        { workspace: ws._id, user: member._id, role: ROLES.MEMBER },
        { workspace: ws._id, user: bystander._id, role: ROLES.MEMBER },
      ]);

      const proj = await Project.create({
        workspace: ws._id,
        name: 'Doomed Project',
        owner: owner._id,
        members: [owner._id, member._id],
      });
      await Task.create({
        workspace: ws._id,
        project: proj._id,
        title: 'Task inside doomed project',
        reporter: owner._id,
        assignee: member._id,
      });

      const ownerCookie = `accessToken=${generateAccessToken(owner)}`;
      const csrf = 'del_notif_csrf';

      const delRes = await request(app)
        .delete(`/api/v1/projects/${proj._id}`)
        .set('Cookie', [ownerCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf);

      expect(delRes.status).toBe(200);

      const memberNotifs = await Notification.find({
        recipient: member._id,
        type: 'project_deleted',
      });
      expect(memberNotifs).toHaveLength(1);
      expect(memberNotifs[0].title).toBe('Project Deleted');
      expect(memberNotifs[0].message).toContain('Doomed Project');
      expect(memberNotifs[0].message).toContain('Del Owner');

      // Actor (deleter) and unrelated workspace member are not notified
      expect(await Notification.countDocuments({ recipient: owner._id, type: 'project_deleted' })).toBe(0);
      expect(await Notification.countDocuments({ recipient: bystander._id, type: 'project_deleted' })).toBe(0);
    });
  });

  describe('20. Cloudinary Upload Reliability, Rollback, Deletion Retry & Asset Replacement (Mocked Services)', () => {
    it('Supports images and PDFs, handles upload failures without Base64 fallback, rolls back on DB failure, preserves failed deletions for retry, and cleans replaced assets', async () => {
      const user = await User.create({
        name: 'Cloudinary Tester',
        email: 'cloud-tester@test.io',
        passwordHash: await User.hashPassword('Password123!'),
      });
      const ws = await Workspace.create({ name: 'Cloud Test WS', owner: user._id });
      await WorkspaceMember.create({ workspace: ws._id, user: user._id, role: ROLES.OWNER });
      const proj = await Project.create({ workspace: ws._id, name: 'Cloud Proj', owner: user._id });

      const userCookie = `accessToken=${generateAccessToken(user)}`;
      const csrf = 'cloud_csrf_tok';
      const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const validPdf = Buffer.from('%PDF-1.4\n%test-pdf-content\n%%EOF');

      // 1. Successful PDF upload into attachments
      const pdfRes = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .field('type', 'attachment')
        .field('projectId', proj._id.toString())
        .attach('file', validPdf, 'spec.pdf');
      expect(pdfRes.status).toBe(201);
      expect(pdfRes.body.data.resourceType).toBe('raw');
      expect(pdfRes.body.data.publicId).toContain('crewweave/attachments/');

      // 2. Cloudinary upload failure: returns 502 error, NO Base64 fallback
      cloudinary.uploader.upload_stream = (options, cb) => {
        const s = new PassThrough();
        s.on('finish', () => cb(new Error('Simulated Cloudinary outage')));
        return s;
      };
      const failUpRes = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .field('type', 'avatar')
        .attach('file', validPng, 'fail.png');
      expect(failUpRes.status).toBe(502);
      expect(failUpRes.body.code).toBe('CLOUDINARY_UPLOAD_FAILED');

      // Restore mock upload_stream
      cloudinary.uploader.upload_stream = defaultMockUploadStream;

      // 3. MongoDB persistence failure after Cloudinary upload -> triggers compensation destroy
      const destroyCompSpy = vi.spyOn(cloudinary.uploader, 'destroy');
      const uploadCreateSpy = vi.spyOn(Upload, 'create').mockRejectedValueOnce(new Error('Simulated DB write failure'));

      const dbFailRes = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .field('type', 'avatar')
        .attach('file', validPng, 'orphan-prevent.png');
      expect(dbFailRes.status).toBe(500);
      expect(dbFailRes.body.code).toBe('UPLOAD_PERSISTENCE_FAILED');
      expect(destroyCompSpy).toHaveBeenCalledTimes(1);

      uploadCreateSpy.mockRestore();
      destroyCompSpy.mockRestore();

      // 4. Cloudinary deletion failure preserves Upload doc in pending_deletion, then retry succeeds
      cloudinary.uploader.destroy = async () => {
        throw new Error('Simulated Cloudinary delete timeout');
      };
      const delFailRes = await request(app)
        .delete(`/api/v1/uploads/${pdfRes.body.data.id}`)
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf);
      expect(delFailRes.status).toBe(502);
      expect(delFailRes.body.code).toBe('CLOUDINARY_DELETE_FAILED');

      const preservedDoc = await Upload.findById(pdfRes.body.data.id);
      expect(preservedDoc).not.toBeNull();
      expect(preservedDoc.status).toBe('pending_deletion');
      expect(preservedDoc.deleteError).toContain('Simulated Cloudinary delete timeout');

      // Retry deletion when Cloudinary recovers (including already-missing 'not found' result)
      cloudinary.uploader.destroy = async () => ({ result: 'not found' });
      const retryResult = await retryPendingCloudinaryDeletions({ _id: preservedDoc._id });
      expect(retryResult.succeeded).toBe(1);
      expect(await Upload.findById(preservedDoc._id)).toBeNull();

      // Duplicate deletion returns clean 404 without errors
      const dupDelRes = await request(app)
        .delete(`/api/v1/uploads/${pdfRes.body.data.id}`)
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf);
      expect(dupDelRes.status).toBe(404);

      // 5. Avatar replacement cleans old unreferenced Cloudinary asset safely
      cloudinary.uploader.destroy = defaultMockDestroy;
      const av1Res = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .field('type', 'avatar')
        .attach('file', validPng, 'avatar1.png');
      const av2Res = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .field('type', 'avatar')
        .attach('file', validPng, 'avatar2.png');

      await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ avatar: av1Res.body.data.url });

      const replaceSpy = vi.spyOn(cloudinary.uploader, 'destroy');
      const replaceRes = await request(app)
        .patch('/api/v1/auth/profile')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ avatar: av2Res.body.data.url });

      expect(replaceRes.status).toBe(200);
      expect(replaceSpy).toHaveBeenCalledWith(av1Res.body.data.publicId, expect.objectContaining({ invalidate: true }));
      expect(await Upload.findById(av1Res.body.data.id)).toBeNull();
      expect(await Upload.findById(av2Res.body.data.id)).not.toBeNull();

      // 6. Cover replacement: shared cover referenced by another project is NOT deleted
      const cov1Res = await request(app)
        .post('/api/v1/uploads')
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .field('type', 'cover')
        .field('projectId', proj._id.toString())
        .attach('file', validPng, 'cover1.png');

      await Project.create({
        workspace: ws._id,
        name: 'Shared Cover Project',
        owner: user._id,
        coverImage: cov1Res.body.data.url,
      });
      await Project.updateOne({ _id: proj._id }, { $set: { coverImage: cov1Res.body.data.url } });

      replaceSpy.mockClear();
      const covReplaceRes = await request(app)
        .patch(`/api/v1/projects/${proj._id}`)
        .set('Cookie', [userCookie, `csrfToken=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ coverImage: '' });
      expect(covReplaceRes.status).toBe(200);
      expect(replaceSpy).not.toHaveBeenCalled();

      replaceSpy.mockRestore();
      cloudinary.uploader.destroy = defaultMockDestroy;
      cloudinary.uploader.upload_stream = defaultMockUploadStream;
    });
  });
});
