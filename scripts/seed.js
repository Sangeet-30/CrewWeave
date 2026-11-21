import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables exclusively from server/.env
dotenv.config({ path: path.resolve(__dirname, '../server/.env') });

import { connectDB, disconnectDB } from '../server/src/config/database.js';
import User from '../server/src/models/User.js';
import Workspace from '../server/src/models/Workspace.js';
import WorkspaceMember, { ROLES } from '../server/src/models/WorkspaceMember.js';
import Project, { PROJECT_STATUS, PROJECT_PRIORITY } from '../server/src/models/Project.js';
import Task, { TASK_STATUS, TASK_PRIORITY } from '../server/src/models/Task.js';
import TaskComment from '../server/src/models/TaskComment.js';
import TaskDependency from '../server/src/models/TaskDependency.js';
import ActivityLog from '../server/src/models/ActivityLog.js';
import Notification from '../server/src/models/Notification.js';
import Invitation from '../server/src/models/Invitation.js';

export const seedDatabase = async () => {
  try {
    console.log('\n========================================================');
    console.log('🌱 Starting CrewWeave Database Seed...');
    console.log('========================================================');

    console.log('[Seed] Connecting to database...');
    await connectDB();

    console.log('[Seed] Clearing existing collection data...');
    await Promise.all([
      User.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Invitation.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      TaskComment.deleteMany({}),
      TaskDependency.deleteMany({}),
      ActivityLog.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    console.log('[Seed] Hashing master password and creating demo users...');
    const passwordHash = await User.hashPassword('Password123!');

    const users = await User.create([
      {
        name: 'Alex Rivera',
        email: 'alex@crewweave.io',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&h=256&q=80',
        bio: 'Product Architect & Engineering Lead at CrewWeave.',
        isVerified: true,
        isDemo: true,
        preferences: { theme: 'light' },
      },
      {
        name: 'Sarah Chen',
        email: 'sarah@crewweave.io',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&h=256&q=80',
        bio: 'Senior Technical Product Manager.',
        isVerified: true,
        isDemo: true,
        preferences: { theme: 'light' },
      },
      {
        name: 'Marcus Johnson',
        email: 'marcus@crewweave.io',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&h=256&q=80',
        bio: 'Senior Full-Stack Engineer specializing in real-time systems.',
        isVerified: true,
        isDemo: true,
        preferences: { theme: 'dark' },
      },
      {
        name: 'Elena Rostova',
        email: 'elena@crewweave.io',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=256&h=256&q=80',
        bio: 'Lead UI/UX Designer & Design Systems advocate.',
        isVerified: true,
        isDemo: true,
        preferences: { theme: 'light' },
      },
      {
        name: 'David Kim',
        email: 'david@crewweave.io',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&h=256&q=80',
        bio: 'Cloud Architect & DevOps Infrastructure Lead.',
        isVerified: true,
        isDemo: true,
        preferences: { theme: 'dark' },
      },
      {
        name: 'Sangeet',
        email: 'sangeet1@gmail.com',
        passwordHash,
        avatar: '',
        bio: 'Full-Stack Developer & Workspace Manager.',
        isVerified: true,
        preferences: { theme: 'light' },
      },
    ]);

    const [alex, sarah, marcus, elena, david, sangeet] = users;

    console.log('[Seed] Creating flagship workspace "CrewWeave HQ"...');
    const workspace = await Workspace.create({
      name: 'CrewWeave HQ',
      description: 'Central collaborative engineering and design organization for CrewWeave.',
      owner: alex._id,
      settings: {
        brandColor: '#6847E8',
        defaultRole: 'Member',
        allowMemberInvites: true,
      },
    });

    console.log('[Seed] Assigning workspace role memberships...');
    await WorkspaceMember.create([
      { workspace: workspace._id, user: alex._id, role: ROLES.OWNER },
      { workspace: workspace._id, user: sarah._id, role: ROLES.MANAGER, invitedBy: alex._id },
      { workspace: workspace._id, user: sangeet._id, role: ROLES.MANAGER, invitedBy: alex._id },
      { workspace: workspace._id, user: marcus._id, role: ROLES.TEAM_LEADER, invitedBy: alex._id },
      { workspace: workspace._id, user: elena._id, role: ROLES.MEMBER, invitedBy: sarah._id },
      { workspace: workspace._id, user: david._id, role: ROLES.VIEWER, invitedBy: sarah._id },
    ]);

    console.log('[Seed] Creating personal workspace for Sangeet...');
    const sangeetWorkspace = await Workspace.create({
      name: "Sangeet's Workspace",
      description: 'Personal collaborative workspace in CrewWeave.',
      owner: sangeet._id,
      settings: {
        brandColor: '#6847E8',
        defaultRole: 'Member',
        allowMemberInvites: true,
      },
    });

    await WorkspaceMember.create({
      workspace: sangeetWorkspace._id,
      user: sangeet._id,
      role: ROLES.OWNER,
    });

    console.log('[Seed] Creating project portfolios...');
    const project1 = await Project.create({
      workspace: workspace._id,
      name: 'CrewWeave Web Platform',
      description: 'Next-generation MERN collaborative workspace with Kanban boards, live presence, and deep analytics.',
      coverImage: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=800&q=80',
      owner: alex._id,
      members: [alex._id, sarah._id, sangeet._id, marcus._id, elena._id, david._id],
      status: PROJECT_STATUS.IN_PROGRESS,
      priority: PROJECT_PRIORITY.URGENT,
      startDate: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
      dueDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
    });

    const project2 = await Project.create({
      workspace: workspace._id,
      name: 'Design System & Component Library',
      description: 'Tokenized purple & lavender component system built for high density and accessible interactions.',
      coverImage: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=800&q=80',
      owner: sarah._id,
      members: [sarah._id, elena._id, alex._id, marcus._id],
      status: PROJECT_STATUS.IN_PROGRESS,
      priority: PROJECT_PRIORITY.HIGH,
      startDate: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
      dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    });

    const project3 = await Project.create({
      workspace: workspace._id,
      name: 'Cloud Infrastructure & Security',
      description: 'Zero-trust RBAC authorization, automated backup pipelines, and rate-limited endpoints.',
      coverImage: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80',
      owner: alex._id,
      members: [alex._id, david._id, marcus._id],
      status: PROJECT_STATUS.COMPLETED,
      priority: PROJECT_PRIORITY.MEDIUM,
      startDate: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    });

    const project4 = await Project.create({
      workspace: workspace._id,
      name: 'Testing & QA Project',
      description: 'Sandbox project for testing creator permissions, task completion locks, and deadline validation.',
      owner: sangeet._id,
      members: [sangeet._id, alex._id, sarah._id],
      status: PROJECT_STATUS.IN_PROGRESS,
      priority: PROJECT_PRIORITY.HIGH,
      startDate: new Date(),
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });

    console.log('[Seed] Populating project tasks across Kanban workflow...');
    const tasksP1 = await Task.create([
      // To Do
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Implement drag-and-drop column reordering with dnd-kit',
        description: 'Allow fluid task reordering inside columns and smooth cross-column transfer with visual drop indicators.',
        status: TASK_STATUS.TODO,
        priority: TASK_PRIORITY.HIGH,
        assignee: marcus._id,
        reporter: sarah._id,
        labels: ['Frontend', 'Kanban', 'UI'],
        order: 0,
        startDate: new Date(),
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Design mobile drawer sheet for task details',
        description: 'Ensure smooth swipe-down gestures and full keyboard navigation compliance on mobile devices.',
        status: TASK_STATUS.TODO,
        priority: TASK_PRIORITY.MEDIUM,
        assignee: elena._id,
        reporter: alex._id,
        labels: ['Mobile', 'Design', 'Drawer'],
        order: 1,
        startDate: new Date(),
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      },
      // In Progress
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Real-time Socket.IO workspace broadcast channel',
        description: 'Verify workspace membership before room join and dispatch live activity feed & task movements.',
        status: TASK_STATUS.IN_PROGRESS,
        priority: TASK_PRIORITY.URGENT,
        assignee: marcus._id,
        reporter: alex._id,
        labels: ['Backend', 'WebSocket', 'Realtime'],
        order: 0,
        startDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Aggregate dashboard productivity charts with Recharts',
        description: 'Render responsive weekly task completion line graphs and donut distribution charts.',
        status: TASK_STATUS.IN_PROGRESS,
        priority: TASK_PRIORITY.HIGH,
        assignee: alex._id,
        reporter: sarah._id,
        labels: ['Analytics', 'Recharts', 'Charts'],
        order: 1,
        startDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      },
      // In Review
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Task dependency validation and circular cycle check',
        description: 'Prevent circular task loops through graph DFS check before creating task dependency edges.',
        status: TASK_STATUS.IN_REVIEW,
        priority: TASK_PRIORITY.HIGH,
        assignee: david._id,
        reporter: marcus._id,
        labels: ['Backend', 'Algorithm', 'Security'],
        order: 0,
        startDate: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      },
      // Completed
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Multi-role RBAC authorization middleware setup',
        description: 'Owner, Admin, Manager, Member, and Viewer permissions enforced at the controller layer.',
        status: TASK_STATUS.COMPLETED,
        priority: TASK_PRIORITY.URGENT,
        assignee: alex._id,
        reporter: alex._id,
        labels: ['Security', 'Backend', 'Auth'],
        order: 0,
        startDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project1._id,
        title: 'Dark and light theme token palette architecture',
        description: 'Full CSS variable token architecture with brand purple #6847E8 and high contrast dark theme #151321.',
        status: TASK_STATUS.COMPLETED,
        priority: TASK_PRIORITY.MEDIUM,
        assignee: elena._id,
        reporter: alex._id,
        labels: ['CSS Modules', 'Theme', 'Brand'],
        order: 1,
        startDate: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      },
    ]);

    await Task.create({
      workspace: workspace._id,
      project: project4._id,
      title: 'Verify creator-only completion and task lock',
      description: 'Test that only the project creator can mark project as completed and reopen it, and that tasks become locked when completed.',
      status: TASK_STATUS.TODO,
      priority: TASK_PRIORITY.HIGH,
      assignee: sangeet._id,
      reporter: sangeet._id,
      labels: ['Testing', 'QA'],
      order: 0,
      startDate: new Date(),
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    console.log('[Seed] Linking task comments & dependencies...');
    const [taskDnd, , taskSocket, taskCharts, , , taskTheme] = tasksP1;

    await TaskComment.create([
      {
        task: taskSocket._id,
        workspace: workspace._id,
        author: alex._id,
        content: 'Please make sure room membership is strictly checked on socket handshake as well.',
        mentions: [marcus._id],
      },
      {
        task: taskSocket._id,
        workspace: workspace._id,
        author: marcus._id,
        content: 'Implemented! Sockets only join workspace rooms after verified database check.',
      },
      {
        task: taskCharts._id,
        workspace: workspace._id,
        author: elena._id,
        content: 'Using our brand #6847E8 for the primary metric and #9275FF for hover accents. Looks gorgeous!',
      },
    ]);

    await TaskDependency.create({
      workspace: workspace._id,
      task: taskDnd._id,
      dependsOnTask: taskSocket._id,
      dependencyType: 'blocks',
    });

    console.log('[Seed] Generating initial notifications...');
    await Notification.create([
      {
        recipient: alex._id,
        workspace: workspace._id,
        type: 'task_assigned',
        title: 'Task Assigned',
        message: 'You were assigned to "Aggregate dashboard productivity charts with Recharts".',
        relatedEntity: { entityType: 'task', taskId: taskCharts._id, projectId: project1._id },
        isRead: false,
      },
      {
        recipient: alex._id,
        workspace: workspace._id,
        type: 'comment_mention',
        title: 'New Mention',
        message: 'Marcus Johnson mentioned you in a comment.',
        relatedEntity: { entityType: 'comment', taskId: taskSocket._id, projectId: project1._id },
        isRead: false,
      },
      {
        recipient: alex._id,
        workspace: workspace._id,
        type: 'task_deadline_approaching',
        title: 'Task Deadline Approaching',
        message: 'Task "Aggregate dashboard productivity charts" is due in 2 days.',
        relatedEntity: { entityType: 'task', taskId: taskCharts._id, projectId: project1._id },
        isRead: true,
      },
    ]);

    console.log('[Seed] Creating realistic activity logs...');
    await ActivityLog.create([
      {
        workspace: workspace._id,
        project: project1._id,
        actor: alex._id,
        action: 'created the workspace "CrewWeave HQ"',
        entityType: 'workspace',
        entityId: workspace._id,
      },
      {
        workspace: workspace._id,
        project: project1._id,
        actor: alex._id,
        action: 'created project "CrewWeave Web Platform"',
        entityType: 'project',
        entityId: project1._id,
      },
      {
        workspace: workspace._id,
        project: project2._id,
        actor: sarah._id,
        action: 'created project "Design System & Component Library"',
        entityType: 'project',
        entityId: project2._id,
      },
      {
        workspace: workspace._id,
        project: project3._id,
        actor: alex._id,
        action: 'created project "Cloud Infrastructure & Security"',
        entityType: 'project',
        entityId: project3._id,
      },
      {
        workspace: workspace._id,
        project: project1._id,
        actor: marcus._id,
        action: 'moved task "Real-time Socket.IO workspace broadcast channel" to in progress',
        entityType: 'task',
        entityId: taskSocket._id,
      },
      {
        workspace: workspace._id,
        project: project1._id,
        actor: elena._id,
        action: 'completed task "Dark and light theme token palette architecture"',
        entityType: 'task',
        entityId: taskTheme._id,
      },
    ]);

    console.log('\n========================================================');
    console.log('✅ CrewWeave Database Seeding Completed Successfully!');
    console.log('========================================================');
    console.log('Demo Users (All accounts use password: Password123!):');
    console.log(' 👑 Alex Rivera   (Owner):       alex@crewweave.io');
    console.log(' 🛡️ Sarah Chen    (Manager):     sarah@crewweave.io');
    console.log(' ⚡ Marcus Johnson (Team-leader): marcus@crewweave.io');
    console.log(' 🎨 Elena Rostova (Member):      elena@crewweave.io');
    console.log(' 👁️ David Kim     (Viewer):      david@crewweave.io');
    console.log('========================================================\n');
  } catch (error) {
    console.error('[Seed Error]:', error);
    process.exit(1);
  } finally {
    await disconnectDB();
  }
};

// Execute if run directly
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase();
}
