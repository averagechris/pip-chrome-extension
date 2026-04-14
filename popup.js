document.getElementById('pip').addEventListener('click', async () => {
  chrome.runtime.sendMessage({ action: 'trigger-pip-active-tab' }, (resp) => {
    if (chrome.runtime.lastError) {
      console.error('PiP error:', chrome.runtime.lastError.message);
      return;
    }
    if (!resp || !resp.success) {
      console.error('PiP failed:', resp && resp.error);
    }
  });
});