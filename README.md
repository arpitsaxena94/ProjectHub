# ProjectHub

ProjectHub has two independent modes:

- **Local mode:** React/Vite + local Express API + embedded PostgreSQL (PGlite) stored on this PC. Local accounts and workspace data stay in the local database. No Neon or Render connection is used.
- **Online mode:** hosted on Render with Neon PostgreSQL and Neon Managed Auth.

## Run locally on Windows

1. Install Node.js 20 LTS or newer.
2. Clone/download this repository.
3. Double-click `start-local.bat`. It creates `.env` from `.env.local.example` and installs dependencies on first run.
4. Open http://localhost:5173.
5. Create a local account on the first screen. This account is stored only on this PC.

The local database is created automatically in `data/projecthub-db`; no MySQL/PostgreSQL server installation or Neon credentials are required. Do not delete this folder unless you intend to remove the local account and its workspace. Keep the terminal window open while using the app; close it to stop the local server.

Local mode uses its own database and authentication. It does not automatically copy cloud projects into the local database, and local changes do not automatically sync to Neon. Use the hosted URL separately for the online workspace.

## Online mode

Open https://projecthub-g03j.onrender.com. Render uses the production environment and Neon database. Do not copy production secrets into source code or commit a real `.env` file.

## Install as an app

ProjectHub includes a web app manifest, icon and service worker. In a supported browser, open the online site and use the browser's Install app option. The service worker caches the application shell and previously loaded same-origin static assets. After signing in and loading the workspace online once, ProjectHub stores a per-account workspace snapshot in browser IndexedDB.

## Browser offline cache and cloud sync (online account mode)

After signing in and loading the workspace online once, ProjectHub stores a per-account snapshot in browser IndexedDB. If the device goes offline, the cached workspace can be reopened and **Projects, Tasks and Milestones can be created, edited and deleted locally**. These changes are stored in a durable per-device queue and are replayed in order when internet returns and the same account is authenticated again. The server checks the signed-in user's permissions and uses mutation IDs to make retries idempotent; failed operations remain queued instead of being silently discarded.

Activity, Members, Notifications, Automations, integrations and GitHub/Render/Neon dashboards remain snapshot/read-only or online-only while disconnected. The cache and queue are device/browser-specific; this is not a standalone local database and does not make a fresh sign-in possible offline. Conflicts or permission changes can prevent an operation from syncing; review the pending-sync status and reconnect to retry. For local offline-shell testing, use a production build (`npm run build` then `npm start`); the Vite development server does not register the service worker.

## Android APK

The Android app shell is configured with Capacitor and opens the hosted ProjectHub workspace at https://projecthub-g03j.onrender.com. It uses the same online account and cloud database as the website; an internet connection is required for live workspace data. GitHub Actions builds an installable debug APK from the `feature/android-apk` branch. Open the repository's Actions tab, select **Build ProjectHub Android APK**, and download the `ProjectHub-Android-debug` artifact after the run succeeds. Extract the ZIP to get `app-debug.apk`.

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


## Android APK build

The Android debug APK is built by the `Build ProjectHub Android APK` workflow on the `feature/android-apk` branch. The launcher icon is sourced from `assets/projecthub-icon.svg`.


## Connected platform analytics

The Overview page includes a 14-day activity dashboard for PostHog, Stripe and Linear. Connect each provider from **Integrations** using a read-only API key; credentials are encrypted by the server and analytics are read-only. Provider charts appear after successful connection.

## Machine-to-machine project sync

ProjectHub exposes `POST /api/service/v1/sync` for trusted CI workflows. Configure these **server-only Render environment variables** before enabling a client workflow:

- `PROJECTHUB_API_KEY`: a long, randomly generated secret. Keep it only in Render and the calling repository's Actions secret store; never use a `VITE_` prefix or commit the value.
- `PROJECTHUB_SERVICE_OWNER_ID`: the Neon Auth user subject (`sub`) that owns the destination workspace.

The route is separate from browser session authentication and uses a constant-time token comparison. It validates project/task fields and dates, limits each request to 100 tasks, and upserts by `source + external_key` so retries update the same records instead of duplicating them. Project and task writes run in one database transaction. The response includes project created/updated state and task created/updated counts.

Example request shape: `{ "source": "chausar", "project": { "external_key": "owner/repo", "name": "Project" }, "tasks": [] }`.

If either server variable is missing, the endpoint returns 503. Invalid credentials return 401. Rotate the secret in Render and every caller's repository secrets together; do not paste it into chat or source control.
