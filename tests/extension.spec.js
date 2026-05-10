const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect, chromium } = require('@playwright/test');

const root = path.resolve(__dirname, '..');

async function launchExtension() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-helper-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`],
  });

  return { context, userDataDir };
}

async function closeExtension({ context, userDataDir }) {
  await context.close();
  fs.rmSync(userDataDir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 100,
  });
}

async function getServiceWorker(context) {
  return (
    context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'))
  );
}

async function loadContentScriptTestPage(page, { testMode = true } = {}) {
  await page.addInitScript((enableTestMode) => {
    window.__pipHelperMessages = [];
    if (enableTestMode) window.__pipHelperTestMode = true;
    window.chrome = {
      runtime: {
        onMessage: {
          addListener(listener) {
            window.__pipHelperMessages.push(listener);
          },
        },
      },
    };
  }, testMode);
  await page.goto(`file://${path.join(root, 'test_page.html')}`);
  await page.addScriptTag({ path: path.join(root, 'content.js') });
}

async function sendContentScriptMessage(page, message) {
  return page.evaluate(async (msg) => {
    const listener = window.__pipHelperMessages.at(-1);
    return new Promise((resolve) => {
      const keepAlive = listener(msg, {}, resolve);
      if (!keepAlive) resolve(undefined);
    });
  }, message);
}

test('loads as a Manifest V3 extension with a service worker', async () => {
  const extension = await launchExtension();
  try {
    const serviceWorker = await getServiceWorker(extension.context);
    expect(serviceWorker.url()).toContain('service_worker.js');
    await expect
      .poll(() =>
        serviceWorker.evaluate(
          () => chrome.runtime.getManifest().manifest_version
        )
      )
      .toBe(3);
  } finally {
    await closeExtension(extension);
  }
});

test('content script adds the overlay and requests Picture-in-Picture', async ({
  page,
}) => {
  await loadContentScriptTestPage(page, { testMode: false });
  await page.evaluate(() => {
    window.__pipHelperRequests = 0;
    window.__nativePipRequests = 0;
    document.addEventListener('pip-helper:request', () => {
      window.__pipHelperRequests += 1;
    });
    HTMLVideoElement.prototype.requestPictureInPicture = async () => {
      window.__nativePipRequests += 1;
    };
  });
  await page.locator('video').dispatchEvent('loadedmetadata');

  await expect(page.locator('.pip-helper-btn')).toBeVisible();
  await page.locator('.pip-helper-btn').click();

  await expect
    .poll(() => page.evaluate(() => window.__pipHelperRequests))
    .toBe(1);
  await expect
    .poll(() => page.evaluate(() => window.__nativePipRequests))
    .toBe(1);
});

test('content script helpers choose the best visible video', async ({
  page,
}) => {
  await loadContentScriptTestPage(page);

  const result = await page.evaluate(() => {
    const hidden = document.createElement('video');
    const largePaused = document.createElement('video');
    const smallPlaying = document.createElement('video');

    hidden.id = 'hidden';
    largePaused.id = 'large-paused';
    smallPlaying.id = 'small-playing';

    hidden.getBoundingClientRect = () => ({ width: 0, height: 0 });
    largePaused.getBoundingClientRect = () => ({ width: 1000, height: 1000 });
    smallPlaying.getBoundingClientRect = () => ({ width: 100, height: 100 });

    Object.defineProperty(largePaused, 'paused', { value: true });
    Object.defineProperty(largePaused, 'ended', { value: false });
    Object.defineProperty(smallPlaying, 'paused', { value: false });
    Object.defineProperty(smallPlaying, 'ended', { value: false });

    return {
      hiddenVisible: window.__pipHelper.isVisibleVideo(hidden),
      largePausedVisible: window.__pipHelper.isVisibleVideo(largePaused),
      best: window.__pipHelper.getBestVideo([hidden, largePaused, smallPlaying])
        .id,
    };
  });

  expect(result).toEqual({
    hiddenVisible: false,
    largePausedVisible: true,
    best: 'small-playing',
  });
});

test('content script helper requests PiP consistently', async ({ page }) => {
  await loadContentScriptTestPage(page);

  const result = await page.evaluate(async () => {
    const video = document.querySelector('video');
    const calls = [];
    document.addEventListener('pip-helper:request', () => calls.push('event'));
    Object.defineProperty(document, 'pictureInPictureElement', {
      configurable: true,
      value: video,
    });
    document.exitPictureInPicture = async () => calls.push('exit');
    video.requestPictureInPicture = async () => calls.push('request');

    await window.__pipHelper.requestVideoPip(video);
    return calls;
  });

  expect(result).toEqual(['event', 'exit', 'request']);
});

test('content script scheduler coalesces repeated scans', async ({ page }) => {
  await loadContentScriptTestPage(page);

  const scans = await page.evaluate(async () => {
    let scans = 0;
    const schedule = window.__pipHelper.createScanScheduler(() => {
      scans += 1;
    });

    schedule();
    schedule();
    schedule();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return scans;
  });

  expect(scans).toBe(1);
});

test('content script message listener handles ping and missing video', async ({
  page,
}) => {
  await loadContentScriptTestPage(page);
  await page.locator('video').evaluate((video) => video.remove());

  await expect(
    sendContentScriptMessage(page, { action: 'ping-pip-helper' })
  ).resolves.toEqual({ success: true });
  await expect(
    sendContentScriptMessage(page, { action: 'trigger-pip' })
  ).resolves.toEqual({ success: false, error: 'no-video' });
});

test('content script message listener triggers PiP for best video', async ({
  page,
}) => {
  await loadContentScriptTestPage(page);

  const response = await page.evaluate(async () => {
    const video = document.querySelector('video');
    const calls = [];
    document.addEventListener('pip-helper:request', () => calls.push('event'));
    video.requestPictureInPicture = async () => calls.push('request');

    const listener = window.__pipHelperMessages.at(-1);
    const response = await new Promise((resolve) => {
      listener({ action: 'trigger-pip' }, {}, resolve);
    });
    return { response, calls };
  });

  expect(response).toEqual({
    response: { success: true },
    calls: ['event', 'request'],
  });
});

test('content script removes overlay when video is removed', async ({
  page,
}) => {
  await loadContentScriptTestPage(page);
  await page.locator('video').dispatchEvent('loadedmetadata');
  await expect(page.locator('.pip-helper-btn')).toBeVisible();

  await page.locator('video').evaluate((video) => video.remove());

  await expect(page.locator('.pip-helper-btn')).toHaveCount(0);
});
