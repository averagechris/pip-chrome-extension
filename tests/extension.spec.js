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
  await page.addInitScript(() => {
    window.chrome = {
      runtime: {
        onMessage: {
          addListener() {},
        },
      },
    };
  });
  await page.goto(`file://${path.join(root, 'test_page.html')}`);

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

  await page.addScriptTag({ path: path.join(root, 'content.js') });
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
