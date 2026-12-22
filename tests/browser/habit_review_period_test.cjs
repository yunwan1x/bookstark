const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const root = require('./repo-root.cjs');

const app = process.env.BOOKSTARK_HABIT_APP_HTML || root + '/tools/habit-practice/index.html';
const source = fs.readFileSync(app, 'utf8').split('<script>')[1].split('</script>')[0];
const day = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000;
const end = day(2026, 12, 22);
const storageKey = 'habit-lab-v1';

class Element {
  dataset = {};
  events = new Map();
  value = '';
  elements = {
    status: { addEventListener() {} },
    reason: {},
    ease: { value: '' },
    experiment: { value: '' }
  };
  addEventListener(type, fn) { this.events.set(type, fn); }
  dispatch(type) { this.events.get(type)({ currentTarget: this, preventDefault() {} }); }
  setAttribute() {}
  append() {}
  replaceChildren() {}
  querySelectorAll() { return []; }
  focus() {}
}
function setup() {
  let now = Date.UTC(2026, 11, 22, 23, 59);
  const elements = new Map();
  const $ = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const data = new Map([[storageKey, JSON.stringify({
    plan: { start: end - 6, cue: '晚饭后', action: '看两页书' },
    logs: {}, reviews: {}
  })]]);
  class DateAt extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    getFullYear() { return this.getUTCFullYear(); }
    getMonth() { return this.getUTCMonth(); }
    getDate() { return this.getUTCDate(); }
  }
  class FormData {
    constructor(form) {
      return Object.entries(form.elements).filter(([, value]) => !value.disabled).map(([id, value]) => [id, value.value]);
    }
  }
  vm.runInNewContext(source, {
    Date: DateAt, FormData,
    document: { getElementById: $, createElement: () => new Element(), querySelectorAll: () => [] },
    localStorage: { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) }
  }, { filename: app });
  return {
    $,
    afterMidnight() { now += 120000; },
    write(ease, experiment) {
      const form = $('review-form');
      form.elements.ease.value = ease;
      if (experiment !== undefined) form.elements.experiment.value = experiment;
    },
    save() { $('review-form').dispatch('submit'); },
    reviews() { return JSON.parse(data.get(storageKey)).reviews; }
  };
}

test('ordinary review writes to this week and appears as an upcoming adjustment', () => {
  const t = setup();
  t.write('4', '晚饭后把书放桌上');
  t.save();
  assert.deepEqual(t.reviews(), { [end]: { ease: '4', experiment: '晚饭后把书放桌上' } });
  assert.match(t.$('compare').textContent, /下周/);
  assert.equal(t.$('today-adjustment').hidden, true);
  assert.equal(t.$('adjustment-text').textContent, '晚饭后把书放桌上');
});

test('a form left open across midnight saves against the displayed week and applies next week', () => {
  const t = setup();
  assert.equal(t.$('review-range').textContent, '12月16日 – 12月22日');
  t.write('4', '晚饭后把书放桌上');
  t.afterMidnight();
  t.save();
  assert.deepEqual(t.reviews(), { [end]: { ease: '4', experiment: '晚饭后把书放桌上' } });
  assert.equal(t.$('review-range').textContent, '12月23日 – 12月29日');
  assert.equal(t.$('today-adjustment').hidden, false);
  assert.match(t.$('today-adjustment').textContent, /晚饭后把书放桌上/);
  assert.match(t.$('compare').textContent, /这周/);
  assert.equal(t.$('review-form').elements.experiment.value, '');

  t.write('3', '把书放到餐桌旁');
  t.save();
  assert.deepEqual(t.reviews()[end + 7], { ease: '3', experiment: '把书放到餐桌旁' });
  assert.match(t.$('compare').textContent, /下周/);
});

test('updating a previous week preserves the read-only adjustment', () => {
  const t = setup();
  t.write('2', '保留旧调整');
  t.save();
  t.afterMidnight();
  t.$('done').dispatch('click');
  t.$('prev').dispatch('click');
  assert.equal(t.$('review-range').textContent, '12月16日 – 12月22日');
  assert.equal(t.$('review-form').elements.experiment.disabled, true);
  t.write('5');
  t.save();
  assert.deepEqual(t.reviews(), { [end]: { ease: '5', experiment: '保留旧调整' } });
  assert.equal(t.$('compare').textContent, '已保存复盘。');
});
