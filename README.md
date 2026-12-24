# ProjectHub

A single-service React + Express project management app for the existing Neon `projecthub` database and Neon Managed Auth.

## Included
- Neon Auth email/password sign up, sign in, session restore and sign out
- Overview dashboard with portfolio metrics
- Projects: create, search, filter, update progress/status, delete
- Tasks: create and update status
- Milestones: create and list
- Activity feed and project timeline view
- Reports with project progress summary
- Express API verifies Neon Auth JWT signatures using the branch JWKS endpoint
- API ownership scoping using the authenticated user's `sub`

## Local setup (PowerShell)
```powershell
Copy-Item .env.example .env
# Edit .env and set DATABASE_URL to the ProjectHub Neon connection string
npm install
npm run dev
```
Open http://localhost:5173

## Render
Create a new Web Service from this repository:
- Runtime: Node
- Build: `npm install && npm run build`
- Start: `npm start`
- Plan: Free
- Region: Singapore
- Environment: `DATABASE_URL` (secret connection string), `NEON_AUTH_JWKS_URL`, `VITE_NEON_AUTH_URL`

Vite embeds `VITE_*` variables at build time, so set `VITE_NEON_AUTH_URL` before build. `render.yaml` is included as a starting Blueprint.

## Database
This app expects the previously created ProjectHub tables:
`projects`, `project_tasks`, `project_milestones`, `project_activity`, `project_tags`, `project_tag_links`.

It does not run migrations automatically and does not modify other projects. `DATABASE_URL` must point only to the dedicated ProjectHub database.

## Important verification note
Database CRUD was previously tested independently. This source has not yet been deployed or browser end-to-end tested. Do not treat a successful build as proof that live login or production CRUD works.
