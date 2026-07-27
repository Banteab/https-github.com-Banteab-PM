# AI Project Management MVP Foundation

This is the core foundation for a multi-tenant AI-driven project management system, prepared extending robust AI capabilities, GitHub syncing, and agentic integrations in the future.

## 🧱 Folder Structure

\`\`\`
/src/backend/
  ââ app.ts                     # Not used directly (we use server.ts at root for Vite compat)
  ââ db.ts                      # Core Database Layer (SQLite for MVP, strictly defined schema)
  ââ controllers/               # Controller Layer (HTTP Request/Response handling purely)
  â  ââ org.controller.ts
  â  ââ project.controller.ts
  â  ââ user.controller.ts
  ââ middlewares/               # Express Middlewares
  â  ââ auth.middleware.ts       # JWT Validation and request context enrichment
  ââ routes/                    # API Route Definitions
  â  ââ index.ts
  â  ââ org.routes.ts
  â  ââ project.routes.ts
  â  ââ user.routes.ts
  ââ services/                  # Business Logic and DB Interactions
     ââ org.service.ts
     ââ project.service.ts
     ââ user.service.ts
\`\`\`

## 🛡ï¸ Multi-Tenant Strategy

The system strictly enforces multi-tenancy from day one through a **Row-Level Tenancy Pattern**.

1. **orgId is Mandatory:** Every single resource (Users, Projects, future Tasks) explicitly holds an `orgId`.
2. **Context Enrichment:** When a user logs in, the `orgId` is baked into their signed JWT token.
3. **Implicit Filtering:** The `authenticateToken` middleware injects the user's `orgId` into the `req.user` object.
4. **Data Isolation:** Controllers (like `ProjectController`) never trust client-provided org IDs for data isolation. They pull the `orgId` strictly from the decoded JWT context to perform DB queries (`req.user.orgId`). This absolutely prevents cross-tenant data leakage.

## 💾 Database Schema Design

The `initDb` function initializes the following core SQLite tables (which easily map to Postgres/MySQL in the future).

**1. Organizations (Tenants):**
- \`id\` (UUID)
- \`name\` (String)
- \`plan\` (Enum-like: Free/Pro)
- \`createdAt\` / \`updatedAt\`

**2. Users:**
- `id` (UUID)
- `orgId` (FK to Organizations)
- `name`, `email` (Unique), `password` (Bcrypt Hashed)
- `role` (Member/Admin)
- `createdAt` / `updatedAt`

**3. Projects:**
- `id` (UUID)
- `orgId` (FK to Organizations)
- `name`, `description`, `status`
- `repoUrl` (Prepared for GitHub integration)
- \`createdAt\` / \`updatedAt\`

## 🔌 API Endpoints
All endpoints are prefixed with \`/api\`

- \`POST /api/organizations\` - Create a new organization (Tenant)
- \`POST /api/users\` - Create a user under an organization
- \`POST /api/users/login\` - Authenticate and receive a JWT

**Authenticated Endpoints (Requires \`Authorization: Bearer <token>\`):**
- `POST /api/projects` - Create a project scoped to the user's organization
- `GET /api/projects?orgId=...` - Fetch projects (enforces the query param matches the JWT token organization context)

## 🚀 Future AI Extendability

This clean architecture ensures that:
- You will not have to decouple global data later when separating companies spaces.
- Services can easily integrate LangChain, Google GenAI SDK, or custom Agent loops without touching the HTTP (Controller) layer.
- Background orchestration queues (like BullMQ) can hit the Services directly with internal system tokens.
