'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

// Public files served to visitors (HTML, CSS, images).
const PUBLIC_DIR = path.join(ROOT, 'public');

// Everything that must survive a redeploy lives under DATA_DIR.
// On Render this points at the persistent disk (see render.yaml).
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DATABASE_PATH = path.resolve(process.env.DATABASE_PATH || path.join(DATA_DIR, 'site.db'));

function ensureDirs() {
  for (const dir of [DATA_DIR, UPLOAD_DIR, path.dirname(DATABASE_PATH)]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

module.exports = { ROOT, PUBLIC_DIR, DATA_DIR, UPLOAD_DIR, DATABASE_PATH, ensureDirs };
