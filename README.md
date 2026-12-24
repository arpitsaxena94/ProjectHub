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

ProjectHub includes a web app manifest, icon and service worker. In a supported browser, open the online site and use the browser's Install app option. The service worker caches the application shell and previously loaded same-origin static assets.

## Offline limitations

The offline cache keeps the app shell available when connectivity drops, but sign-in, API requests, integrations, GitHub/Render/Neon dashboards and database writes still require an internet connection to Neon/Render. Offline editing with a local database and conflict-safe cloud synchronization is not enabled yet; this release does not pretend queued offline edits are synced.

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
