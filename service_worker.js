async function getActiveTabId() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabId = tabs?.[0]?.id;
  return typeof tabId === 'number' ? tabId : null;
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: 'ping-pip-helper' });
  } catch (_e) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
  }
}

async function triggerPip(tabId) {
  await ensureContentScript(tabId);
  const resp = await chrome.tabs.sendMessage(tabId, { action: 'trigger-pip' });
  return resp && typeof resp === 'object' ? resp : { success: true };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.action === 'trigger-pip-active-tab') {
    (async () => {
      try {
        const tabId = await getActiveTabId();
        if (!tabId) {
          sendResponse({ success: false, error: 'no-active-tab' });
          return;
        }
        sendResponse(await triggerPip(tabId));
      } catch (e) {
        sendResponse({
          success: false,
          error: e?.message ? e.message : String(e),
        });
      }
    })();
    return true;
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== '_execute_action') return;
  try {
    const tabId = await getActiveTabId();
    if (!tabId) return;
    await triggerPip(tabId);
  } catch (e) {
    console.warn('PiP command failed', e);
  }
});
