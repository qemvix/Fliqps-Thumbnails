'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PUBLIC_DIR, ensureDirs } = require('./lib/storage');

const PORT = Number(process.env.PORT) || 3000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

// Clean URLs for pages. Anything else is served from /public if it exists.
const ROUTES = {
  '/': 'index.html',
  '/handmade': 'handmade.html',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; " +
    "base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

function send(res, status, body, type) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type });
  res.end(body);
}

async function sendFile(req, res, file, status = 200) {
  const data = await fs.readFile(file);
  send(res, status, req.method === 'HEAD' ? '' : data, TYPES[path.extname(file)] || 'application/octet-stream');
}

async function sendNotFound(req, res) {
  try {
    await sendFile(req, res, path.join(PUBLIC_DIR, '404.html'), 404);
  } catch {
    send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  }
}

async function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, 'Method not allowed', 'text/plain; charset=utf-8');
  }

  const { pathname } = new URL(req.url, 'http://localhost');
  const clean = pathname.replace(/\/+$/, '') || '/';

  // Health check for hosting monitors.
  if (clean === '/healthz') {
    return send(res, 200, 'ok', 'text/plain; charset=utf-8');
  }

  const relative = ROUTES[clean] || clean.slice(1);
  const file = path.resolve(PUBLIC_DIR, relative);

  // Block path traversal: the resolved file must sit inside PUBLIC_DIR.
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) {
    return sendNotFound(req, res);
  }

  const stat = await fs.stat(file).catch(() => null);
  if (!stat || !stat.isFile()) {
    return sendNotFound(req, res);
  }
  return sendFile(req, res, file);
}

ensureDirs();

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error('Request failed:', err);
    if (!res.headersSent) send(res, 500, 'Server error', 'text/plain; charset=utf-8');
  });
});

server.listen(PORT, () => {
  console.log(`Fliqps Thumbnails listening on port ${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
