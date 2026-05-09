#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const failures = [];
const sourceFiles = ['content.js', 'popup.js', 'service_worker.js'];

function fail(message) {
  failures.push(message);
}

function readJson(relativePath) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
  } catch (error) {
    fail(`${relativePath} is not valid JSON: ${error.message}`);
    return null;
  }
}

function assertFile(relativePath) {
  if (!fs.existsSync(path.join(root, relativePath))) {
    fail(`Missing required file: ${relativePath}`);
  }
}

const manifest = readJson('manifest.json');

if (manifest) {
  if (manifest.manifest_version !== 3)
    fail('manifest.json must use manifest_version 3');
  if (!manifest.name) fail('manifest.json must include name');
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || '')) {
    fail('manifest.json version should be semver-like, e.g. 1.0.0');
  }

  for (const permission of manifest.permissions || []) {
    if (!['activeTab', 'scripting'].includes(permission)) {
      fail(`Unexpected extension permission: ${permission}`);
    }
  }

  if (!manifest.background?.service_worker) {
    fail('manifest.json must define a background service_worker');
  }

  assertFile(manifest.action?.default_popup || 'popup.html');
  assertFile(manifest.background?.service_worker || 'service_worker.js');

  for (const icon of Object.values(manifest.icons || {})) assertFile(icon);
}

for (const script of sourceFiles) {
  assertFile(script);
  const result = spawnSync(
    process.execPath,
    ['--check', path.join(root, script)],
    { encoding: 'utf8' }
  );
  if (result.status !== 0) {
    fail(`${script} failed syntax check:\n${result.stderr || result.stdout}`);
  }

  const source = fs.readFileSync(path.join(root, script), 'utf8');
  if (/\beval\s*\(/.test(source)) fail(`${script} must not use eval()`);
  if (/new\s+Function\b/.test(source))
    fail(`${script} must not use new Function()`);
  if (/\b(fetch|importScripts)\s*\(\s*['"]https?:\/\//.test(source)) {
    fail(`${script} must not fetch or import remote code/data`);
  }
}

const popupHtml = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
if (/\son[a-z]+\s*=/.test(popupHtml))
  fail('popup.html must not use inline event handlers');
if (/<script\b[^>]+src=["']https?:\/\//.test(popupHtml))
  fail('popup.html must not load remote scripts');

if (failures.length) {
  console.error(failures.map((message) => `- ${message}`).join('\n'));
  process.exit(1);
}

console.log('Extension validation passed.');
