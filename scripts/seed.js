import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import readline from 'readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables exclusively from server/.env while preserving test environment
const originalEnv = process.env.NODE_ENV;
dotenv.config({ path: path.resolve(__dirname, '../server/.env') });
if (originalEnv === 'test') {
  process.env.NODE_ENV = 'test';
}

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

export const DEMO_FLAGSHIP_IDENTIFIER = 'demo-workspace-crewweave-hq';
export const DEMO_SECONDARY_IDENTIFIER = 'demo-workspace-jordan-taylor';

export const DEMO_USER_DEFINITIONS = [
  {
    name: 'Alex Rivera',
    email: 'alex@crewweave.io',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&h=256&q=80',
    bio: 'Product Architect & Engineering Lead at CrewWeave.',
    roleInHQ: ROLES.OWNER,
    preferences: { theme: 'light' },
  },
  {
    name: 'Sarah Chen',
    email: 'sarah@crewweave.io',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&h=256&q=80',
    bio: 'Senior Technical Product Manager.',
    roleInHQ: ROLES.MANAGER,
    preferences: { theme: 'light' },
  },
  {
    name: 'Jordan Taylor',
    email: 'jordan@crewweave.io',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&h=256&q=80',
    bio: 'Engineering Manager & Technical Program Lead.',
    roleInHQ: ROLES.MANAGER,
    preferences: { theme: 'light' },
  },
  {
    name: 'Marcus Johnson',
    email: 'marcus@crewweave.io',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&h=256&q=80',
    bio: 'Senior Full-Stack Engineer specializing in real-time systems.',
    roleInHQ: ROLES.TEAM_LEADER,
    preferences: { theme: 'dark' },
  },
  {
    name: 'Elena Rostova',
    email: 'elena@crewweave.io',
    avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=256&h=256&q=80',
    bio: 'Lead UI/UX Designer & Design Systems advocate.',
    roleInHQ: ROLES.MEMBER,
    preferences: { theme: 'light' },
  },
  {
    name: 'David Kim',
    email: 'david@crewweave.io',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&h=256&q=80',
    bio: 'Cloud Architect & DevOps Infrastructure Lead.',
    roleInHQ: ROLES.VIEWER,
    preferences: { theme: 'dark' },
  },
];

const askConfirmation = (question) => {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    });
  });
};

export const seedDatabase = async (options = {}) => {
  const isReset = options.reset || process.argv.includes('--reset');
  const confirmed = options.confirmed || process.argv.includes('--confirm') || process.env.CONFIRM_RESET === 'true';

  try {
    console.log('\n========================================================');
    console.log('🌱 Starting CrewWeave Safe Database Seed...');
    console.log(`[Seed Mode]: ${isReset ? '⚠️ DESTRUCTIVE RESET (Demo Dataset)' : '✅ SAFE UPSERT (Non-destructive)'}`);
    console.log('========================================================');

    if (isReset) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('[Security Block] Destructive reset (--reset) is strictly prohibited in production environment.');
      }

      if (!confirmed && process.stdin.isTTY) {
        const reply = await askConfirmation(
          '⚠️ WARNING: --reset will purge and rebuild demo records. Continue? (yes/no): '
        );
        if (reply !== 'yes' && reply !== 'y') {
          console.log('[Seed] Reset cancelled by user.');
          return;
        }
      } else if (!confirmed) {
        throw new Error('Destructive reset requires --confirm flag or CONFIRM_RESET=true.');
      }
    }

    console.log('[Seed] Connecting to database...');
    await connectDB();

    const passwordHash = await User.hashPassword('Password123!');

    // 1. Upsert / synchronize demo users
    console.log('[Seed] Upserting demo users...');
    const userMap = {};

    for (const def of DEMO_USER_DEFINITIONS) {
      const user = await User.findOneAndUpdate(
        { email: def.email.toLowerCase() },
        {
          $set: {
            name: def.name,
            email: def.email.toLowerCase(),
            avatar: def.avatar,
            bio: def.bio,
            isVerified: true,
            isDemo: true,
            isActive: true,
            isDeleted: false,
            preferences: def.preferences,
            passwordHash,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      userMap[def.email.toLowerCase()] = user;
    }

    const alex = userMap['alex@crewweave.io'];
    const sarah = userMap['sarah@crewweave.io'];
    const jordan = userMap['jordan@crewweave.io'];
    const marcus = userMap['marcus@crewweave.io'];
    const elena = userMap['elena@crewweave.io'];
    const david = userMap['david@crewweave.io'];

    // 2. Upsert flagship workspace "CrewWeave HQ" using stable demo identifier
    console.log('[Seed] Upserting flagship workspace "CrewWeave HQ"...');
    const workspace = await Workspace.findOneAndUpdate(
      { demoIdentifier: DEMO_FLAGSHIP_IDENTIFIER },
      {
        $set: {
          name: 'CrewWeave HQ',
          description: 'Central collaborative engineering and design organization for CrewWeave.',
          owner: alex._id,
          isDemo: true,
          demoIdentifier: DEMO_FLAGSHIP_IDENTIFIER,
          settings: {
            brandColor: '#6847E8',
            defaultRole: 'Member',
            allowMemberInvites: true,
          },
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // 3. Upsert role memberships for CrewWeave HQ
    console.log('[Seed] Synchronizing workspace memberships...');
    for (const def of DEMO_USER_DEFINITIONS) {
      const u = userMap[def.email.toLowerCase()];
      await WorkspaceMember.findOneAndUpdate(
        { workspace: workspace._id, user: u._id },
        {
          $set: {
            role: def.roleInHQ,
            invitedBy: def.roleInHQ === ROLES.OWNER ? undefined : alex._id,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    // Upsert personal workspace for Jordan Taylor using stable demo identifier
    console.log('[Seed] Synchronizing demo secondary workspace...');
    const jordanWorkspace = await Workspace.findOneAndUpdate(
      { demoIdentifier: DEMO_SECONDARY_IDENTIFIER },
      {
        $set: {
          name: "Jordan's Workspace",
          description: 'Collaborative product development workspace.',
          owner: jordan._id,
          isDemo: true,
          demoIdentifier: DEMO_SECONDARY_IDENTIFIER,
          settings: {
            brandColor: '#6847E8',
            defaultRole: 'Member',
            allowMemberInvites: true,
          },
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await WorkspaceMember.findOneAndUpdate(
      { workspace: jordanWorkspace._id, user: jordan._id },
      { $set: { role: ROLES.OWNER } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // If reset is explicitly requested, clear only workspace projects/tasks/comments/deps for CrewWeave HQ
    if (isReset) {
      console.log('[Seed Reset] Purging demo projects and tasks for CrewWeave HQ...');
      const oldProjects = await Project.find({ workspace: workspace._id });
      const oldProjectIds = oldProjects.map((p) => p._id);
      const oldTasks = await Task.find({ workspace: workspace._id });
      const oldTaskIds = oldTasks.map((t) => t._id);

      await Promise.all([
        TaskComment.deleteMany({ task: { $in: oldTaskIds } }),
        TaskDependency.deleteMany({ workspace: workspace._id }),
        Notification.deleteMany({ workspace: workspace._id }),
        ActivityLog.deleteMany({ workspace: workspace._id }),
        Task.deleteMany({ workspace: workspace._id }),
        Project.deleteMany({ workspace: workspace._id }),
      ]);
    }

    // 4. Upsert project portfolios
    console.log('[Seed] Upserting demo projects...');
    const project1 = await Project.findOneAndUpdate(
      { workspace: workspace._id, name: 'CrewWeave Web Platform' },
      {
        $set: {
          workspace: workspace._id,
          name: 'CrewWeave Web Platform',
          description: 'Next-generation MERN collaborative workspace with Kanban boards, live presence, and deep analytics.',
          coverImage: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=800&q=80',
          owner: alex._id,
          manager: sarah._id,
          managers: [sarah._id, jordan._id],
          members: [alex._id, sarah._id, jordan._id, marcus._id, elena._id, david._id],
          status: PROJECT_STATUS.IN_PROGRESS,
          priority: PROJECT_PRIORITY.URGENT,
          startDate: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
          dueDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const project2 = await Project.findOneAndUpdate(
      { workspace: workspace._id, name: 'Design System & Component Library' },
      {
        $set: {
          workspace: workspace._id,
          name: 'Design System & Component Library',
          description: 'Tokenized purple & lavender component system built for high density and accessible interactions.',
          coverImage: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=800&q=80',
          owner: sarah._id,
          manager: sarah._id,
          managers: [sarah._id],
          members: [sarah._id, elena._id, alex._id, marcus._id],
          status: PROJECT_STATUS.IN_PROGRESS,
          priority: PROJECT_PRIORITY.HIGH,
          startDate: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
          dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const project3 = await Project.findOneAndUpdate(
      { workspace: workspace._id, name: 'Cloud Infrastructure & Security' },
      {
        $set: {
          workspace: workspace._id,
          name: 'Cloud Infrastructure & Security',
          description: 'Zero-trust RBAC authorization, automated backup pipelines, and rate-limited endpoints.',
          coverImage: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80',
          owner: alex._id,
          manager: alex._id,
          managers: [alex._id],
          members: [alex._id, david._id, marcus._id],
          status: PROJECT_STATUS.COMPLETED,
          priority: PROJECT_PRIORITY.MEDIUM,
          startDate: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
          dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const project4 = await Project.findOneAndUpdate(
      { workspace: workspace._id, name: 'Testing & QA Project' },
      {
        $set: {
          workspace: workspace._id,
          name: 'Testing & QA Project',
          description: 'Sandbox project for testing creator permissions, task completion locks, and deadline validation.',
          coverImage: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80',
          owner: jordan._id,
          manager: jordan._id,
          managers: [jordan._id],
          members: [jordan._id, alex._id, sarah._id, marcus._id, elena._id, david._id],
          status: PROJECT_STATUS.IN_PROGRESS,
          priority: PROJECT_PRIORITY.HIGH,
          startDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const project5 = await Project.findOneAndUpdate(
      { workspace: workspace._id, name: 'Customer Onboarding & Analytics Portal' },
      {
        $set: {
          workspace: workspace._id,
          name: 'Customer Onboarding & Analytics Portal',
          description: 'Self-serve workspace setup flow, interactive team metrics, and executive delivery reporting.',
          coverImage: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80',
          owner: sarah._id,
          manager: sarah._id,
          managers: [sarah._id],
          members: [sarah._id, alex._id, marcus._id, elena._id, david._id],
          status: PROJECT_STATUS.PLANNING,
          priority: PROJECT_PRIORITY.MEDIUM,
          startDate: new Date(),
          dueDate: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // 5. Upsert tasks across Kanban workflow for all 5 projects
    console.log('[Seed] Upserting project tasks...');
    const demoTasks = [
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
      // Project 2: Design System & Component Library
      {
        workspace: workspace._id,
        project: project2._id,
        title: 'Audit modal and drawer keyboard focus traps',
        description: 'Verify Escape handling and focus restoration across confirmation and creation modals.',
        status: TASK_STATUS.TODO,
        priority: TASK_PRIORITY.HIGH,
        assignee: elena._id,
        reporter: sarah._id,
        labels: ['Accessibility', 'Design System'],
        order: 0,
        startDate: new Date(),
        dueDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project2._id,
        title: 'Build responsive breakpoint grid utilities',
        description: 'Standardize mobile and tablet grid utilities for dashboards, projects, and analytics.',
        status: TASK_STATUS.IN_PROGRESS,
        priority: TASK_PRIORITY.HIGH,
        assignee: marcus._id,
        reporter: sarah._id,
        labels: ['CSS', 'Responsive'],
        order: 0,
        startDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project2._id,
        title: 'Standardize badge and status pill color contrast',
        description: 'Check WCAG AA contrast ratios for all status pills in both light and dark themes.',
        status: TASK_STATUS.COMPLETED,
        priority: TASK_PRIORITY.MEDIUM,
        assignee: elena._id,
        reporter: sarah._id,
        labels: ['UI', 'Tokens'],
        order: 0,
        startDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      },
      // Project 3: Cloud Infrastructure & Security (Completed)
      {
        workspace: workspace._id,
        project: project3._id,
        title: 'Configure Cloudinary signed asset cleanup lifecycle',
        description: 'Ensure replaced avatars, covers, and deleted attachments clean up cleanly post-commit.',
        status: TASK_STATUS.COMPLETED,
        priority: TASK_PRIORITY.HIGH,
        assignee: marcus._id,
        reporter: alex._id,
        labels: ['Cloudinary', 'Storage'],
        order: 0,
        startDate: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project3._id,
        title: 'Enforce strict Origin/Referer CSRF verification',
        description: 'Validate request origin URL parsing on authenticated state-changing API mutations.',
        status: TASK_STATUS.COMPLETED,
        priority: TASK_PRIORITY.URGENT,
        assignee: sarah._id,
        reporter: alex._id,
        labels: ['Security', 'CSRF'],
        order: 1,
        startDate: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      },
      // Project 4: Testing & QA Project
      {
        workspace: workspace._id,
        project: project4._id,
        title: 'Verify creator-only completion and task lock',
        description: 'Test that only the project creator can mark project as completed and reopen it, and that tasks become locked when completed.',
        status: TASK_STATUS.TODO,
        priority: TASK_PRIORITY.HIGH,
        assignee: jordan._id,
        reporter: jordan._id,
        labels: ['Testing', 'QA'],
        order: 0,
        startDate: new Date(),
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project4._id,
        title: 'Run end-to-end workspace invitation accept and decline checks',
        description: 'Validate notification invite cards, email mismatch switching, and member onboarding flow.',
        status: TASK_STATUS.IN_REVIEW,
        priority: TASK_PRIORITY.MEDIUM,
        assignee: sarah._id,
        reporter: jordan._id,
        labels: ['QA', 'Invitations'],
        order: 0,
        startDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project4._id,
        title: 'Validate mobile login and signup viewport layouts',
        description: 'Confirm zero horizontal overflow across 360px and 390px viewports on auth and workspace screens.',
        status: TASK_STATUS.IN_PROGRESS,
        priority: TASK_PRIORITY.HIGH,
        assignee: elena._id,
        reporter: jordan._id,
        labels: ['QA', 'Mobile'],
        order: 0,
        startDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      },
      // Project 5: Customer Onboarding & Analytics Portal
      {
        workspace: workspace._id,
        project: project5._id,
        title: 'Streamline multi-step workspace onboarding wizard',
        description: 'Ensure smooth transitions from avatar upload to initial workspace, invite, and project setup.',
        status: TASK_STATUS.TODO,
        priority: TASK_PRIORITY.HIGH,
        assignee: sarah._id,
        reporter: sarah._id,
        labels: ['Onboarding', 'UX'],
        order: 0,
        startDate: new Date(),
        dueDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project5._id,
        title: 'Expose per-member completion velocity metrics',
        description: 'Aggregate assigned vs completed task totals cleanly in Team Workload Distribution.',
        status: TASK_STATUS.IN_PROGRESS,
        priority: TASK_PRIORITY.MEDIUM,
        assignee: marcus._id,
        reporter: sarah._id,
        labels: ['Analytics', 'API'],
        order: 0,
        startDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000),
      },
      {
        workspace: workspace._id,
        project: project5._id,
        title: 'Review executive summary CSV export formatting',
        description: 'Verify column alignment and date formatting for downloaded project task reports.',
        status: TASK_STATUS.TODO,
        priority: TASK_PRIORITY.LOW,
        assignee: david._id,
        reporter: sarah._id,
        labels: ['Export', 'Review'],
        order: 1,
        startDate: new Date(),
        dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      },
    ];

    const taskMap = {};
    for (const tDef of demoTasks) {
      const task = await Task.findOneAndUpdate(
        { project: tDef.project, title: tDef.title },
        { $set: tDef },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      taskMap[tDef.title] = task;
    }

    // 6. Link comments and dependencies safely
    console.log('[Seed] Linking task comments & dependencies...');
    const taskSocket = taskMap['Real-time Socket.IO workspace broadcast channel'];
    const taskCharts = taskMap['Aggregate dashboard productivity charts with Recharts'];
    const taskDnd = taskMap['Implement drag-and-drop column reordering with dnd-kit'];

    if (taskSocket) {
      const existingComments = await TaskComment.countDocuments({ task: taskSocket._id });
      if (existingComments === 0) {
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
        ]);
      }
    }

    if (taskCharts) {
      const existingComments = await TaskComment.countDocuments({ task: taskCharts._id });
      if (existingComments === 0) {
        await TaskComment.create({
          task: taskCharts._id,
          workspace: workspace._id,
          author: elena._id,
          content: 'Using our brand #6847E8 for the primary metric and #9275FF for hover accents. Looks gorgeous!',
        });
      }
    }

    if (taskDnd && taskSocket) {
      await TaskDependency.findOneAndUpdate(
        { task: taskDnd._id, dependsOnTask: taskSocket._id },
        {
          $set: {
            workspace: workspace._id,
            task: taskDnd._id,
            dependsOnTask: taskSocket._id,
            dependencyType: 'blocks',
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    console.log('\n========================================================');
    console.log('✅ CrewWeave Database Seeding Completed Successfully!');
    console.log('========================================================');
    console.log('Demo Reviewer Accounts (Password: Password123!):');
    console.log(' 👑 Alex Rivera    (Owner):       alex@crewweave.io');
    console.log(' 🛡️ Sarah Chen     (Manager):     sarah@crewweave.io');
    console.log(' 🛡️ Jordan Taylor  (Manager):     jordan@crewweave.io');
    console.log(' ⚡ Marcus Johnson (Team-leader): marcus@crewweave.io');
    console.log(' 🎨 Elena Rostova  (Member):      elena@crewweave.io');
    console.log(' 👁️ David Kim      (Viewer):      david@crewweave.io');
    console.log('========================================================\n');
  } catch (error) {
    console.error('[Seed Error]:', error.message || error);
    if (process.env.NODE_ENV !== 'test') {
      process.exit(1);
    }
    throw error;
  } finally {
    if (options.disconnect !== false && process.env.NODE_ENV !== 'test') {
      await disconnectDB();
    }
  }
};

// Execute if run directly
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase();
}
