async function getActiveTabId() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabId = tabs && tabs[0] && tabs[0].id;
  return typeof tabId === 'number' ? tabId : null;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.action === 'trigger-pip-active-tab') {
    (async () => {
      try {
        const tabId = await getActiveTabId();
        if (!tabId) {
          sendResponse({ success: false, error: 'no-active-tab' });
          return;
        }
        const resp = await chrome.tabs.sendMessage(tabId, { action: 'trigger-pip' });
        sendResponse(resp && typeof resp === 'object' ? resp : { success: true });
      } catch (e) {
        sendResponse({ success: false, error: e && e.message ? e.message : String(e) });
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
    await chrome.tabs.sendMessage(tabId, { action: 'trigger-pip' });
  } catch (e) {
    console.warn('PiP command failed', e);
  }
});