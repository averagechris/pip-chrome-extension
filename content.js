(() => {
  if (globalThis.__pipHelperInjected) return;
  globalThis.__pipHelperInjected = true;

  const PIP_BUTTON_CLASS = 'pip-helper-btn';
  const WRAPPER_CLASS = 'pip-helper-wrapper';
  const videoCleanups = new WeakMap();

  function isVisibleVideo(video) {
    const rect = video.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function compareVideos(a, b) {
    const aPlaying = !a.paused && !a.ended;
    const bPlaying = !b.paused && !b.ended;
    if (aPlaying !== bPlaying) return aPlaying ? -1 : 1;

    const aRect = a.getBoundingClientRect();
    const bRect = b.getBoundingClientRect();
    return bRect.width * bRect.height - aRect.width * aRect.height;
  }

  function getBestVideo(videos = document.querySelectorAll('video')) {
    return [...videos].filter(isVisibleVideo).sort(compareVideos)[0];
  }

  async function requestVideoPip(video) {
    video.dispatchEvent(
      new CustomEvent('pip-helper:request', { bubbles: true })
    );
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    await video.requestPictureInPicture();
  }

  function createScanScheduler(scan) {
    let scanScheduled = false;
    return () => {
      if (scanScheduled) return;
      scanScheduled = true;
      requestAnimationFrame(() => {
        scanScheduled = false;
        scan();
      });
    };
  }

  function createButtonForVideo(video) {
    if (!video || video.dataset.pipHelper) return;
    video.dataset.pipHelper = '1';

    const btn = document.createElement('button');
    btn.className = PIP_BUTTON_CLASS;
    btn.setAttribute('aria-label', 'Picture in Picture');
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="3" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.6" fill="none"/><rect x="14" y="15" width="6" height="5" rx="1" stroke="currentColor" stroke-width="1.6" fill="currentColor"/></svg>';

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
      pointerEvents: 'auto',
    });

    const wrapper = document.createElement('div');
    wrapper.className = WRAPPER_CLASS;
    Object.assign(wrapper.style, {
      position: 'absolute',
      pointerEvents: 'none',
      zIndex: 2147483646,
    });

    wrapper.appendChild(btn);
    document.body.appendChild(wrapper);

    function place() {
      try {
        const rect = video.getBoundingClientRect();
        wrapper.style.top = `${window.scrollY + rect.top}px`;
        wrapper.style.left = `${window.scrollX + rect.left}px`;
        wrapper.style.width = `${rect.width}px`;
        wrapper.style.height = `${rect.height}px`;
        btn.style.pointerEvents = 'auto';
        btn.style.position = 'absolute';
        btn.style.right = '10px';
        btn.style.bottom = '10px';
      } catch (_e) {}
    }

    const ro = new ResizeObserver(place);
    try {
      ro.observe(video);
    } catch (_e) {}

    place();

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await requestVideoPip(video);
      } catch (err) {
        console.warn('PiP request failed', err);
      }
    });

    function cleanup() {
      try {
        wrapper.remove();
      } catch (_e) {}
      try {
        ro.disconnect();
      } catch (_e) {}
      delete video.dataset.pipHelper;
      videoCleanups.delete(video);
    }

    videoCleanups.set(video, cleanup);
    video.addEventListener('emptied', cleanup);
    video.addEventListener('abort', cleanup);
  }

  function cleanupRemovedVideos(nodes) {
    for (const node of nodes) {
      if (node instanceof HTMLVideoElement) {
        videoCleanups.get(node)?.();
      }
      if (node.querySelectorAll) {
        node.querySelectorAll('video').forEach((video) => {
          videoCleanups.get(video)?.();
        });
      }
    }
  }

  function findVideos() {
    try {
      const videos = document.querySelectorAll('video');
      videos.forEach((v) => {
        if (!v) return;
        if (v.readyState > 0) createButtonForVideo(v);
        else
          v.addEventListener('loadedmetadata', () => createButtonForVideo(v), {
            once: true,
          });
      });
    } catch (_e) {}
  }

  findVideos();

  const scheduleFindVideos = createScanScheduler(findVideos);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes?.length) scheduleFindVideos();
      if (m.removedNodes?.length) cleanupRemovedVideos(m.removedNodes);
    }
  });
  try {
    observer.observe(document.documentElement || document.body, {
      childList: true,
      subtree: true,
    });
  } catch (_e) {}

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.action === 'ping-pip-helper') {
      sendResponse({ success: true });
      return;
    }

    if (msg && msg.action === 'trigger-pip') {
      try {
        const video = getBestVideo();
        if (!video) {
          sendResponse({ success: false, error: 'no-video' });
          return;
        }
        (async () => {
          try {
            await requestVideoPip(video);
            sendResponse({ success: true });
          } catch (e) {
            sendResponse({ success: false, error: e?.message || String(e) });
          }
        })();
        return true;
      } catch (e) {
        sendResponse({ success: false, error: e?.message || String(e) });
      }
    }
  });

  if (globalThis.__pipHelperTestMode) {
    globalThis.__pipHelper = {
      compareVideos,
      createScanScheduler,
      cleanupRemovedVideos,
      getBestVideo,
      isVisibleVideo,
      requestVideoPip,
    };
  }
})();
