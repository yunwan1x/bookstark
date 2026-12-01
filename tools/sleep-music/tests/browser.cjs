"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const artifacts = process.env.ARTIFACT_DIR;
const origin = process.env.BOOKSTARK_ORIGIN;
const password = process.env.BOOKSTARK_PASSWORD;
const manifest = require("../web/tool.json");

async function expectText(locator, match) {
  await locator.filter({ hasText: match }).waitFor();
}

async function expectOutput(scope, track) {
  const rms = await scope.locator("body").evaluate(async (body, id) => {
    if (!audio.layers.has(id)) throw Error("Playback layer not created: " + id);
    const analyser = audio.context.createAnalyser();
    audio.fade.connect(analyser);
    await new Promise(resolve => setTimeout(resolve, 300));
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    audio.fade.disconnect(analyser);
    return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  }, track);
  assert.ok(rms > 0.00001, "Expected a non-silent audio signal, got RMS " + rms);
}

async function standalone(browser) {
  const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  await page.addInitScript(() => {
    const key = "miansheng-v1";
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ motionEnabled: false }));
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (/^https?:\/\//.test(request.url())) requests.push(request.url());
  });
  await page.goto(pathToFileURL(path.join(artifacts, "miansheng.html")).href);
  await page.screenshot({ path: path.join(artifacts, "miansheng-desktop.png") });
  assert.equal(await page.locator("#scene-name").textContent(), "窗边小雨");
  assert.equal(await page.getByRole("button", { name: "场景动效" }).count(), 0);
  await page.waitForFunction(() => {
    const video = document.getElementById("scene-motion");
    return !video.hidden && !video.paused && video.currentTime > 0.08 && !audio.context;
  });
  assert.equal(await page.locator("#scene-caption").evaluate(caption => getComputedStyle(caption).opacity), "1");
  await page.waitForFunction(() => {
    const caption = document.getElementById("scene-caption");
    const style = getComputedStyle(caption);
    return caption.classList.contains("is-faded") && style.opacity === "0" && style.transitionProperty === "opacity";
  }, null, { timeout: 13000 });
  await page.locator("#play").click();
  await expectText(page.locator("#play"), "暂停");
  await expectOutput(page, "rain");
  for (const [scene, art] of [
    ["窗边小雨", "rain"], ["夜海", "waves"], ["林间溪流", "stream"], ["炉边", "fire"], ["轻柔采耳", "asmr"]
  ]) {
    await page.locator('[data-scene="' + scene + '"]').click();
    assert.equal(await page.locator("#scene-caption").evaluate(caption => getComputedStyle(caption).opacity), "1");
    await page.waitForFunction(name => {
      const video = document.getElementById("scene-motion");
      const asset = document.getElementById("motion-" + name).textContent;
      return !video.hidden && !video.paused && video.loop && video.muted &&
        video.videoWidth > 0 && video.currentTime > 0.08 &&
        video.getAttribute("src") === "data:video/mp4;base64," + asset;
    }, art);
  }
  await page.waitForFunction(() => audio.layers.has("ear"));
  await expectOutput(page, "ear");
  const balance = await page.evaluate(() => {
    const { buffer } = audio.layers.get("ear").source;
    function power(channel, start, end) {
      const window = buffer.getChannelData(channel).subarray(start * buffer.sampleRate, end * buffer.sampleRate);
      return window.reduce((sum, value) => sum + value * value, 0) / window.length;
    }
    return { right: power(1, 5, 10) / power(0, 5, 10), left: power(0, 15, 18) / power(1, 15, 18) };
  });
  assert.ok(balance.right > 2 && balance.left > 2, "Ear brushing should move between the stereo channels");
  await page.screenshot({ path: path.join(artifacts, "miansheng-asmr.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#scene-motion").waitFor({ state: "hidden" });
  await page.waitForFunction(() => !document.getElementById("scene-motion").hasAttribute("src"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator('[data-scene="夜班火车"]').click();
  await page.waitForFunction(() => audio.layers.has("train"));
  const train = await page.evaluate(async () => {
    const layer = audio.layers.get("train").source;
    const buffer = layer.buffer;
    const rate = buffer.sampleRate;
    const offline = new OfflineAudioContext(buffer.numberOfChannels, rate, rate);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(offline.destination);
    source.start(0, buffer.duration - 0.5);
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);
    function rms(start, end) {
      const window = samples.subarray(Math.round(start * rate), Math.round(end * rate));
      return Math.sqrt(window.reduce((sum, value) => sum + value * value, 0) / window.length);
    }
    return {
      duration: buffer.duration,
      loop: layer.loop,
      seamLevelChange: Math.abs(20 * Math.log10(rms(0.35, 0.49) / rms(0.51, 0.65)))
    };
  });
  assert.ok(train.loop && train.duration >= 35, "Train should play the full prepared loop");
  assert.ok(train.seamLevelChange < 4, "Unexpected loudness jump at train seam: " + train.seamLevelChange + " dB");
  await expectOutput(page, "train");
  await page.locator('[data-scene="窗边小雨"]').click();
  await page.locator("#play").click();
  await expectText(page.locator("#play"), "继续");
  await page.locator("#play").click();
  await expectText(page.locator("#play"), "暂停");

  await page.locator("#add-sound").click();
  assert.equal(await page.locator(".library-item").count(), 16);
  await page.getByRole("button", { name: "添加：远雷" }).click();
  await expectText(page.locator("#recipe-summary"), "远雷 8%");
  await page.getByRole("button", { name: "关闭声音库" }).click();
  await page.locator("#level-thunder").waitFor();
  await page.getByLabel("远雷出现频率").selectOption("often");
  await page.waitForFunction(() => audio.layers.has("thunder") && audio.frequency === "often");

  await page.locator("#favorite").click();
  await page.locator("#recipe-name").fill("雨夜测试");
  await page.locator("#recipe-note").fill("远雷 8%");
  await page.getByRole("button", { name: "保存到我的配方" }).click();
  await page.locator("#show-recipes").click();
  await expectText(page.locator(".saved-item h2"), "雨夜测试");
  await page.locator("#paste-recipe").click();
  await page.locator("#recipe-text").fill("有误｜未知声 45%｜30 分钟");
  await page.locator("#apply-text").click();
  await expectText(page.locator("#recipe-error"), "找不到声音");
  await page.locator("#recipe-text").fill("深海｜海浪 43% + 粉噪声 20%｜15 分钟｜淡出 5 分钟");
  await page.locator("#apply-text").click();
  await expectText(page.locator("#scene-name"), "深海");
  await page.waitForFunction(() => audio.layers.has("waves") && !audio.layers.has("thunder"));
  await expectOutput(page, "waves");

  // Use a short deadline to exercise the real AudioContext timer callback.
  await page.evaluate(() => audio.time(0.01, 0.003));
  await expectText(page.locator("#status"), "定时结束");
  await expectText(page.locator("#play"), "播放");

  await page.locator("#add-sound").click();
  await page.locator("#local-file").setInputFiles({
    name: "试音.mp3", mimeType: "audio/mpeg",
    buffer: fs.readFileSync(path.join(__dirname, "../web/media/train.mp3"))
  });
  await expectText(page.locator("#import-status"), "可离线重播");
  await page.reload();
  await expectText(page.locator("#recipe-summary"), "试音");
  await page.locator("#play").click();
  await expectText(page.locator("#play"), "暂停");
  const customID = await page.evaluate(() => mix.tracks.find(track => track.id.startsWith("local-")).id);
  await expectOutput(page, customID);
  await page.locator("#stop").click();
  await page.locator("#show-recipes").click();
  await expectText(page.locator(".saved-item h2"), "雨夜测试");
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  await context.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(pathToFileURL(path.join(artifacts, "miansheng.html")).href);
  await mobile.screenshot({ path: path.join(artifacts, "miansheng-mobile.png") });
  await mobile.locator("#add-sound").click();
  await mobile.getByRole("button", { name: "雨和水", exact: true }).click();
  await mobile.screenshot({ path: path.join(artifacts, "miansheng-mobile-library.png") });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.close();
  console.log("PASS standalone file, network disabled, actual audio, timer, imports, recipe round trip, mobile layout");
}

async function market(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "zh-CN" });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const api = context.request;
  const login = await api.post(origin + "/api/login", { data: { account: "admin", password } });
  assert.equal(login.status(), 200, "isolated workspace login");
  const { csrf_token } = await (await api.get(origin + "/api/csrf-token")).json();
  const headers = { "X-CSRF-Token": csrf_token, Origin: origin };
  async function send(method, url, data) {
    const response = await api.fetch(origin + url, { method, headers, data });
    assert.ok(response.ok(), method + " " + url + " " + response.status() + " " + (await response.text()).slice(0, 240));
    return response.json();
  }
  await send("PUT", "/api/tool-market/settings", {
    enabled: true, name: "Sleep Music QA", public_url: origin,
    login_required: false, members_publish: true, review_required: false
  });
  await send("PUT", "/api/tool-market/client", { url: origin + "/market", check_updates: false, auto_update: false });
  const archive = "bookstark-miansheng-" + manifest.version + ".zip";
  const upload = await api.post(origin + "/api/tool-packages", {
    headers, multipart: { file: { name: archive, mimeType: "application/zip", buffer: fs.readFileSync(path.join(artifacts, archive)) } }
  });
  assert.ok(upload.ok(), "package upload " + upload.status() + " " + (await upload.text()).slice(0, 240));
  const { id, package: pack } = await upload.json();
  const payload = { ...manifest, package: pack.token, entry: pack.entry };
  await send("POST", "/api/tool-publications/" + id + "?preview=1", payload);
  const release = await send("POST", "/api/tool-publications/" + id, payload);
  assert.equal(release.status, "published");
  await send("PUT", "/api/tool-installs/" + id, {
    server: origin + "/market", revision: release.revision, hash: release.metadata.hash
  });
  await page.goto(origin + "/home");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.goto(origin + "/market?status=installed");
  await page.locator('.market-card[data-tool-id="' + id + '"]').waitFor();
  const runtime = origin + "/tools/run/" + id;
  await page.goto(runtime, { waitUntil: "networkidle" });
  const frame = page.frameLocator("#marketFrameHost iframe");
  await expectText(frame.locator("#scene-name"), "窗边小雨");

  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine);
  await page.goto(runtime, { waitUntil: "domcontentloaded" });
  try {
    await expectText(page.locator("#toolRuntimeCapabilities"), /离线模式|Offline mode/);
  } catch (error) {
    console.error("Offline shell:", await page.locator("body").innerText().then(value => value.slice(0, 440)));
    throw error;
  }
  await expectText(frame.locator("#scene-name"), "窗边小雨");
  // These assets have never played or been decoded while online.
  await frame.locator('[data-scene="雷雨夜"]').click();
  await frame.locator("#play").click();
  await expectText(frame.locator("#play"), "暂停");
  await frame.locator("#scene-motion").waitFor();
  assert.equal(await frame.locator("#scene-motion").evaluate(video => video.videoWidth > 0 && !video.paused), true);
  await frame.locator("body").evaluate(async () => {
    for (let count = 0; count < 100 && !audio.layers.has("thunder"); count++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (!audio.layers.has("thunder")) throw Error("Distant thunder failed to decode offline");
  });
  await expectOutput(frame, "roof");
  await frame.locator("#favorite").click();
  await frame.locator("#recipe-name").fill("离线收藏");
  await frame.getByRole("button", { name: "保存到我的配方" }).click();
  await expectText(page.locator("#toolRuntimeCapabilities"), /待联网同步|pending sync/);
  await page.waitForFunction(async toolID => {
    const snapshot = await BookStarkMarketStore.snapshot(toolID);
    return JSON.parse(snapshot.values["miansheng-v1"] || "{}").saved?.some(item => item.mix.name === "离线收藏");
  }, id);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expectText(page.locator("#toolRuntimeCapabilities"), /离线模式|Offline mode/);
  await frame.locator("#show-recipes").click();
  try {
    await expectText(frame.locator(".saved-item h2"), "离线收藏");
  } catch (error) {
    console.error("Reload state:", await frame.locator("body").evaluate(() => ({
      offline: !navigator.onLine,
      recipesVisible: !document.getElementById("recipes").hidden,
      saved: saved.map(item => item.mix.name),
      stored: JSON.parse(localStorage.getItem("miansheng-v1") || "{}").saved?.map(item => item.mix.name),
    })).catch(() => "offline iframe unavailable"));
    throw error;
  }
  await page.screenshot({ path: path.join(artifacts, "miansheng-market-offline.png") });
  assert.deepEqual(pageErrors, []);
  await context.close();
  console.log("PASS isolated BookStark package preview, publish, install, offline cold replay, real audio and offline save");
}

(async () => {
  assert.ok(artifacts, "ARTIFACT_DIR is required");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    await standalone(browser);
    if (origin && password) await market(browser);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
