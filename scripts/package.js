#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const checkOnly = process.argv.includes('--check');
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')
);
const packageFiles = new Set([
  'manifest.json',
  'content.js',
  'service_worker.js',
  manifest.action?.default_popup || 'popup.html',
  'popup.js',
  'LICENSE',
  'PRIVACY.md',
  'README.md',
  ...Object.values(manifest.icons || {}),
]);

const forbidden = [
  '.git',
  '.jj',
  'node_modules',
  'flake.nix',
  'flake.lock',
  'package.json',
  'biome.json',
];
const failures = [];

for (const file of packageFiles) {
  const fullPath = path.join(root, file);
  if (!fs.existsSync(fullPath)) failures.push(`Missing package file: ${file}`);
  if (forbidden.some((name) => file === name || file.startsWith(`${name}/`))) {
    failures.push(`Forbidden dev-only path included in package: ${file}`);
  }
}

if (failures.length) {
  console.error(failures.map((failure) => `- ${failure}`).join('\n'));
  process.exit(1);
}

if (checkOnly) {
  console.log(`Package file set OK (${packageFiles.size} files).`);
  process.exit(0);
}

const outDir = path.join(root, 'dist');
const zipPath = path.join(
  outDir,
  `${manifest.name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}-${manifest.version}.zip`
);
fs.mkdirSync(outDir, { recursive: true });

const zip = spawnSync(
  'zip',
  ['-X', '-q', zipPath, ...[...packageFiles].sort()],
  {
    cwd: root,
    encoding: 'utf8',
  }
);

if (zip.status !== 0) {
  console.error(zip.stderr || zip.stdout || 'zip failed');
  process.exit(zip.status || 1);
}

console.log(`Wrote ${path.relative(root, zipPath)}`);
