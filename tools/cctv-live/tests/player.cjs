'use strict';

// node tests/player.cjs /path/to/built.html
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const origin = 'https://tv.test';
const html = fs.readFileSync(process.argv[2], 'utf8');

// Exercise Chromium's actual video, pause and volume behavior without requesting a live stream.
async function recordClip() {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 135;
  const ctx = canvas.getContext('2d');
  const audio = new AudioContext();
  await audio.resume();
  const output = audio.createMediaStreamDestination();
  const silence = audio.createConstantSource();
  silence.offset.value = 0;
  silence.connect(output);
  silence.start();
  const stream = canvas.captureStream(6);
  stream.addTrack(output.stream.getAudioTracks()[0]);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' });
  const chunks = [];
  recorder.ondataavailable = (event) => chunks.push(event.data);
  const stopped = new Promise((resolve, reject) => {
    recorder.onstop = resolve;
    recorder.onerror = (event) => reject(event.error);
  });
  recorder.start();
  let frame = 0;
  const timer = setInterval(() => {
    ctx.fillStyle = '#134560';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#b3fff5';
    ctx.fillRect(10 + frame++ * 5, 60, 12, 12);
  }, 150);
  await new Promise((resolve) => setTimeout(resolve, 6000));
  clearInterval(timer);
  recorder.stop();
  await stopped;
  stream.getTracks().forEach((track) => track.stop());
  await audio.close();
  const bytes = await new Blob(chunks).arrayBuffer();
  return Array.from(new Uint8Array(bytes));
}

async function scenario(browser, clip, name, run) {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1366, height: 820 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.setDefaultTimeout(6500);
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/tv.html')
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (url.pathname === '/clip.webm') return route.fulfill({ contentType: 'video/webm', body: clip });
    // Fall back to the catalog embedded in the release.
    return route.fulfill({ status: 404, body: '' });
  });

  const click = (selector) => page.locator(selector).click();
  const channel = (id) => click(`[data-channel-id="${id}"] .channel-choice`);
  const layout = (count) => click(`[data-layout-count="${count}"]`);
  const select = (slot) => click(`[data-slot="${slot}"] .screen`);
  const playing = (count) =>
    page.waitForFunction((n) => {
      const { slots } = CctvWall.snapshot();
      return slots.length === n && slots.every((s) => s.state === 'playing' && s.width && s.time > 0);
    }, count);
  const snapshot = () => page.evaluate(() => CctvWall.snapshot());
  const activeVideo = () => page.locator('.player-tile.is-active video');
  const volume = () => activeVideo().evaluate((video) => video.volume);
  const requests = () => page.evaluate(() => window.resolutions);
  try {
    await page.goto(origin + '/tv.html');
    await page.waitForFunction(() => window.CctvWall !== undefined);
    await page.evaluate(() => {
      window.resolutions = [];
      window.SuperliveResolvers = {
        ...window.SuperliveResolvers,
        async resolve(source) {
          window.resolutions.push(source.id);
          return { url: location.origin + '/clip.webm?source=' + encodeURIComponent(source.id) };
        },
      };
      document.addEventListener(
        'loadedmetadata',
        (event) => {
          event.target.loop = true;
        },
        true,
      );
    });
    await run({ page, click, channel, layout, select, playing, snapshot, activeVideo, volume, requests });
    assert.deepEqual(errors, []);
    console.log('PASS', name);
  } catch (err) {
    console.error('FAIL', name, await snapshot().catch(() => null));
    throw err;
  } finally {
    await context.close();
  }
}

const cases = {
  async 'retain-selected-video'({ channel, layout, select, playing, snapshot, activeVideo, requests }) {
    await channel('10001');
    await playing(1);
    await layout(4);
    await playing(4);
    await select(3);
    const before = await snapshot();
    assert.equal(before.activeIndex, 3);
    const selected = before.slots[3];
    const video = await activeVideo().elementHandle();
    const calls = await requests();
    for (const count of [2, 1]) {
      await layout(count);
      await playing(count);
      const { activeIndex, audioOwner, slots } = await snapshot();
      assert.equal(slots[activeIndex].channel, selected.channel);
      assert.equal(audioOwner, activeIndex);
      assert.deepEqual(
        slots.map((s) => s.muted),
        slots.map((s) => s.index !== activeIndex),
      );
      assert.ok(await activeVideo().evaluate((now, prior) => now === prior, video));
      assert.deepEqual(await requests(), calls);
    }
  },
  async 'distinct-channels-and-paused-volume'({
    page,
    channel,
    layout,
    select,
    playing,
    snapshot,
    activeVideo,
    volume,
    click,
  }) {
    await channel('10002');
    await playing(1);
    await layout(2);
    await playing(2);
    const { slots } = await snapshot();
    assert.equal(new Set(slots.map((s) => s.channel)).size, 2);
    await select(1);
    const slider = page.locator('#volume');
    await slider.press('Home');
    for (let i = 0; i < 4; i++) await slider.press('ArrowRight');
    assert.equal(await volume(), 0.2);
    await click('#pause');
    await layout(1);
    const single = (await snapshot()).slots[0];
    assert.equal(single.channel, slots[1].channel);
    assert.equal(single.state, 'paused');
    assert.equal(await activeVideo().evaluate((video) => video.paused), true);
    assert.equal(single.muted, false);
    assert.equal(await volume(), 0.2);
    await click('#pause');
    await playing(1);
    assert.equal(await volume(), 0.2);
  },
  async 'multi-audio-mute'({ click, channel, layout, select, playing, snapshot }) {
    await channel('10001');
    await layout(2);
    await playing(2);
    await click('#multi-audio');
    assert.ok((await snapshot()).slots.every((s) => !s.muted));
    await select(1);
    await click('#mute');
    const both = await snapshot();
    assert.deepEqual(
      both.slots.map((s) => s.muted),
      [false, true],
    );
    await layout(1);
    await playing(1);
    const single = (await snapshot()).slots[0];
    assert.equal(single.channel, both.slots[1].channel);
    assert.equal(single.muted, true);
  },
  async 'remember-source-and-ignore-repeat'({ page, click, channel, playing, requests, snapshot }) {
    await channel('10001');
    await playing(1);
    await click('#settings-toggle');
    const [alternate] = await page.locator('#line-source').selectOption({ index: 1 });
    await playing(1);
    assert.equal((await snapshot()).slots[0].sourceId, alternate);
    await page.keyboard.press('Escape');
    await channel('10002');
    await playing(1);
    assert.equal((await snapshot()).slots[0].channel, '10002');
    await channel('10001');
    await playing(1);
    const calls = await requests();
    assert.equal(calls.at(-1), alternate);
    await channel('10001');
    await playing(1);
    assert.deepEqual(await requests(), calls);
  },
};

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const page = await browser.newPage();
    const clip = Buffer.from(await page.evaluate(recordClip));
    await page.close();
    assert.ok(clip.length);
    for (const [name, run] of Object.entries(cases)) await scenario(browser, clip, name, run);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
