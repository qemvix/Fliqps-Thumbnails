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
| `PORT` | Port to listen on (set by the host if needed). |
| `DATA_DIR` | Folder for the database and uploads. Default `./data`. |
| `DATABASE_PATH` | Optional database file override. |
| `PUBLIC_BASE_URL` | Public site address, used for sign-in redirects. |
| `*_CLIENT_ID`, `*_CLIENT_SECRET` | Discord, Google and Microsoft sign-in keys (Phase 1). |

## Hosting

Hosting is not chosen yet. The plan is a free backend service (Supabase for database,
sign-in and file storage). Hosting choice pending client approval. Do not add a paid host.

## Status

Phase 0 scaffold: public pages and hosting setup. Sign-in, requests, messaging, admin panel
and profile pictures are not built yet. Items marked `[CONFIRM]` need client sign-off.
