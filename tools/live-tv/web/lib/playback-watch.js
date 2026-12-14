(() => {
  'use strict';

  const STALL_MS = 15000;
  const STABLE_MS = 10000;

  function watch(video, signal, onStall) {
    let started = false;
    let lastTime = video.currentTime;
    let sampledAt = performance.now();
    let progressedAt = sampledAt;
    let playedMs = 0;

    function resetSample() {
      lastTime = video.currentTime;
      sampledAt = progressedAt = performance.now();
    }

    video.addEventListener('playing', () => {
      started = true;
      resetSample();
    }, { signal });
    for (const event of ['pause', 'seeking', 'seeked']) {
      video.addEventListener(event, resetSample, { signal });
    }

    const timer = setInterval(() => {
      const doc = video.ownerDocument;
      const inPip = doc.pictureInPictureElement === video ||
        video.webkitPresentationMode === 'picture-in-picture';
      if (!started || video.paused || video.ended || video.seeking || (doc.hidden && !inPip)) {
        resetSample();
        return;
      }

      const now = performance.now();
      if (now - sampledAt >= STALL_MS) {
        // A suspended tab or device can skip the entire observation window.
        resetSample();
        return;
      }
      const currentTime = video.currentTime;
      const advanced = currentTime - lastTime;
      if (advanced > 0.05) {
        progressedAt = now;
        playedMs += Math.min(now - sampledAt, advanced * 1000);
      }
      lastTime = currentTime;
      sampledAt = now;

      if (now - progressedAt >= STALL_MS) {
        clearInterval(timer);
        onStall();
      }
    }, 1000);
    signal.addEventListener('abort', () => clearInterval(timer), { once: true });

    return {
      get started() { return started; },
      get stable() { return playedMs >= STABLE_MS; }
    };
  }

  globalThis.LiveTVPlaybackWatch = Object.freeze({ watch });
})();
