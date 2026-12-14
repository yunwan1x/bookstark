const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../tools/live-tv/web/lib/playback-watch.js'), 'utf8');

function makePlayback() {
  let now = 0;
  let tick;
  let stalled = 0;
  const context = vm.createContext({
    performance: { now: () => now },
    setInterval(fn) { tick = fn; },
    clearInterval() { tick = undefined; }
  });
  vm.runInContext(source, context);
  const video = Object.assign(new EventTarget(), {
    currentTime: 0,
    paused: true,
    ownerDocument: { hidden: false }
  });
  const controller = new AbortController();
  const playback = context.LiveTVPlaybackWatch.watch(video, controller.signal, () => { stalled++; });
  return {
    video,
    playback,
    get stalled() { return stalled; },
    start() {
      video.paused = false;
      video.dispatchEvent(new Event('playing'));
    },
    sample(ms = 1000, advanced = 0) {
      now += ms;
      video.currentTime += advanced;
      tick?.();
    },
    wait(seconds, advances = false) {
      for (let i = 0; i < seconds; i++) this.sample(1000, advances ? 1 : 0);
    },
    abort: () => controller.abort()
  };
}

test('a running stream that silently stops advancing stalls once', () => {
  const stream = makePlayback();
  stream.wait(30);
  assert.equal(stream.stalled, 0);
  stream.start();
  stream.wait(9, true);
  assert.equal(stream.playback.stable, false);
  stream.wait(1, true);
  assert.equal(stream.playback.stable, true);
  stream.wait(14);
  assert.equal(stream.stalled, 0);
  stream.wait(30);
  assert.equal(stream.stalled, 1);
});

test('pause, seeking, background playback and replaced sessions do not cause a stall', () => {
  const stream = makePlayback();
  stream.start();
  stream.video.paused = true;
  stream.wait(30);
  stream.video.paused = false;
  stream.video.seeking = true;
  stream.wait(30);
  stream.video.seeking = false;
  stream.video.ownerDocument.hidden = true;
  stream.wait(30);
  stream.video.ownerDocument.hidden = false;
  stream.sample(60000);
  stream.wait(14);
  stream.abort();
  stream.wait(30);
  assert.equal(stream.stalled, 0);
});

test('video picture-in-picture is monitored while its document is hidden', () => {
  const stream = makePlayback();
  stream.start();
  stream.video.ownerDocument.hidden = true;
  stream.video.ownerDocument.pictureInPictureElement = stream.video;
  stream.wait(15);
  assert.equal(stream.stalled, 1);
});
