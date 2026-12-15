'use strict';
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const assert = require('node:assert/strict');

const source = readFileSync(require.resolve('../../static/js/local-conflict.js'), 'utf8');
class Element {
  constructor(name, doc) {
    this.name = name;
    this.ownerDocument = doc;
    this.parentNode = null;
    this.children = [];
    this.attributes = {};
    this.style = {};
    this.dataset = {};
    this.value = '';
  }
  append(element) { this.children.push(element); element.parentNode = this; }
  replaceChildren() { for (const el of this.children) el.parentNode = null; this.children = []; }
  setAttribute(name, value) { this.attributes[name] = value; }
  set textContent(value) { this.value = value; this.replaceChildren(); }
  get textContent() { return this.value + this.children.map(c => c.textContent).join(''); }
  set innerHTML(_) { throw Error('Do not interpret note contents as markup'); }
  findAll(kind) { return [this, ...this.children.flatMap(c => c.findAll(kind))].filter(e => e.name === kind); }
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((success, failure) => {resolve = success; reject = failure;});
  return {promise, resolve, reject};
}
function setup() {
  const global = {navigator:{onLine:true}};
  vm.runInNewContext(source, global);
  const doc = {createElement(name) { return new Element(name, doc); }};
  const host = doc.createElement('div');
  const copy = {member_id:1, key:'new', blog_id:4, version:1, blog_content:'<img src="foo">\n副本'};
  const original = {member_id:1, key:'old', blog_id:7, version:6, blog_content:'标题\n旧正文'};
  const render = opts => global.BookStarkConflict.render(host, opts);
  const button = name => host.findAll('button').find(b => b.dataset.choice === name);
  const status = () => host.findAll('p').find(p => p.attributes.role === 'status');
  return {copy, original, host, render, button, status, navigator:global.navigator};
}

test('literal, keyboard-accessible comparison; explicit selection only; no delete', async () => {
  for (const action of ['both', 'original', 'copy']) {
    const {copy, original, host, render, button, status} = setup();
    const seen = [];
    render({copy, original, choose:async value => {seen.push(value);}});
    assert.equal(host.hidden, false);
    assert.deepEqual(seen, []);
    assert.deepEqual(host.findAll('button').map(b => b.dataset.choice), ['both', 'original', 'copy']);
    assert(host.findAll('button').every(b => b.type === 'button'));
    assert.equal(status().attributes['aria-live'], 'polite');
    assert.equal(status().attributes['aria-atomic'], 'true');
    assert.equal(host.findAll('img').length, 0);
    const texts = host.findAll('div').filter(n => n.attributes.role === 'region');
    assert(texts.every(e => e.tabIndex === 0));
    assert.deepEqual(texts.map(t => t.textContent), [original.blog_content, copy.blog_content]);
    await button(action).onclick();
    await button('both').onclick();
    assert.deepEqual(seen, [action]);
    assert.equal(status().dataset.state, 'done');
    assert(host.findAll('button').every(b => b.disabled));
  }
});

test('same-revision repaint keeps pending guard; errors retain both notes and no private error payload', async () => {
  const {copy, original, host, render, button, status} = setup();
  const {promise, reject} = deferred();
  let count = 0;
  const choose = () => { count++; return promise; };
  render({copy,original,choose});
  const pending = button('copy').onclick();
  assert.equal(status().dataset.state, 'busy');
  render({copy:{...copy},original:{...original},choose});
  assert(host.findAll('button').every(b => b.disabled));
  await button('original').onclick();
  assert.equal(count, 1);
  reject(Object.assign(new Error('secret-note-version-conflict'),{status:409}));
  await pending;
  assert.equal(status().dataset.state, 'error');
  assert.doesNotMatch(host.textContent, /secret-note/);
  assert.match(status().textContent, /版本/);
  assert(host.textContent.includes(copy.blog_content) && host.textContent.includes(original.blog_content));
  assert(host.findAll('button').every(b => !b.disabled));
  for (const failed of [false, {ok:false}]) {
    render({copy,original,choose:async () => failed});
    await button('copy').onclick();
    assert.equal(status().dataset.state, 'error');
  }
});

test('offline replacement not attempted, non-destructive actions remain available', async () => {
  const {copy, original, render, button, status, navigator} = setup();
  const calls = [];
  navigator.onLine = false;
  render({copy, original, choose:async value => calls.push(value)});
  await button('copy').onclick();
  assert.equal(status().dataset.state, 'error');
  assert.deepEqual(calls, []);
  await button('both').onclick();
  assert.deepEqual(calls, ['both']);
});

test('switch/lock drops old content, invalid pair never shown, late completion cannot change new UI', async () => {
  const {copy, original, render, host, button, status} = setup();
  const {promise, resolve} = deferred();
  let oldCalls = 0;
  const choose = () => { oldCalls++; return promise; };
  render({copy, original, choose});
  const previous = button('both');
  const pending = previous.onclick();
  render();
  assert.equal(host.hidden, true);
  assert.equal(host.textContent, '');
  render({copy,original:{...original,member_id:2},choose});
  assert.equal(host.textContent, '');
  render({copy,original:{...copy},choose});
  assert.equal(host.textContent, '');
  render({copy:{...copy,member_id:2,blog_content:'newer'}, original:{...original,member_id:2,blog_content:'new'}, choose});
  const text = host.textContent;
  assert(!text.includes(copy.blog_content));
  resolve(); await pending;
  await previous.onclick();
  assert.equal(oldCalls, 1);
  assert.equal(host.textContent, text);
  assert.equal(status().textContent, '');
  assert(!button('copy').disabled);
  const detached = button('copy');
  host.replaceChildren();
  await detached.onclick();
  assert.equal(oldCalls, 1);
});
