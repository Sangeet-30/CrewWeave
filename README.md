<div align="center">

<img src="./client/public/assets/brand/crewweave-logo.svg" alt="CrewWeave Logo" width="540" />

# CrewWeave

### *Work Together. Move Forward.*

[![MERN Stack](https://img.shields.io/badge/Stack-MERN%20+%20Vite%206-6847E8?style=for-the-badge)](https://react.dev/)
[![Express 4](https://img.shields.io/badge/Backend-Express%204%20+%20Mongoose%208-4930B8?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS%20v4%20+%20PostCSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Socket.IO](https://img.shields.io/badge/Real--Time-Socket.IO%20v4-6847E8?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Vitest](https://img.shields.io/badge/Testing-Vitest%20+%20Supertest-16A36A?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-9275FF?style=for-the-badge)](package.json)
[![Built & Created by SANGEET](https://img.shields.io/badge/Built%20%26%20Created%20by-SANGEET-6847E8?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Sangeet-30)

**CrewWeave** is a full-stack collaborative team and project management SaaS platform built with the MERN stack and Vite. Designed for modern engineering and product teams, CrewWeave unifies multi-workspace governance, Kanban delivery boards, project-scoped Socket.IO collaboration, cycle-safe task dependencies, validated Cloudinary file attachments, and MongoDB aggregation analytics.

</div>

---

## Key Features

### Workspace Isolation & Governance
- **Multi-Workspace Multi-Tenancy:** Create, manage, and switch cleanly between isolated organizational workspaces (`X-Workspace-Id` / route scoping and atomic UI state resets).
- **Granular RBAC:** Server-enforced workspace membership supporting **Owner**, **Admin**, **Manager**, **Team-leader**, **Member**, and **Viewer** roles.
- **Consistent Project-Level Authorization (`projectAuth.js`):**
  - Workspace **Owner** and **Admin** have workspace-wide project visibility.
  - **Managers** have access to projects where they are the project owner, designated manager (`manager` / `managers`), explicit member, or task assignee/reporter.
  - **Team-leaders**, **Members**, and **Viewers** have access to projects where they are the project owner, explicit member, or task assignee/reporter (keeping **My Tasks** and task collaboration aligned across REST and Socket.IO).
- **Security Hardening:** HTTP-only `accessToken` and `refreshToken` cookies (rejecting Bearer fallback headers), double-submit CSRF tokens (`csrfToken` + `X-CSRF-Token`), strict `Origin`/`Referer` validation via Node.js `URL`, Zod request validation, and Express rate limiting.

### Kanban Boards & Task Workflows
- **Drag-and-Drop Execution:** Powered by `@dnd-kit` for smooth card transitions and ordering across `To Do`, `In Progress`, `In Review`, and `Completed`.
- **Interactive Task Inspector:** Slide-over drawer for editing task specifications, priority, labels, dates, assignees, attachments, comments (`@mentions`), and task dependencies.
- **Project Lifecycle Locking:** Completing a project locks task and project edits while preserving progress stats until explicitly reopened.
- **CSV Export & Notifications:** Export projects/tasks cleanly to CSV and notify members on assignments, mentions, status changes, task/project deletions, and workspace invitations.

### Real-Time Collaboration (Socket.IO)
- **Cookie-Only Auth & Explicit Handshake Origin Validation:** Socket connections authenticate exclusively via HTTP-only `accessToken` cookies (rejecting payload/header token fallbacks) and enforce exact `Origin`/`Referer` allowlisting in `allowRequest` across both polling and WebSocket transports.
- **Three-Tier Isolated Room Architecture:**
  - `user:<userId>` — Personal user notifications (`notification:new`), minimal `project:created`, and lightweight `projects:list_updated` invalidations strictly scoped to authorized viewers.
  - `workspace:<workspaceId>` — Verified workspace members only, strictly restricted to workspace-wide non-project activity (`activity:created` without a project).
  - `project:<projectId>` — Requires an active matching workspace and `checkProjectAccess()` authorization; receives project-scoped `task:*`, `comment:*`, `dependency:*`, `project:*`, `tasks:bulk_completed`, and project `activity:created` events.
- **Atomic Workspace Switching & Live Eviction:** Per-socket monotonic request sequencing (`workspaceOpSeq`) prevents stale async workspace joins from overwriting newer switches, enforces workspace-first joins on reconnect, and evicts sockets immediately upon membership removal, role downgrade, or task reassignment.

### Cycle-Safe Task Dependencies
- **Task Graph Links:** Link blocking/related workspace tasks cleanly (`blocks`, etc.).
- **Circular Dependency Prevention:** Recursive graph cycle detection rejects circular dependency loops before persistence.

### Cloudinary File Uploads & Pending-Deletion Cleanup
- **Validated Multipart Uploads:** Server-side MIME, extension, and binary file-signature checks (explicitly rejecting SVG uploads) before streaming to controlled Cloudinary folders (`crewweave/avatars`, `crewweave/covers`, `crewweave/attachments`).
- **Transactional Integrity & Compensation:** If MongoDB metadata persistence fails after upload, Cloudinary assets are rolled back; project, workspace, task, and avatar/cover cleanups execute post-commit and preserve reference counts for shared assets.
- **Scheduled Cleanup Retry Job:** `cloudinaryCleanupJob.js` runs as a singleton background scheduler with overlap locking, secret-sanitized error recording (`deleteError`), and bounded exponential backoff for `pending_deletion` `Upload` records, running alongside `deadlineReminderJob.js`.

### Analytics & Workload Tracking
- **MongoDB Aggregation Pipelines:** Real-time dashboard and workspace analytics scoped exclusively to projects each user is authorized to view, visualized with Recharts charts (status/priority breakdowns, weekly completion trend, project progress, and team workload).
- **Light & Dark Design System:** Brand-purple (`#6847E8`) and violet (`#4930B8`) palette built with Tailwind CSS v4, CSS custom properties, and CSS Modules.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18 (`^18.3.1`), Vite 6 (`^6.2.0`), React Router 7 (`^7.3.0`), Redux Toolkit (`^2.6.1`), RTK Query, Tailwind CSS v4 (`^4.3.5`), PostCSS, CSS Modules, `@dnd-kit`, Recharts, Lucide React, `date-fns`, `socket.io-client` |
| **Backend** | Node.js, Express 4 (`^4.21.2`), Socket.IO 4 (`^4.8.1`), JWT (`jsonwebtoken`), HTTP-only cookies + CSRF middleware, `bcryptjs`, Zod, Helmet, Morgan, `express-rate-limit`, Multer, Cloudinary, Nodemailer |
| **Database** | MongoDB + Mongoose 8 (`^8.9.5`) targeting database `CrewWeave` (uses in-memory `MongoMemoryReplSet` automatically during `NODE_ENV=test`) |
| **Dev Runner** | Root `index.js` powered by `concurrently` and `dotenv` |
| **Testing** | Vitest 3, Supertest, React Testing Library, `jsdom`, `mongodb-memory-server`, `socket.io-client` |
| **Deployment** | Vercel (Frontend SPA via `client/vercel.json`), Render (Backend API via `render.yaml`), MongoDB Atlas, Cloudinary |

---

## Project Structure

```text
CrewWeave/
│
├── client/
│   ├── public/
│   │   └── assets/brand/       # SVG logos, symbols, favicon, og-image
│   ├── src/
│   │   ├── app/                # Redux store, providers, and React Router config
│   │   ├── components/         # Brand, navigation, modals, tasks, UI primitives
│   │   ├── constants/          # Frontend UI constants
│   │   ├── features/           # Redux slices (auth, theme, ui)
│   │   ├── hooks/              # Role & workspace hooks (useWorkspaceRole)
│   │   ├── layouts/            # AppLayout (authenticated) & PublicLayout
│   │   ├── pages/              # Authenticated /app/* pages & public routes
│   │   ├── services/           # RTK Query api.js & hardened socket.js client
│   │   ├── styles/             # themes.css & globals.css (Tailwind CSS v4)
│   │   ├── test/               # Vitest + React Testing Library test suites
│   │   ├── utils/              # Formatting, export, and image utilities
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json             # Vercel SPA & static asset rewrites
│   ├── vite.config.js          # Proxy (/api, /socket.io) & envDir ('../server')
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/             # env.js, database.js, cloudinary.js, cors.js
│   │   ├── constants/          # Backend domain constants
│   │   ├── controllers/        # Express API controllers
│   │   ├── jobs/               # deadlineReminderJob.js & cloudinaryCleanupJob.js
│   │   ├── middleware/         # auth.js, csrf.js, rbac.js, validate.js, errorHandler.js
│   │   ├── models/             # 12 Mongoose schemas (User, Workspace, WorkspaceMember, Project, Task, TaskComment, TaskDependency, Notification, ActivityLog, Invitation, RefreshToken, Upload)
│   │   ├── routes/             # Versioned /api/v1 Express routers
│   │   ├── services/           # activityService.js, notificationService.js, emailService.js, cloudinaryCleanupService.js
│   │   ├── sockets/            # socketHandler.js (cookie auth, origin validation, rooms)
│   │   ├── tests/              # api.test.js, socketSecurity.test.js, cloudinaryCleanupJob.test.js
│   │   ├── utils/              # jwt.js, projectAuth.js, regex.js
│   │   ├── validators/         # Zod request validation schemas
│   │   ├── app.js              # Express app, Helmet, CORS, CSRF, rate limiter, routes
│   │   └── server.js           # HTTP server, Socket.IO & scheduled jobs startup
│   ├── vitest.config.js
│   └── package.json
│
├── scripts/
│   └── seed.js                 # Idempotent demo dataset seeder
│
├── .gitignore                  # Ignores .env*, node_modules, dist, build, logs, coverage
├── index.js                    # Single-command development launcher
├── package.json                # Root workspace scripts
├── README.md
└── render.yaml                 # Render backend deployment spec
```

---

## Quick Start Guide

### 1. Prerequisites
- **Node.js:** v18+ (tested on Node v22/v24)
- **npm:** v9+
- **MongoDB:** Local MongoDB (`mongodb://127.0.0.1:27017/CrewWeave`) or MongoDB Atlas (`CrewWeave` database)

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Launch Locally
```bash
npm run dev
# or
node index.js
```
- **Backend API:** `http://localhost:5000/api/v1`
- **Frontend Client:** `http://localhost:5173`

---

## Environment Configuration

CrewWeave reads local environment variables from an untracked `server/.env` file (`server/src/config/env.js`). Vite also loads `VITE_*` variables from `server/` (`envDir: '../server'` in `client/vite.config.js`).

> **Security Note:** Never commit `server/.env` or any `.env.*` file containing credentials to Git. `.gitignore` explicitly excludes `.env` and `.env.*` (while allowing `.env.example`).

Create `server/.env` locally with placeholder/your own values:

```env
NODE_ENV=development
PORT=5000
CLIENT_PORT=5173

# Origins (strict scheme + host + port matching; localhost disabled in production unless listed)
CLIENT_URL=http://localhost:5173
ALLOWED_ORIGINS=
SERVER_URL=http://localhost:5000

# MongoDB (Official Database Name: CrewWeave)
MONGODB_URI=mongodb://127.0.0.1:27017/CrewWeave
MONGODB_DB_NAME=CrewWeave

# Frontend Vite-exposed variables
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000

# JWT Authentication Secrets (set strong random secrets locally and in deployment)
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
ACCESS_TOKEN_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN=7d

# Cloudinary (Required for live image/document uploads and retry cleanup)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Email / SMTP (Optional; EMAIL_HOST/EMAIL_PORT/EMAIL_USER/EMAIL_PASSWORD aliases also supported)
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=
```

#### MongoDB Atlas Note
When using MongoDB Atlas, ensure the configured database user has `readWrite` permissions on the `CrewWeave` database (or **Read and write to any database**) and that your deployment IPs are permitted in Atlas Network Access.

---

## Demo Data & Demo Roles

`scripts/seed.js` provides a repeatable, non-destructive seed script that upserts demo workspaces, projects, tasks, comments, dependencies, notifications, and activity logs without touching user-created workspaces.

```bash
npm run seed
```

> **Production Caution:** Demo seeding is intended strictly for local development or isolated portfolio/staging environments — **do not run it against a real customer production database**. Destructive `--reset` mode is automatically blocked when `NODE_ENV=production` and requires `--confirm` or `CONFIRM_RESET=true`. Seeded demo accounts are protected against profile/password edits (`isDemoUser`), and credentials are omitted from documentation.

#### Seeded Demo Reviewer Roles
| Name | Flagship Role | Focus |
|---|---|---|
| **Alex Rivera** | Owner | Workspace governance & architecture |
| **Sarah Chen** | Manager | Product roadmap & delivery |
| **Jordan Taylor** | Manager | Engineering management & QA |
| **Marcus Johnson** | Team-leader | Real-time systems & dependencies |
| **Elena Rostova** | Member | UI/UX & workflow execution |
| **David Kim** | Viewer | Read-only board & analytics review |

*(1-click instant demo reviewer login is available directly on `/login` in local/demo environments.)*

---

## Workspace Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts backend and frontend concurrently via `index.js` |
| `npm run install:all` | Installs dependencies for root, `client/`, and `server/` |
| `npm run dev:server` | Starts Express backend with `nodemon` |
| `npm run dev:client` | Starts Vite development server |
| `npm run build` | Builds frontend production bundle into `client/dist/` |
| `npm start` | Starts Express backend in production mode (`node src/server.js`) |
| `npm run seed` | Runs idempotent demo seed (`scripts/seed.js`) |
| `npm test` | Runs frontend tests then backend tests |
| `npm run test:server` | Runs backend Vitest suite |
| `npm run test:client` | Runs frontend Vitest suite |

---

## Testing Suite

Both backend and frontend suites run via Vitest (`npm test`, or independently per package):

```bash
# Backend integration & security tests (in-memory MongoDB replica set)
cd server && npm test

# Frontend component, redirect, invitation & socket client tests
cd client && npm run test
```

### Coverage Highlights
- **Backend (`server/src/tests/`):**
  - `api.test.js`: HTTP-only cookie auth, Bearer rejection, RBAC hierarchy, double-submit CSRF & Origin/Referer enforcement, cycle-safe dependencies, project authorization across REST endpoints, transactional project/workspace deletion rollback, Cloudinary upload/rollback/asset replacement, notification preferences, and demo protections.
  - `socketSecurity.test.js`: Workspace-first room enforcement, project-room authorization, atomic workspace-switch race sequencing, cross-room event isolation, lightweight `projects:list_updated` sync (including task reassignment), and strict `Origin`/`Referer` validation over polling and WebSocket transports.
  - `cloudinaryCleanupJob.test.js`: Pending-deletion retry success, `"not found"` asset resolution, preserved metadata with masked errors across repeated failures, bounded exponential backoff, and singleton/non-overlapping scheduler guards.
- **Frontend (`client/src/test/`):**
  - `App.test.jsx`, `AuthRedirect.test.jsx`, `ConsoleAudit.test.jsx`, `CreateProjectModal.test.jsx`, `Invitations.test.jsx`, and `SocketClient.test.jsx`.

---

## API Reference Overview (`/api/v1`)

| Module | Endpoint | Description |
|---|---|---|
| **Health** | `GET /api/health` | Service health check (mounted under `/api`) |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | Cookie-based authentication, token rotation, and logout |
| **Account** | `GET /auth/me`, `PATCH /auth/profile`, `PATCH /auth/password`, `PATCH /auth/onboarding`, `DELETE /auth/account` | Session bootstrap, profile/preferences, onboarding, and account deletion |
| **Password Reset** | `POST /auth/forgot-password`, `POST /auth/reset-password/:token` | Hashed reset token issuance and password reset |
| **Workspaces** | `GET /workspaces`, `POST /workspaces`, `GET /workspaces/:workspaceId`, `PATCH /workspaces/:workspaceId`, `DELETE /workspaces/:workspaceId` | Workspace listing, creation, details, settings, and cascade delete |
| **Members & Invites** | `GET /workspaces/:workspaceId/members`, `PATCH/DELETE /workspaces/:workspaceId/members/:memberId`, `GET/POST /workspaces/:workspaceId/invitations`, `/invitations/*` | Workspace member roster, downward role updates/removal, and invitations |
| **Projects** | `GET/POST /workspaces/:workspaceId/projects`, `GET/PATCH/DELETE /projects/:projectId` | Authorized project list, creation, detail stats, updates, and deletion |
| **Tasks** | `GET/POST /projects/:projectId/tasks`, `GET /tasks/my`, `GET/PATCH/DELETE /tasks/:taskId`, `PATCH /tasks/:taskId/move` | Project Kanban tasks, cross-project **My Tasks**, updates, and drag/drop moves |
| **Comments & Deps** | `GET/POST /tasks/:taskId/comments`, `PATCH/DELETE /comments/:commentId`, `GET/POST /tasks/:taskId/dependencies`, `DELETE /dependencies/:dependencyId` | Task comments and cycle-checked dependencies |
| **Analytics & Activity** | `GET /analytics/dashboard`, `GET /analytics/workspace/:workspaceId`, `GET /analytics/projects/:projectId`, `GET /workspaces/:workspaceId/activity`, `GET /projects/:projectId/activity` | Authorized workspace/project analytics and activity logs |
| **Uploads** | `POST /uploads`, `GET /uploads/:id`, `DELETE /uploads/:id` | Validated Cloudinary uploads and cleanup |
| **Notifications** | `GET /notifications`, `PATCH /notifications/:notificationId/read`, `PATCH /notifications/read-all`, `DELETE /notifications/:notificationId`, `DELETE /notifications` | User notification inbox, read states, and cleanup |

---

## Deployment Guide

### Frontend on Vercel
1. Connect the repository to [Vercel](https://vercel.com/) with **Root Directory** set to `client`.
2. Use Build Command `npm run build` and Output Directory `dist` (`client/vercel.json` handles SPA routing rewrites).
3. Configure Environment Variables:
   - `VITE_API_URL` — Public backend API base URL (ending in `/api/v1`)
   - `VITE_SOCKET_URL` — Public backend origin for Socket.IO connections

### Backend on Render / Node Hosting
1. Deploy using the included `render.yaml` (`rootDir: server`, `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /api/health`).
2. Configure production Environment Variables:
   - `NODE_ENV=production`
   - `MONGODB_URI` & `MONGODB_DB_NAME=CrewWeave`
   - `CLIENT_URL` & optional comma-separated `ALLOWED_ORIGINS` (exact `https://` frontend origins; localhost origins are excluded automatically in production unless explicitly listed)
   - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (unique strong random production secrets)
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - Optional SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`)
3. **Scaling & Proxy Limitation:** Reverse proxies/load balancers must forward `Origin`, `Cookie`, `Upgrade`, and `Connection` headers. The current Socket.IO room store and background schedulers (`cloudinaryCleanupJob.js` and `deadlineReminderJob.js`) run **in-process for single-instance deployment**; scaling horizontally across multiple Node instances requires adding a shared Socket.IO adapter (such as `@socket.io/redis-adapter`), sticky sessions, and distributed job locking.

---

## Author

Built and created by **SANGEET**

- GitHub: [github.com/Sangeet-30](https://github.com/Sangeet-30)
- LinkedIn: [linkedin.com/in/sangeet-a62094255](https://www.linkedin.com/in/sangeet-a62094255/)

---

## License

Licensed under the MIT License (see [package.json](package.json)).

<div align="center">
<sub>Built and created with 💜 by <a href="https://github.com/Sangeet-30">SANGEET</a>. Work Together. Move Forward.</sub>
</div>
