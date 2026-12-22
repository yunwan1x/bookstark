const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const root = require('./repo-root.cjs');

const app = process.env.BOOKSTARK_RADIO_APP_JS || root + '/tools/radio/web/app.js';
const source = fs.readFileSync(app, 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

class Element {
  children = [];
  dataset = {};
  style = {};
  classList = { add() {}, remove() {}, toggle() {} };
  attributes = new Map();
  events = new Map();
  nested = new Map();
  value = '';
  volume = 1;
  src = '';
  paused = true;

  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() { return (this.text || '') + this.children.map(child => child.textContent ?? child).join(''); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); if (name === 'src') this.src = ''; }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; this.text = ''; }
  querySelector(selector) {
    if (!this.nested.has(selector)) this.nested.set(selector, new Element());
    return this.nested.get(selector);
  }
  addEventListener(type, fn, options) { this.events.set(type, { fn, options }); }
  click() { if (!this.disabled) return this.onclick?.({ currentTarget: this }); }
  input(value) { this.value = String(value); this.oninput({ target: this }); }
  pause() { this.paused = true; }
  async play() {
    this.paused = false;
    const handler = this.events.get('playing');
    if (handler && !handler.options?.signal?.aborted) {
      if (handler.options?.once) this.events.delete('playing');
      handler.fn();
    }
  }
  load() {}
  focus() {}
  remove() {}
  close() { this.open = false; }
  showModal() { this.open = true; }
  getContext() { return { clearRect() {}, fillRect() {} }; }
}

function clock() {
  let time = 0;
  let id = 0;
  const timers = new Map();
  function add(fn, duration, interval = false) {
    timers.set(++id, { fn, duration, interval, at: time + duration });
    return id;
  }
  function advance(ms) {
    const end = time + ms;
    while (true) {
      const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [key, value] = next;
      time = value.at;
      if (value.interval) value.at += value.duration;
      else timers.delete(key);
      value.fn();
    }
    time = end;
  }
  return {
    advance,
    Date: class extends Date { static now() { return time; } },
    setTimeout: add,
    clearTimeout: id => timers.delete(id),
    setInterval: (fn, ms) => add(fn, ms, true),
    clearInterval: id => timers.delete(id)
  };
}

const station = (name, idx = 0) => ({
  id: name + '-' + idx, name, source: 'chinese', country: 'CN', genre: '测试',
  streamUrl: 'https://audio.invalid/sample.mp3', streams: ['https://audio.invalid/sample.mp3']
});
function setup() {
  const req = [];
  const elements = new Map();
  const $ = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const global = $('tab-global');
  global.dataset.view = 'global';
  const chinese = $('tab-chinese');
  chinese.dataset.view = 'chinese';
  const off = $('sleep-off');
  off.dataset.mins = '0';
  const sleep = $('sleep-15');
  sleep.dataset.mins = '15';
  const store = new Map();
  const mockStation = station('样本电台');
  const radioSources = {
    CNR_EVERGREEN: [mockStation, mockStation, mockStation],
    LANGUAGE_EVERGREEN: [],
    FALLBACK_COUNTRIES: [],
    fetchGlobalCountries: async () => ({ countries: [] }),
    fetchChineseLive: async () => [mockStation],
    fetchSomaFM: async () => ({ stations: [] }),
    fetchCurated: async () => ({ stations: [] }),
    fetchLanguageLearning: async () => ({ stations: [] }),
    searchGlobalRadio(options, signal) {
      // Simulate a transport that can still settle even after abort().
      return new Promise((resolve, reject) => req.push({
        options, signal, reject,
        resolve(name, count = 1) {
          resolve({ stations: Array.from({length: count}, (_, i) => station(name, i)), mirror: name, latencyMs: 1 });
        }
      }));
    }
  };
  const time = clock();
  const document = {
    getElementById: $,
    createElement: () => new Element(),
    addEventListener() {},
    querySelectorAll(selectors) {
      if (selectors.includes('#rail-sources .rail-item')) return [global, chinese];
      if (selectors === '#sleep-pills .seg-btn') return [off, sleep];
      return [];
    }
  };
  vm.runInNewContext(source, {
    document, window: { RadioSources: radioSources, dispatchEvent() {} },
    URL, Event, AbortController, AbortSignal, performance, requestAnimationFrame: () => 1, ...time,
    localStorage: { getItem: key => store.get(key) || null, setItem: (k, v) => store.set(k, v) }
  }, { filename: app });
  return {
    $, req, store, global, chinese, sleep, off, advance: time.advance,
    grid() { return $('station-grid').textContent; },
    volume(expected, muted = false) {
      for (const id of ['audio-cors', 'audio-direct']) {
        assert.ok(Math.abs($(id).volume - expected) < 1e-9, id + ': ' + $(id).volume);
        assert.equal($(id).muted, muted);
      }
    }
  };
}

test('typing invalidates a pending request immediately, before the new debounce expires', async () => {
  const t = setup();
  t.global.click();
  t.$('search-input').input('Jazz');
  t.req[0].resolve('STALE');
  await flush();
  assert.doesNotMatch(t.grid(), /STALE/);
  assert.match(t.grid(), /正在连接/);
  assert.equal(t.$('m-search-input').value, 'Jazz');
  t.advance(279);
  assert.equal(t.req.length, 1);
  t.advance(1);
  assert.equal(t.req[1].options.query, 'Jazz');
  assert.equal(t.req[1].options.offset, 0);
  t.req[1].resolve('Jazz');
  await flush();
  assert.match(t.grid(), /Jazz/);
});

test('stale page rejection cannot release or contaminate a newer query, and its next page appends once', async () => {
  const t = setup();
  t.global.click();
  t.req[0].resolve('First', 50);
  await flush();
  t.$('btn-load-more').click();
  assert.equal(t.req[1].options.offset, 50);
  t.$('search-input').input('Piano');
  t.advance(280);
  assert.equal(t.req[2].options.query, 'Piano');
  t.req[1].reject(new Error('old page failed'));
  await flush();
  assert.match(t.grid(), /正在连接/);
  assert.equal(t.$('btn-load-more').disabled, true);
  t.req[2].resolve('Piano', 48);
  await flush();
  assert.doesNotMatch(t.grid(), /First|old page failed/);
  assert.equal(t.$('btn-load-more').disabled, false);
  t.$('btn-load-more').click();
  t.$('btn-load-more').click();
  assert.equal(t.req.length, 4);
  assert.equal(t.req[3].options.offset, 48);
  assert.equal(t.req[3].options.query, 'Piano');
  t.req[3].resolve('MorePiano', 1);
  await flush();
  assert.match(t.grid(), /Piano/);
  assert.match(t.grid(), /MorePiano/);
  assert.equal(t.$('load-more-wrap').hidden, true);
});

test('clearing on mobile wins over late results; returning to the tab keeps a valid empty result', async () => {
  const t = setup();
  t.global.click();
  t.$('search-input').input('Alpha');
  t.advance(280);
  t.$('m-search-input').input('');
  t.advance(280);
  assert.equal(t.$('search-input').value, '');
  assert.equal(t.req[2].options.query, '');
  assert.equal(t.req[2].options.offset, 0);
  t.req[2].resolve('EmptyList', 0);
  t.req[1].resolve('Alpha');
  t.req[0].resolve('Stale');
  await flush();
  assert.match(t.grid(), /没有找到匹配的电台/);
  t.chinese.click();
  t.global.click();
  assert.equal(t.req.length, 3);
  assert.match(t.grid(), /没有找到匹配的电台/);
});

test('filter changes supersede debounce and a current failure shows a usable retry', async () => {
  const t = setup();
  t.global.click();
  t.$('search-input').input('News');
  t.$('filter-lang').onchange({ target: { value: 'en' } });
  t.advance(300);
  assert.equal(t.req.length, 2);
  assert.equal(t.req[1].options.query, 'News');
  assert.equal(t.req[1].options.language, 'en');
  t.req[1].reject(new Error('latest-network-error'));
  t.req[0].resolve('STALE');
  await flush();
  assert.match(t.grid(), /latest-network-error/);
  t.$('btn-refresh-source').click();
  assert.equal(t.req.length, 3);
  assert.equal(t.req[2].options.offset, 0);
  t.req[2].resolve('NewsEn');
  await flush();
  assert.match(t.grid(), /NewsEn/);
});

test('cancel restores both real volume settings to the latest slider target, without persisting the fade', async () => {
  const t = setup();
  t.$('btn-play').click();
  await flush();
  assert.equal(t.$('audio-direct').paused, false);
  t.$('volume-slider').input(0.8);
  t.sleep.click();
  t.advance(885000);
  t.volume(0.4);
  assert.equal(t.$('volume-slider').value, '0.8');
  t.$('focus-volume-slider').input(0.3);
  t.volume(0.15);
  t.advance(1000);
  t.volume(0.14);
  t.off.click();
  t.volume(0.3);
  t.advance(25000);
  t.volume(0.3);
  assert.equal(t.$('audio-direct').paused, false);
  assert.equal(JSON.parse(t.store.get('bs_radio_state_v1')).prefs.volume, 0.3);
});

test('disable fade, reschedule, mute, and normal expiry all respect current target volume', async () => {
  const t = setup();
  t.$('btn-play').click();
  await flush();
  t.$('volume-slider').input(0.6);
  t.sleep.click();
  t.advance(885000);
  t.volume(0.3);
  t.$('pref-fadeout').onchange({ target: { checked: false } });
  t.volume(0.6);
  t.$('pref-fadeout').onchange({ target: { checked: true } });
  t.volume(0.3);
  t.$('btn-mute').click();
  t.volume(0.3, true);
  t.sleep.click();
  t.volume(0.6, true);
  t.$('btn-mute').click();
  t.$('volume-slider').input(0.7);
  t.advance(900000);
  t.volume(0.7);
  assert.equal(t.$('audio-direct').paused, true);
});
