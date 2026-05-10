#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const ignoredDirectories = new Set([
  '.git',
  '.jj',
  '.direnv',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
]);
const checkedExtensions = new Set(['.js', '.json', '.html', '.md']);
const checkedNames = new Set(['biome.json']);

function walk(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        files.push(...walk(path.join(directory, entry.name)));
      }
      continue;
    }

    if (!entry.isFile()) continue;

    const absolutePath = path.join(directory, entry.name);
    const relativePath = path.relative(root, absolutePath);
    if (
      checkedExtensions.has(path.extname(entry.name)) ||
      checkedNames.has(relativePath)
    ) {
      files.push(relativePath);
    }
  }
  return files;
}

const files = walk(root).sort();
if (files.length === 0) {
  console.error('No files matched Biome check scope.');
  process.exit(1);
}

const result = spawnSync('biome', [...args, ...files], {
  cwd: root,
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
