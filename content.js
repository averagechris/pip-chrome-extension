(function() {
  if (globalThis.__pipHelperInjected) return;
  globalThis.__pipHelperInjected = true;

  const PIP_BUTTON_CLASS = 'pip-helper-btn';
  const WRAPPER_CLASS = 'pip-helper-wrapper';

  function createButtonForVideo(video) {
    if (!video || video.dataset.pipHelper) return;
    video.dataset.pipHelper = '1';

    const btn = document.createElement('button');
    btn.className = PIP_BUTTON_CLASS;
    btn.setAttribute('aria-label', 'Picture in Picture');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="3" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.6" fill="none"/><rect x="14" y="15" width="6" height="5" rx="1" stroke="currentColor" stroke-width="1.6" fill="currentColor"/></svg>';

    Object.assign(btn.style, {
      position: 'absolute',
      zIndex: 2147483647,
      right: '10px',
      bottom: '10px',
      padding: '6px 8px',
      background: 'rgba(0,0,0,0.75)',
      color: '#fff',
      opacity: '0.5',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      pointerEvents: 'auto'
    });

    const wrapper = document.createElement('div');
    wrapper.className = WRAPPER_CLASS;
    Object.assign(wrapper.style, {
      position: 'absolute',
      pointerEvents: 'none',
      zIndex: 2147483646
    });

    wrapper.appendChild(btn);
    document.body.appendChild(wrapper);

    function place() {
      try {
        const rect = video.getBoundingClientRect();
        wrapper.style.top = (window.scrollY + rect.top) + 'px';
        wrapper.style.left = (window.scrollX + rect.left) + 'px';
        wrapper.style.width = rect.width + 'px';
        wrapper.style.height = rect.height + 'px';
        btn.style.pointerEvents = 'auto';
        btn.style.position = 'absolute';
        btn.style.right = '10px';
        btn.style.bottom = '10px';
      } catch (e) {}
    }

    const ro = new ResizeObserver(place);
    try { ro.observe(video); } catch (e) {}

    place();

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        await video.requestPictureInPicture();
      } catch (err) {
        console.warn('PiP request failed', err);
      }
    });

    function cleanup() {
      try { wrapper.remove(); } catch (e) {}
      try { ro.disconnect(); } catch (e) {}
      delete video.dataset.pipHelper;
    }

    video.addEventListener('emptied', cleanup);
    video.addEventListener('abort', cleanup);
  }

  function findVideos() {
    try {
      const videos = document.querySelectorAll('video');
      videos.forEach(v => {
        if (!v) return;
        if (v.readyState > 0) createButtonForVideo(v);
        else v.addEventListener('loadedmetadata', () => createButtonForVideo(v), { once: true });
      });
    } catch (e) {}
  }

  findVideos();

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length) findVideos();
    }
  });
  try {
    observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
  } catch (e) {}

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.action === 'trigger-pip') {
      try {
        const videos = document.querySelectorAll('video');
        const video = videos[0];
        if (!video) {
          sendResponse({ success: false, error: 'no-video' });
          return;
        }
        (async () => {
          try {
            await video.requestPictureInPicture();
            sendResponse({ success: true });
          } catch (e) {
            sendResponse({ success: false, error: e.message || String(e) });
          }
        })();
        return true;
      } catch (e) {
        sendResponse({ success: false, error: e.message || String(e) });
      }
    }
  });
})();