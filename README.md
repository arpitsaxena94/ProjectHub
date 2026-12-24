# ProjectHub

ProjectHub runs as a hosted web app and as a local Windows development app. Both modes use the same dedicated ProjectHub Neon database and Neon Managed Auth, so changes made in either mode appear in the same workspace.

## Run locally on Windows

1. Install Node.js 20 LTS or newer.
2. Clone/download this repository.
3. Copy `.env.local.example` to `.env`.
4. Put the dedicated ProjectHub Neon connection string in `DATABASE_URL`, and set the Neon Auth URLs shown in the template.
5. Double-click `start-local.bat` (or run `npm install` and `npm run dev` in PowerShell).
6. Open http://localhost:5173.

The local launcher starts Vite and the Express API. Keep its terminal window open while using the app. The API listens on port 8080.

## Online mode

Open https://projecthub-g03j.onrender.com. The hosted service uses the production Render environment and the same ProjectHub Neon database. Do not copy production secrets into source code or commit a real `.env` file.

## Install as an app

ProjectHub includes a web app manifest, icon and service worker. In a supported browser, open the online site and use the browser's Install app option. The service worker caches the application shell and previously loaded same-origin static assets. After signing in and loading the workspace online once, ProjectHub stores a per-account workspace snapshot in browser IndexedDB.

## Offline workspace and sync

After signing in and loading the workspace online once, ProjectHub stores a per-account snapshot in browser IndexedDB. If the device goes offline, the cached workspace can be reopened and **Projects, Tasks and Milestones can be created, edited and deleted locally**. These changes are stored in a durable per-device queue and are replayed in order when internet returns and the same account is authenticated again. The server checks the signed-in user's permissions and uses mutation IDs to make retries idempotent; failed operations remain queued instead of being silently discarded.

Activity, Members, Notifications, Automations, integrations and GitHub/Render/Neon dashboards remain snapshot/read-only or online-only while disconnected. The cache and queue are device/browser-specific; this is not a standalone local database and does not make a fresh sign-in possible offline. Conflicts or permission changes can prevent an operation from syncing; review the pending-sync status and reconnect to retry. For local offline-shell testing, use a production build (`npm run build` then `npm start`); the Vite development server does not register the service worker.

## Main commands

```powershell
npm install
npm run dev
npm run build
npm start
npm run check
```

## Environment

Required server settings: `DATABASE_URL`, `NEON_AUTH_JWKS_URL`. The frontend auth client uses `VITE_NEON_AUTH_URL` at build/dev time. Integration secrets belong in Render environment variables or the app's encrypted integration settings, never in Git.
