'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const template = fs.readFileSync(path.join(root, 'templates/public_calculator.html'), 'utf8');
const scriptPath = process.env.BOOKSTARK_CALCULATOR_SCRIPT || path.join(root, 'static/js/public-calculator.js');
const calculator = new vm.Script(fs.readFileSync(scriptPath, 'utf8'), {filename: scriptPath});

// Minimal DOM for the production handlers. Button keys, operand IDs and
// shifted operations come from the actual BookStark calculator form.
function open() {
  const nodes = new Map(), buttons = [], calls = {};
  const doc = {activeElement: null, getElementById: id => nodes.get(id) ?? null};
  for (const [match, tag, attrs = ''] of template.matchAll(/<(form|input|textarea|output|span|label|div|button)(\s[^<>]*)?>/g)) {
    const attr = new Map([...attrs.matchAll(/(?:^|\s)([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
    const id = attr.get('id');
    if (!id?.startsWith('publicCalculator') && tag !== 'button') continue;
    const listeners = new Map(), classes = new Set((attr.get('class') ?? '').split(/\s+/));
    const node = {
      id, value: '', textContent: '', selectionStart: 0, selectionEnd: 0,
      scrollWidth: 0, scrollHeight: 0, maxLength: Number(attr.get('maxlength') ?? 256),
      dataset: Object.fromEntries([...attr].filter(([key]) => key.startsWith('data-')).map(([key, value]) =>
        [key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), value])),
      classList: {add: key => classes.add(key), remove: key => classes.delete(key),
        contains: key => classes.has(key), toggle: (key, state) => (state ?? !classes.has(key)) ? classes.add(key) : classes.delete(key)},
      setAttribute: (key, value) => attr.set(key, String(value)),
      removeAttribute: key => attr.delete(key),
      getAttribute: key => attr.get(key) ?? null,
      hasAttribute: key => attr.has(key),
      closest: key => key === 'button' && tag === 'button' ? node : null,
      querySelectorAll: selector => buttons.filter(button => button.hasAttribute(selector.slice(1, -1))),
      addEventListener: (name, fn) => listeners.set(name, [...(listeners.get(name) ?? []), fn]),
      fire(name, event = {}) {
        const e = {target: node, detail: 1, preventDefault() { this.defaultPrevented = true; }, ...event};
        (listeners.get(name) ?? []).forEach(fn => fn(e));
        return e;
      },
      focus() { doc.activeElement = node; node.fire('focus'); },
      setSelectionRange(a, b) { node.selectionStart = a; node.selectionEnd = b; },
    };
    if (id) nodes.set(id, node);
    if (tag === 'button') buttons.push(node);
  }
  const math = Object.create(Math);
  for (const key of ['sqrt', 'cbrt', 'sin', 'cos', 'exp']) {
    math[key] = (...args) => { calls[key] = (calls[key] ?? 0) + 1; return Math[key](...args); };
  }
  calculator.runInNewContext({document: doc, window: {__: key => key}, Math: math});
  const form = nodes.get('publicCalculator');
  const shift = nodes.get('publicCalculatorShift');
  const out = nodes.get('publicCalculatorResult');
  function click(button) {
    assert.ok(button, 'Expected calculator button in the template');
    form.fire('pointerdown', {target: button});
    form.fire('click', {target: button});
  }
  function type(suffix, value) {
    const node = nodes.get('publicCalculator' + suffix);
    node.focus();
    node.value = value;
    node.setSelectionRange(value.length, value.length);
    node.fire('input');
    return node;
  }
  function run(kind, f, a = '', b = '', angle = '') {
    if (angle) click(buttons.find(button => button.dataset.calcAngle === angle));
    if (kind === 'expression') type('Expression', f);
    else {
      if (kind !== 'integral') click(shift);
      click(buttons.find(button => button.dataset.calcKey === (kind === 'sum' ? '!' : 'integral')));
      assert.equal(nodes.get('publicCalculatorOperands').dataset.operation, kind);
      type('Lower', a);
      if (kind !== 'derivative') type('Upper', b);
      type('Function', f);
    }
    assert.equal(form.fire('submit').defaultPrevented, true);
    return {output: out.textContent, error: out.classList.contains('is-error'), calls,
      invalid: [...nodes.values()].filter(node => node.hasAttribute('aria-invalid')).map(node => node.id)};
  }
  run.press = key => {
    click(buttons.find(button => button.dataset.calcKey === key));
    return nodes.get('publicCalculatorExpression').value;
  };
  run.closeOperands = () => {
    nodes.get('publicCalculatorCloseOperands').fire('click', {detail: 0});
    assert.equal(nodes.get('publicCalculatorOperands').hidden, true);
    return nodes.get('publicCalculatorExpression').value;
  };
  return run;
}
function approx(result, expected, tolerance = Math.max(1e-12, Math.abs(expected) * 1e-8)) {
  assert.equal(result.error, false, result.output);
  assert.match(result.output, /^≈ /);
  assert.ok(Math.abs(Number(result.output.slice(2)) - expected) <= tolerance,
    'expected ' + expected + ' within ' + tolerance + ', got ' + result.output);
}
function exact(result, expected) {
  assert.equal(result.error, false, result.output);
  assert.equal(result.output, String(expected));
}
function error(result, code, field = 'Function') {
  assert.equal(result.error, true, result.output);
  assert.equal(result.output, 'public.calculator_' + code);
  assert.deepEqual(result.invalid, ['publicCalculator' + field]);
}

for (const [expression, at, expected] of [
  ['x+1e8*x^3', '0', 1],
  ['3*x+5e7*x^3', '0', 3],
  ['-2*(x-1)+1e8*(x-1)^3', '1', -2],
  ['x^3', '2', 12],
  ['x^4', '0', 0],
  ['abs(x)^2.01', '0', 0],
  ['abs(x)^2.1', '0', 0],
  ['abs(x)^2.25', '0', 0],
  ['abs(x-0.1)^2.01', '0.1', 0],
  ['abs(x-0.1)^2.1', '0.1', 0],
  ['(x-1)^4', '1', 0],
  ['x*abs(x)', '0', 0],
  ['cos(x)', '0', 0],
  ['exp(-2*x^2)', '0', 0],
  ['exp(1000*x)', '0', 1000],
  ['sin(16000*pi*x)', '0', 16000*Math.PI],
  ['sin(x)', 'pi', -1],
  ['2*x+1', '1e12', 2],
  ['1e200', '1e308', 0],
]) {
  test('two-sided derivative: ' + expression + ' at ' + at, () =>
    approx(open()('derivative', expression, at, '', 'rad'), expected));
}
test('derivatives preserve the tiny resolved slope and degree mode', () => {
  approx(open()('derivative', '1e-14*x', '0'), 1e-14, 1e-22);
  approx(open()('derivative', 'abs(x)^2.1+1e-11*x', '0'), 1e-11, 1e-17);
  approx(open()('derivative', 'sin(x)', '45', '', 'deg'), Math.SQRT1_2 * Math.PI / 180);
});
for (const [expression, code] of [
  ['abs(x)', 'numeric'], ['1e-12*abs(x)', 'numeric'], ['1+1e-10*abs(x)', 'numeric'],
  ['abs(x)^2.1+1e-11*abs(x)', 'numeric'],
  ['cbrt(x)', 'numeric'], ['sin(2*pi*1e25*x+0.31)', 'numeric'], ['1e16+x', 'numeric'],
  ['sqrt(x)', 'domain'], ['1/x', 'divide_zero'], ['q', 'syntax'],
]) test('derivative declines an unsupported result: ' + expression, () => {
  const result = open()('derivative', expression, '0', '', 'rad');
  error(result, code);
  if (expression === 'cbrt(x)') assert.ok(result.calls.cbrt >= 5 && result.calls.cbrt <= 49);
  if (expression.startsWith('sin(')) assert.ok(result.calls.sin > 1 && result.calls.sin <= 49);
});
test('smooth convergence does not spend the whole budget', () => {
  const result = open()('derivative', 'exp(x)', '1');
  approx(result, Math.E);
  assert.ok(result.calls.exp <= 17, String(result.calls.exp));
});
for (const [expression, value] of [
  ['1e16*x+(1-x^2)', 1],
  ['1e16*x-(1-x^2)', -1],
  ['-1e16*x+0.125*(1-x^2)', 0.125],
  ['1e6*x+(1-x^2)', 1],
  ['x^2', 2],
]) test('inclusive compensated sum: ' + expression, () => exact(open()('sum', expression, '-1', '1'), value));
test('10000-term limit, exact visit count and inclusive endpoints', () => {
  const result = open()('sum', 'sqrt(x*x)', '0', '9999');
  exact(result, 49995000);
  assert.equal(result.calls.sqrt, 10000);
  exact(open()('sum', 'x-9007199254740991', '9007199254740991', '9007199254740991'), 0);
});
test('summation preserves invalid bounds, overflow, and domain errors', () => {
  for (const [a, b] of [['0','10000'], ['1','0'], ['0.5','2'], ['9007199254740992','9007199254740992']])
    error(open()('sum', 'x', a, b), 'sum_bounds');
  error(open()('sum', '1e308', '1', '2'), 'overflow');
  error(open()('sum', 'sqrt(x)', '-1', '1'), 'domain');
});
test('prior lexer and integral refinements still run through the same form', () => {
  exact(open()('expression', '1e−3'), 0.001);
  exact(open()('expression', '7−2'), 5);
  approx(open()('integral', 'cos(11520*x)', '0', '1', 'deg'), 0, 1e-10);
  approx(open()('integral', 'cos(64*pi*x)', '1', '0', 'rad'), 0, 1e-10);
  approx(open()('integral', 'x^2', '0', '1'), 1 / 3, 1e-10);
  error(open()('integral', 'cos(12345*pi*x+0.31)', '0', '1', 'rad'), 'numeric');
});

for (const [expression, display] of [
  ['1000000000000000+1', '1000000000000001'],
  ['-1000000000000000−1', '-1000000000000001'],
  ['9007199254740991', '9007199254740991'],
  ['−9007199254740991', '-9007199254740991'],
]) {
  test('safe-integer result is not rounded for display: ' + expression, () =>
    exact(open()('expression', expression), display));
}

test('keypad continuation still uses the unrounded answer', () => {
  const run = open();
  run('expression', '1000000000000000+1');
  const continuation = run.press('−');
  assert.equal(continuation, '1000000000000001−');
  exact(run('expression', continuation + '1000000000000000'), 1);
});

test('SHIFT-selected finite sum displays and returns the exact safe integer', () => {
  const run = open();
  exact(run('sum', '1000000000000000+x', '1', '1'), '1000000000000001');
  assert.equal(run.closeOperands(), '1000000000000001');
  exact(run('expression', run.press('−') + '1000000000000000'), 1);
  exact(open()('sum', '-9007199254740991+x', '0', '0'), '-9007199254740991');
});

test('fraction, small exponent, very large number and zero formatting retain their old behavior', () => {
  for (const [expression, display] of [
    ['0.1+0.2', '0.3'], ['999999999999999', '999999999999999'],
    ['1e-17', '1e-17'], ['1e22', '1e+22'], ['−0', '0'],
  ]) exact(open()('expression', expression), display);
  error(open()('expression', '1e308*10'), 'overflow', 'Expression');
  error(open()('expression', '1÷0'), 'divide_zero', 'Expression');
});

test('large integral and derivative stay approximate with the same rounding', () => {
  const area = open()('integral', '1000000000000001', '0', '1');
  const slope = open()('derivative', '1000000000000001*x', '0');
  assert.equal(area.error, false); assert.equal(slope.error, false);
  assert.equal(area.output, '≈ 1000000000000000');
  assert.equal(slope.output, '≈ 1000000000000000');
});
