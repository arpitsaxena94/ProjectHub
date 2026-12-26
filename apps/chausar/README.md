# Chausar — The Royal Game

Mobile-first Chaupar-inspired board game. This first release supports 2–4 players on one device (pass-and-play).

## Gameplay
- Roll a six to enter a goti from the courtyard.
- Move clockwise around the 52-square track.
- Safe squares protect pieces from capture.
- Capture sends the rival goti to its courtyard.
- A six or capture grants an extra turn.
- Exact roll required to reach home; first player to bring all four gotis home wins.
- Match state is saved locally in the browser.

This release uses a simplified single-die ruleset inspired by traditional Chaupar; regional house rules differ.

## Development
```bash
npm install
npm run dev
npm run build
npm run preview
```

## Deployment
Render Static Site:
- Root directory: `apps/chausar`
- Build command: `npm install && npm run build`
- Publish directory: `dist`

## Optional analytics
Set `VITE_POSTHOG_KEY` and `VITE_POSTHOG_HOST` after approving the target PostHog project. Events are safe no-ops when analytics is not configured. Do not put secrets in source control.
