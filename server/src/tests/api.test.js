import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/database.js';
import User from '../models/User.js';

describe('CrewWeave Backend API Tests', () => {
  let authCookie = null;
  let accessToken = null;
  let createdWorkspaceId = null;
  let createdProjectId = null;
  let createdTaskId1 = null;
  let createdTaskId2 = null;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await connectDB();
  }, 60000);

  afterAll(async () => {
    await disconnectDB();
  }, 30000);

  describe('Health Check', () => {
    it('GET /api/health returns 200 and status ok', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  describe('Authentication Endpoints', () => {
    it('POST /api/v1/auth/register creates a new user and auto-generates workspace', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test Engineer',
          email: 'test.eng@crewweave.io',
          password: 'Password123!',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('test.eng@crewweave.io');
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.defaultWorkspaceId).toBeDefined();

      createdWorkspaceId = res.body.data.defaultWorkspaceId;
      accessToken = res.body.data.accessToken;
    });

    it('POST /api/v1/auth/login authenticates user and sets cookies', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'test.eng@crewweave.io',
          password: 'Password123!',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      authCookie = cookies;
      accessToken = res.body.data.accessToken;
    });

    it('GET /api/v1/auth/me returns current user details and memberships', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('test.eng@crewweave.io');
      expect(res.body.data.workspaces.length).toBeGreaterThan(0);
    });
  });

  describe('Workspace & RBAC Endpoints', () => {
    it('GET /api/v1/workspaces returns list of accessible workspaces', async () => {
      const res = await request(app)
        .get('/api/v1/workspaces')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    it('GET /api/v1/workspaces/:workspaceId returns workspace detail', async () => {
      const res = await request(app)
        .get(`/api/v1/workspaces/${createdWorkspaceId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data._id).toBe(createdWorkspaceId.toString());
      expect(res.body.data.currentUserRole).toBe('Owner');
    });
  });

  describe('Projects & Tasks Endpoints', () => {
    it('POST /api/v1/workspaces/:workspaceId/projects creates a new project', async () => {
      const res = await request(app)
        .post(`/api/v1/workspaces/${createdWorkspaceId}/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Core Engine 1.0',
          description: 'Initial sprint release project',
          priority: 'urgent',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Core Engine 1.0');
      createdProjectId = res.body.data._id;
    });

    it('POST /api/v1/projects/:projectId/tasks creates tasks', async () => {
      const res1 = await request(app)
        .post(`/api/v1/projects/${createdProjectId}/tasks`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Database indexing optimization',
          priority: 'high',
          status: 'todo',
        });

      expect(res1.status).toBe(201);
      expect(res1.body.success).toBe(true);
      createdTaskId1 = res1.body.data._id;

      const res2 = await request(app)
        .post(`/api/v1/projects/${createdProjectId}/tasks`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'WebSocket presence integration',
          priority: 'urgent',
          status: 'in_progress',
        });

      expect(res2.status).toBe(201);
      createdTaskId2 = res2.body.data._id;
    });

    it('PATCH /api/v1/tasks/:taskId/move moves and reorders task', async () => {
      const res = await request(app)
        .patch(`/api/v1/tasks/${createdTaskId1}/move`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          status: 'completed',
          order: 0,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('completed');
      expect(res.body.data.completedAt).toBeDefined();
    });

    it('POST /api/v1/tasks/:taskId/dependencies creates valid dependency', async () => {
      const res = await request(app)
        .post(`/api/v1/tasks/${createdTaskId2}/dependencies`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          dependsOnTaskId: createdTaskId1,
          dependencyType: 'blocks',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });

    it('POST /api/v1/tasks/:taskId/dependencies prevents circular dependencies', async () => {
      // Trying to make Task1 depend on Task2 when Task2 already depends on Task1
      const res = await request(app)
        .post(`/api/v1/tasks/${createdTaskId1}/dependencies`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          dependsOnTaskId: createdTaskId2,
          dependencyType: 'blocks',
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Circular dependency detected');
    });
  });

  describe('Analytics Endpoints', () => {
    it('GET /api/v1/analytics/dashboard returns aggregated metrics', async () => {
      const res = await request(app)
        .get(`/api/v1/analytics/dashboard?workspaceId=${createdWorkspaceId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.summary.totalProjects).toBe(1);
      expect(res.body.data.summary.totalTasks).toBe(2);
      expect(res.body.data.summary.completedTasks).toBe(1);
      expect(res.body.data.summary.completionRate).toBe(50);
    });
  });
});
