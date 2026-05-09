#!/usr/bin/env node

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const chromium = process.env.CHROMIUM_BIN || 'chromium';
const userDataDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'pip-helper-chromium-')
);

function getJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (error) {
            reject(error);
          }
        });
      })
      .on('error', reject);
  });
}

async function waitForDebugPort(port) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      return await getJson(`http://127.0.0.1:${port}/json/version`);
    } catch (_error) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('Chromium remote debugging port did not become ready');
}

async function stopProcess(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;

  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');

  const timedOut = await Promise.race([
    exited.then(() => false),
    new Promise((resolve) => setTimeout(() => resolve(true), 2000)),
  ]);

  if (timedOut) {
    child.kill('SIGKILL');
    await exited;
  }
}

function removeUserDataDir() {
  try {
    fs.rmSync(userDataDir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  } catch (error) {
    console.warn(
      `Could not remove temporary Chromium profile: ${error.message}`
    );
  }
}

async function main() {
  const port = 9223 + Math.floor(Math.random() * 1000);
  const page = `file://${path.join(root, 'test_page.html')}`;
  const child = spawn(
    chromium,
    [
      `--user-data-dir=${userDataDir}`,
      `--disable-extensions-except=${root}`,
      `--load-extension=${root}`,
      `--remote-debugging-port=${port}`,
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      page,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  let _stderr = '';
  child.stderr.on('data', (chunk) => {
    _stderr += chunk.toString();
  });

  try {
    await waitForDebugPort(port);
    const targets = await getJson(`http://127.0.0.1:${port}/json/list`);
    const pageTarget = targets.find(
      (target) =>
        target.type === 'page' && target.url.includes('test_page.html')
    );
    if (!pageTarget) throw new Error('Test page target was not opened');
    console.log('Chromium extension smoke test passed.');
  } finally {
    await stopProcess(child);
    removeUserDataDir();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
