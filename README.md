# Fliqps Thumbnails

Website for Fliqps Thumbnails. Plain Node.js (no framework), SQLite via the built-in `node:sqlite`.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm start
```

Open http://localhost:3000. Health check: http://localhost:3000/healthz

## Configuration

Copy `.env.example` to `.env` for local settings. Set these as environment variables on the host, never in the repo.

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on (Render sets this). |
| `DATA_DIR` | Folder for the database and uploads. Local default `./data`; Render uses `/var/data`. |
| `DATABASE_PATH` | Optional database file override. |
| `PUBLIC_BASE_URL` | Public site address, used for sign-in redirects. |
| `*_CLIENT_ID`, `*_CLIENT_SECRET` | Discord, Google and Microsoft sign-in keys (Phase 1). |

## Deploy on Render

1. Push this repo to GitHub.
2. In Render, choose **New > Blueprint** and select the repo. Render reads `render.yaml`.
3. Fill in the environment variables marked as secret in the Render dashboard.
4. Set `PUBLIC_BASE_URL` to the Render URL (or the custom domain once connected).
5. Auto-deploy is on, so each push to the main branch redeploys.

The persistent disk at `/var/data` keeps the database and uploads across deploys.
Back up the disk before any major change.

## Status

Phase 0 scaffold: public pages and hosting setup. Sign-in, requests, messaging, admin panel
and profile pictures are not built yet. Items marked `[CONFIRM]` need client sign-off.
