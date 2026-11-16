<div align="center">

<img src="./client/public/assets/brand/crewweave-logo.svg" alt="CrewWeave Logo" width="540" />

# CrewWeave

### *Work Together. Move Forward.*

[![CI Backend & Frontend Tests](https://img.shields.io/badge/Tests-18%2F18%20Passing-16A36A?style=for-the-badge&logo=vitest&logoColor=white)](https://github.com/crewweave)
[![MERN Stack](https://img.shields.io/badge/Stack-MERN%20+%20Vite-6847E8?style=for-the-badge)](https://github.com/crewweave)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS%20+%20PostCSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![Socket.IO](https://img.shields.io/badge/Real--Time-Socket.IO-4930B8?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-9275FF?style=for-the-badge)](LICENSE)

**CrewWeave** is a production-quality, portfolio-grade collaborative team and project management SaaS platform built with the modern MERN stack. Designed for engineering and product teams, CrewWeave unifies workspace governance, fluid Kanban delivery, real-time presence synchronization, cycle-safe task dependencies, and aggregated velocity analytics.

</div>

---

## 🌟 Key Features

### 🏢 Workspace Isolation & Multi-Tenancy
- **Organizational Workspaces:** Create and seamlessly switch between multiple collaborative workspaces.
- **Strict Data Boundaries:** Server-side enforcement guarantees no cross-workspace leakage across tasks, projects, comments, or analytics.
- **Granular RBAC:** Role-based permissions supporting **Owner**, **Admin**, **Manager**, **Member**, and **Viewer** tiers.

### 📋 Fluid Kanban Boards
- **Drag-and-Drop Execution:** Powered by `@dnd-kit` for responsive, accessible card reordering and cross-column transitions.
- **Status Lifecycle:** `To Do`, `In Progress`, `In Review`, and `Completed`.
- **Database Persistence:** Real-time persistence to MongoDB with automatic recalculation of completed milestones.
- **Interactive Drawer:** Full slide-over task inspector with title editing, assignee assignment, priority chips, tags, and date pickers.

### ⚡ Real-Time Collaboration (Socket.IO)
- **Live Room Broadcasting:** Authenticated WebSockets join workspace-scoped rooms.
- **Instant Synchronization:** Live task creations, card movements, comment additions, and team updates update all active clients without page reloads.
- **In-App Toast Alerts:** Receive real-time push alerts on assignments and direct @mentions.

### 🔗 Cycle-Safe Task Dependencies
- **Graph Dependency Mapping:** Define `blocks`, `blocked_by`, and related task links.
- **Circular Cycle Prevention:** Automated recursive graph validation rejects infinite dependency deadlocks with clear error reporting.

### 📊 Deep Velocity & Workload Analytics
- **Aggregated Database Metrics:** Powered by real MongoDB aggregation pipelines (`$match`, `$group`, `$lookup`, `$project`).
- **Recharts Data Visualizations:**
  - Weekly task completion velocity line charts.
  - Task distribution donut charts by status and priority.
  - Team workload comparative bar charts.
  - Monthly productivity area charts.
  - Project milestone delivery meters.

### 🎨 Brand Identity & Responsive Design System
- **Official Palette:** Vivid brand purple (`#6847E8`), deep violet (`#4930B8`), lavender (`#EDE8FF`), and pale lavender (`#F7F5FF`).
- **Dark & Light Modes:** Zero-flash CSS custom property token system persisted in `localStorage`.
- **Tailwind CSS Integration:** Fully configured alongside CSS modules for utility styling.
- **Mobile Theme Toggle:** Distinctive mobile header toggle powered by the standalone CrewWeave brand symbol.
- **Fully Responsive:** Custom layouts tailored for mobile bottom drawers, tablet horizontally-scrollable boards, and desktop command bars.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite, Redux Toolkit, RTK Query, Tailwind CSS, PostCSS, CSS Modules, dnd-kit, Recharts, Lucide React, date-fns |
| **Backend** | Node.js, Express.js (Modular MVC in `src/`), Socket.IO, JWT (HTTP-only cookies), bcryptjs, Zod, Helmet, Morgan |
| **Database** | MongoDB, Mongoose 8 (Real MongoDB instance with automated in-memory MongoDB fallback during tests) |
| **Process Management**| Single-command launcher (`node index.js`) powered by `concurrently` |
| **Testing** | Vitest, React Testing Library, Supertest, mongodb-memory-server |
| **Deployment** | Vercel (Frontend SPA), Render (Backend API), MongoDB Atlas, Cloudinary |

---

## 🏛️ System Architecture

```text
CrewWeave/
│
├── client/
│   ├── public/
│   │   └── assets/brand/       # Vector SVGs, symbols, favicon, OG images
│   ├── src/
│   │   ├── app/                # Redux store, router, providers
│   │   ├── components/         # Brand, navigation, tasks, modals, common UI
│   │   ├── features/           # Redux slices (auth, theme, ui)
│   │   ├── layouts/            # AppLayout (authenticated) & PublicLayout
│   │   ├── pages/              # App routes & public routes
│   │   ├── services/           # RTK Query API & Socket.IO client
│   │   ├── styles/             # tokens.css, themes.css, globals.css (Tailwind)
│   │   ├── App.jsx             # Top-level application component
│   │   └── main.jsx            # React root mount
│   ├── tailwind.config.js      # Brand colors & design tokens
│   ├── postcss.config.js       # Tailwind PostCSS configuration
│   ├── vite.config.js
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/             # database.js, cloudinary.js, cors.js
│   │   ├── constants/          # Statuses, priorities, and roles
│   │   ├── controllers/        # Express request controllers
│   │   ├── jobs/               # Background deadline reminder scheduler
│   │   ├── middleware/         # Auth, RBAC, validators, error handler
│   │   ├── models/             # 11 Mongoose Schemas
│   │   ├── routes/             # Versioned /api/v1 REST endpoints
│   │   ├── services/           # Socket.IO & notification dispatchers
│   │   ├── sockets/            # Real-time WebSocket connection handling
│   │   ├── tests/              # 12 Integration tests (Supertest + Vitest)
│   │   ├── utils/              # Token generators & helpers
│   │   ├── validators/         # Zod request payload schemas
│   │   ├── app.js              # Express app definition & middleware
│   │   └── server.js           # HTTP + Socket.IO server startup
│   ├── .env                    # Master environment configuration
│   ├── vitest.config.js
│   └── package.json
│
├── scripts/
│   └── seed.js                 # Repeatable demo database seeder
│
├── .gitignore
├── index.js                    # Single-command launcher
├── package.json                # Root package & workspace scripts
├── README.md
├── render.yaml
└── vercel.json
```

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js:** v18+ (tested on Node v24)
- **NPM:** v9+
- **MongoDB:** Local MongoDB instance (`mongodb://127.0.0.1:27017/CrewWeave`) or MongoDB Atlas cluster (`.../CrewWeave`).

### 2. One-Command Dependency Installation
Install dependencies for root, backend, and frontend with a single command:
```bash
npm run install:all
```

### 3. Environment Configuration
CrewWeave uses a single, centralized environment file located at `server/.env` (`CrewWeave/server/.env`). Both backend Express and Vite frontend (via `envDir: '../server'`) load this configuration directly.

Configure `server/.env`:
```env
NODE_ENV=development
PORT=5000
CLIENT_PORT=5173
CLIENT_URL=http://localhost:5173
SERVER_URL=http://localhost:5000

# MongoDB Database Name: CrewWeave
MONGODB_URI=mongodb://127.0.0.1:27017/CrewWeave
MONGODB_DB_NAME=CrewWeave

# Frontend exposed variables
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000

# Authentication secrets
JWT_ACCESS_SECRET=your_jwt_access_secret
JWT_REFRESH_SECRET=your_jwt_refresh_secret
ACCESS_TOKEN_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN=7d
```

#### MongoDB Atlas Configuration Note:
When connecting to MongoDB Atlas, ensure your database user has read and write privileges:
- In MongoDB Atlas, navigate to **Database Access** > **Edit User**.
- Ensure the user has the **Read and write to any database** (or `readWrite@CrewWeave`) role assigned.
- In **Network Access**, ensure your current IP address (or `0.0.0.0/0`) is whitelisted.

### 4. Seed Realistic Demo Data
The seed script populates 5 team members, workspaces, projects, Kanban tasks, comments, dependencies, notifications, and activity logs:
```bash
npm run seed
```

#### Demo Team Accounts (Password: `Password123!`):
| Name | Email | Workspace Role | Specialization |
|---|---|---|---|
| **Alex Rivera** | `alex@crewweave.io` | Owner | Product Architect & Engineering Lead |
| **Sarah Chen** | `sarah@crewweave.io` | Admin | Senior Technical Product Manager |
| **Marcus Johnson** | `marcus@crewweave.io` | Manager | Senior Full-Stack Engineer |
| **Elena Rostova** | `elena@crewweave.io` | Member | Lead UI/UX Designer |
| **David Kim** | `david@crewweave.io` | Member | Cloud Architect & DevOps Lead |

*(Tip: On the `/login` screen, 1-click quick-fill buttons are provided for instant testing!)*

### 5. Launch Application With One Command
Run both frontend and backend concurrently with formatted, color-coded logging and graceful shutdown handling:
```bash
npm run dev
# or
node index.js
```
- **Backend API:** `http://localhost:5000/api/v1`
- **Frontend Client:** `http://localhost:5173`

---

## 📜 Unified Workspace Scripts

| Command | Action |
|---|---|
| `npm run dev` | Starts server & client concurrently via `index.js` |
| `npm run install:all` | Installs root, client, and server dependencies |
| `npm run dev:server` | Starts Express backend in watch mode via nodemon |
| `npm run dev:client` | Starts Vite React frontend development server |
| `npm run build` | Compiles frontend for production into `client/dist/` |
| `npm start` | Starts Express backend server in production mode |
| `npm run seed` | Runs repeatable database seeder (`scripts/seed.js`) |
| `npm test` | Runs both backend and frontend test suites |
| `npm run test:server` | Runs backend Vitest integration tests (12 tests) |
| `npm run test:client` | Runs frontend Vitest component tests (6 tests) |

---

## 🧪 Testing Suite

Both frontend and backend include comprehensive test suites executed and verified:

```bash
# Run all tests
npm test
```

### Test Coverage Highlights:
- **Backend (12 Tests in `server/src/tests/`):** Health check, user registration & auto-workspace generation, JWT login & HTTP-only cookies, `/auth/me` profile verification, workspace creation & details, project creation, task movement, valid dependency creation, **circular dependency cycle detection**, and real database analytics aggregation.
- **Frontend (6 Tests in `client/src/test/`):** Button variant rendering & click events, Badge status styling, Input validation & error states, Login page form interactions & demo account autofill, Register page password length & confirmation checks, and 404 Not Found routing.

---

## 🌐 API Reference Overview (`/api/v1`)

| Module | Method | Endpoint | Description |
|---|---|---|---|
| **Auth** | `POST` | `/auth/register` | Register new user + auto-create default workspace |
| **Auth** | `POST` | `/auth/login` | Authenticate & issue HTTP-only cookies |
| **Auth** | `POST` | `/auth/refresh` | Rotate access & refresh tokens |
| **Auth** | `GET` | `/auth/me` | Fetch authenticated user profile & memberships |
| **Workspaces**| `GET` | `/workspaces` | List accessible workspaces with project/member counts |
| **Workspaces**| `POST` | `/workspaces` | Create organizational workspace (sets user as Owner) |
| **Workspaces**| `GET` | `/workspaces/:id` | Workspace overview and aggregated statistics |
| **Members** | `GET` | `/workspaces/:id/members` | Get member list with assigned task counts |
| **Members** | `POST` | `/workspaces/:id/invitations`| Invite member by email with specified role |
| **Projects** | `GET` | `/workspaces/:id/projects` | List projects with calculated progress % |
| **Projects** | `POST` | `/workspaces/:id/projects` | Create new project with priority & target dates |
| **Tasks** | `GET` | `/projects/:id/tasks` | Get project tasks with comment counts & dependencies |
| **Tasks** | `POST` | `/projects/:id/tasks` | Create task and notify assignee |
| **Tasks** | `PATCH`| `/tasks/:id/move` | Drag-and-drop order and status column update |
| **Dependencies**| `POST`| `/tasks/:id/dependencies` | Create dependency (with circular cycle check) |
| **Analytics** | `GET` | `/analytics/dashboard` | Aggregated metrics, velocity curves, and distributions |
| **Notifications**| `GET` | `/notifications` | User alerts with unread filters and real-time updates |

---

## ☁️ Deployment Instructions

### Frontend on Vercel
1. Link your GitHub repository to [Vercel](https://vercel.com).
2. Set **Root Directory** to `client`.
3. Set **Build Command** to `npm run build` and **Output Directory** to `dist`.
4. Configure Environment Variables:
   - `VITE_API_URL`: Your production backend API URL (e.g., `https://crewweave-api.onrender.com/api/v1`).
   - `VITE_SOCKET_URL`: Your production backend WebSocket URL (e.g., `https://crewweave-api.onrender.com`).
5. Deploy! Single-page rewrites are pre-configured in `client/vercel.json`.

### Backend on Render
1. Create a new **Web Service** on [Render](https://render.com) connecting your repository.
2. The included `render.yaml` automatically sets up the Node service.
3. Configure Environment Variables:
   - `MONGODB_URI`: Your MongoDB Atlas connection string.
   - `CLIENT_URL`: Your Vercel frontend URL (e.g., `https://crewweave.vercel.app`).
   - `JWT_ACCESS_SECRET`: Secure random string.
   - `JWT_REFRESH_SECRET`: Secure random string.
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (optional).

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

<div align="center">
<sub>Built with 💜 by the CrewWeave Team. Work Together. Move Forward.</sub>
</div>
