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
  const selectAngle = angle => click(buttons.find(button => button.dataset.calcAngle === angle));
  function submit() {
    assert.equal(form.fire('submit').defaultPrevented, true);
    return {output: out.textContent, error: out.classList.contains('is-error'), calls,
      invalid: [...nodes.values()].filter(node => node.hasAttribute('aria-invalid')).map(node => node.id)};
  }
  function run(kind, f, a = '', b = '', angle = '') {
    if (angle) selectAngle(angle);
    if (kind === 'expression') type('Expression', f);
    else {
      if (kind !== 'integral') click(shift);
      click(buttons.find(button => button.dataset.calcKey === (kind === 'sum' ? '!' : 'integral')));
      assert.equal(nodes.get('publicCalculatorOperands').dataset.operation, kind);
      type('Lower', a);
      if (kind !== 'derivative') type('Upper', b);
      type('Function', f);
    }
    return submit();
  }
  run.angle = selectAngle;
  run.submit = submit;
  run.shift = () => click(shift);
  run.type = (value, start, end = start) => {
    const node = type('Expression', value);
    if (start !== undefined) node.setSelectionRange(start, end);
    return node;
  };
  run.physical = value => {
    const input = nodes.get('publicCalculatorExpression');
    if (doc.activeElement !== input) return false;
    const event = input.fire('beforeinput', {inputType: 'insertText', data: value});
    if (event.defaultPrevented) return false;
    const [start, end] = [input.selectionStart, input.selectionEnd];
    input.value = input.value.slice(0, start) + value + input.value.slice(end);
    input.setSelectionRange(start + value.length, start + value.length);
    input.fire('input');
    return input.value;
  };
  run.activate = (key, pointerType) => {
    const button = buttons.find(option => key === '=' ? option.getAttribute('type') === 'submit' : option.dataset.calcKey === key);
    assert.ok(button);
    if (pointerType) {
      const event = form.fire('pointerdown', {target: button, pointerType, button: 0});
      if (!event.defaultPrevented) button.focus(); // native focus default, not a browser screenshot test
    } else button.focus();
    form.fire('click', {target: button, detail: pointerType ? 1 : 0});
    return key === '=' ? submit() : nodes.get('publicCalculatorExpression').value;
  };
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
  ['1e16+x', '0', 1],
  ['100000+3*x', '0', 3],
  ['x^3-3*x+2', '1', 0],
  ['x^4+x^3-3*x^2-x+2', '1', 0],
  ['(x-1)^2*(x^2+3*x+2)', '1', 0],
  ['ln(x)', '0.0001', 10000],
  ['sqrt(x)', '0.0001', 50],
  ['sqrt(1-x^2)', '0.9999', -70.70537470730655],
  ['x*exp(-1e14*x^2)', '0', 1],
  ['exp(-1000000*x*x)', '0', 0],
  ['exp(-1e8*(x-0.6)^2)', '0.6', 0],
  ['exp(-4*x*x)', '0.5', -4/Math.E],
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
  ['cbrt(x)', 'numeric'], ['sin(2*pi*1e25*x+0.31)', 'numeric'], ['1e16+abs(x)', 'numeric'],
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
    error(open()('sum', 'x', a, b), 'sum_bounds', ['0.5','9007199254740992'].includes(a) ? 'Lower' : 'Upper');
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

function finiteTrig(expression, expected, angle = 'rad') {
  const result = open()('expression', expression, '', '', angle);
  assert.equal(result.error, false, expression + ': ' + result.output);
  const actual = Number(result.output);
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= Math.abs(expected) * 6e-15,
    expression + ': expected ' + expected + ', got ' + result.output);
}

test('large numeric radians use full native argument reduction, never a rounded axis index', () => {
  for (const x of [1e16, -1e16, 100000000000171, -100000000000171, Number.MAX_SAFE_INTEGER]) {
    for (const f of ['sin', 'cos', 'tan']) finiteTrig(f + '(' + x + ')', Math[f](x));
  }
});

test('decimal inputs and near-axis offsets stay numeric, even at the rounded binary value of π/2', () => {
  for (const x of [1.5707963267948963, 1.5707963267948966, 1.5707963267948968, -1.5707963267948966])
    finiteTrig('tan(' + x + ')', Math.tan(x));
  finiteTrig('tan(pi/2+1e-12)', Math.tan(Math.PI / 2 + 1e-12));
  finiteTrig('tan(pi/2-1e-12)', Math.tan(Math.PI / 2 - 1e-12));
  finiteTrig('sin(2*pi+0.125)', Math.sin(2*Math.PI + 0.125));
});

test('explicit π quarter turns and common inverse-angle constructions keep exact axes and poles', () => {
  for (const [expression, out] of [
    ['sin(pi)',0], ['cos(2π)',1], ['cos(-3*pi/2)',0], ['sin((π/2)*3)',-1],
    ['cos(π/3+π/6)',0], ['sin(0.5π)',1], ['sin(9007199254740991*pi)',0],
    ['sin(0)',0], ['cos(0)',1], ['tan(0)',0],
  ]) exact(open()('expression', expression, '', '', 'rad'), out);
  for (const arg of ['pi/2','-3π/2','π/3+π/6','(3-2)*π/2','9007199254740991*π/2','asin(1)','acos(0)','2*atan(1)'])
    error(open()('expression', 'tan('+arg+')', '', '', 'rad'), 'domain', 'Expression');
});

test('an unrelated π token, near-pole numeric values and arithmetic cancellation do not certify an axis', () => {
  finiteTrig('tan(100000000000171+pi-pi)', Math.tan((100000000000171+Math.PI)-Math.PI));
  finiteTrig('tan(pi/2+1e-18)', Math.tan(Math.PI/2 + 1e-18));
  finiteTrig('tan(1.5707963267948966+0*pi)', Math.tan(1.5707963267948966));
  finiteTrig('tan(pi/2+sin(1))', Math.tan(Math.PI/2 + Math.sin(1)));
});

test('degree mode distinguishes exact multiples of 90 from nearby numeric angles', () => {
  for (const [expression,out] of [['sin(90)',1],['cos(-270)',0],['cos(180)',-1],['tan(-180)',0]])
    exact(open()('expression', expression, '', '', 'deg'), out);
  error(open()('expression', 'tan(270)', '', '', 'deg'), 'domain', 'Expression');
  for (const x of [89.99999999999999, 90.00000000000001]) {
    const small = (x - 90) * Math.PI / 180;
    finiteTrig('sin('+x+')', Math.cos(small), 'deg');
    finiteTrig('tan('+x+')', -1/Math.tan(small), 'deg');
  }
  for (const f of ['sin','tan'])
    finiteTrig(f+'(100000000000000000)', Math[f](1e17%360*(Math.PI/180)), 'deg');
});
test('exact quarter turns survive the public keyboard operators', () => {
  for (const arg of [
    'π*50%', 'π*(2⁻¹)', '(π/2)^1', 'π*√1/2', 'π/(2!)', 'π*√4/4', '(π²/π)/2', 'π*(9 mod 8)/2',
    'π*(3ⁿ√8)/4', 'π*(∛8)/4', 'π*abs(-2)/4', 'π*(4^(1/2))/4', 'π*0.1*5', 'π*4.5035996273704955e15',
  ]) {
    error(open()('expression', 'tan('+arg+')', '', '', 'rad'), 'domain', 'Expression');
    exact(open()('expression', 'cos('+arg+')', '', '', 'rad'), 0);
  }
  exact(open()('expression', 'sin(pi^1)', '', '', 'rad'), 0);
});

test('decimal spellings rounded onto a rational coefficient are not symbolic proof', () => {
  for (const raw of ['0.50000000000000001','0.49999999999999999','0.500000000000000000000000001'])
    finiteTrig('tan(π*'+raw+')', Math.tan(Math.PI * Number(raw)));
  finiteTrig('tan(π*(0.5+1e-400))', Math.tan(Math.PI * 0.5));
  finiteTrig('sin(π*9007199254740991.1)', Math.sin(Math.PI * Number('9007199254740991.1')));
  finiteTrig('tan(π*sqrt(2)/2)', Math.tan(Math.PI * Math.sqrt(2)/2));
});

function fromKeys(keys, expression) {
  const run = open();
  run.angle('rad');
  let value;
  for (const key of keys) value = run.press(key);
  assert.equal(value, expression);
  return run.submit();
}
const radian = expression => open()('expression', expression, '', '', 'rad');

test('a provable log10 axis stays exact through the original calculator buttons', () => {
  const keys = ['π','×','log(','1','0',')','÷','2',')'];
  error(fromKeys(['tan(', ...keys], 'tan(π×log(10)÷2)'), 'domain', 'Expression');
  exact(fromKeys(['cos(', ...keys], 'cos(π×log(10)÷2)'), 0);
});

test('zero exponent of an already valid nonrational base stays exact on the original buttons', () => {
  const keys = ['π','×','sin(','1',')','^','0','÷','2',')'];
  error(fromKeys(['tan(', ...keys], 'tan(π×sin(1)^0÷2)'), 'domain', 'Expression');
  exact(fromKeys(['cos(', ...keys], 'cos(π×sin(1)^0÷2)'), 0);
});

test('provable zero exponent needs no approximate base certificate and keeps original zero-to-zero behavior', () => {
  for (const base of ['e', '(-e)', 'sqrt(2)', '(e+1)', '0']) {
    error(radian('tan(π*'+base+'^0/2)'), 'domain', 'Expression');
    exact(radian('cos(π*'+base+'^0/2)'), 0);
  }
  exact(radian('0^0'), 1);
  error(radian('tan(π*e^(2-2)/2)'), 'domain', 'Expression');
  error(open()('sum', 'tan(π*x^0/2)', '0', '1', 'rad'), 'domain');
});

test('exact powers of ten and Euler input derive only the documented identities', () => {
  for (const angle of ['π*log(10.0000)/2', 'π*log(100)/4', 'π*log(1/10)/2', 'π*log(0.01)/4',
    'π*log(10^3)/6', 'π*ln((e))/2', 'π*exp(0)/2']) {
    error(radian('tan('+angle+')'), 'domain', 'Expression');
    exact(radian('cos('+angle+')'), 0);
  }
  exact(radian('sin(log(1))'), 0);
  finiteTrig('tan(π*log(9)/2)', Math.tan(Math.PI*Math.log10(9)/2));
  finiteTrig('sin(e)', Math.sin(Math.E));
  finiteTrig('tan(π*(e/e)/2)', Math.tan(Math.PI/2));
  finiteTrig('tan(π*log(10^16)/32)', Math.tan(Math.PI * Math.log10(10 ** 16) / 32));
});

test('near-ten, decimal Euler and exponents only rounded to zero or one never certify a pole', () => {
  const almostTen = '10.00000000000000001';
  assert.equal(Number(almostTen), 10);
  finiteTrig('tan(π*log('+almostTen+')/2)', Math.tan(Math.PI*Math.log10(Number(almostTen))/2));
  finiteTrig('tan(π*ln(2.718281828459045)/2)', Math.tan(Math.PI*Math.log(Math.E)/2));
  for (const raw of ['1e-17','1e−17','1e-400']) {
    const n = Number(raw.replace('−','-'));
    assert.equal(Math.sin(1)**n, 1);
    finiteTrig('tan(π*sin(1)^'+raw+'/2)', Math.tan(Math.PI*(Math.sin(1)**n)/2));
    finiteTrig('tan(π*e^'+raw+'/2)', Math.tan(Math.PI*(Math.E**n)/2));
  }
});

test('zero exponent cannot hide invalid or overflowing base input', () => {
  error(radian('tan(π*(1/0)^0/2)'), 'divide_zero', 'Expression');
  error(radian('cos(π*(1e400)^0/2)'), 'overflow', 'Expression');
  error(radian('cos(π*sqrt(-1)^0/2)'), 'domain', 'Expression');
  error(radian('cos(π*log(-10)/2)'), 'domain', 'Expression');
});


test('continued operations use the whole previous negative answer, not a fresh unary sign', () => {
  for (const [op, rest, outcome] of [['²','','9'], ['^','2','9'], ['!','','domain']]) {
    const run = open();
    exact(run('expression', '1-4'), -3);
    assert.equal(run.physical(op), '(-3)' + op);
    if (rest) assert.equal(run.physical(rest), '(-3)' + op + rest);
    if (outcome === 'domain') error(run.submit(), 'domain', 'Expression');
    else exact(run.submit(), outcome);
  }
  const root = open();
  exact(root('expression', '1-3'), -2);
  root.shift();
  assert.equal(root.press('^'), '(-2)ⁿ√');
  root.press('9');
  exact(root.submit(), '0.333333333333333');
  exact(open()('expression', '-3²'), -9);
  exact(open()('expression', '-3!'), -6);
});

test('factorials use a certified decimal-arithmetic integer, including keypad continuation', () => {
  const run = open();
  exact(run('expression', '0.14×100'), 14);
  assert.equal(run.press('!'), '14!');
  exact(run.submit(), 87178291200);
  exact(open()('expression', '(0.14×100)!'), 87178291200);
  error(open()('expression', '(14+1e-12)!'), 'domain', 'Expression');
  error(open()('expression', '(0.14000000000001×100)!'), 'domain', 'Expression');
  error(open()('expression', '(171+0)!'), 'overflow', 'Expression');
  error(open()('expression', '(-3+0)!'), 'domain', 'Expression');
});

test('prefix roots consume an adjacent signed atom without taking the next operator', () => {
  const run = open();
  run.shift();
  assert.equal(run.press('√'), '∛');
  assert.equal(run.press('−'), '∛−');
  assert.equal(run.press('8'), '∛−8');
  exact(run.submit(), -2);
  for (const [input, result] of [['∛-27',-3],['∛−1',-1],['√+9×2',6],['∛−8²',4],['∛(−8)',-2],['(-2)ⁿ√9','0.333333333333333']])
    exact(open()('expression', input), result);
  error(open()('expression', '√−9'), 'domain', 'Expression');
  error(open()('expression', '∛−'), 'syntax', 'Expression');
});

test('mouse keypad and submit keep desktop physical input, without hijacking touch or keyboard activation', () => {
  const run = open();
  run.type('2');
  assert.equal(run.activate('+', 'mouse'), '2+');
  assert.equal(run.physical('3'), '2+3');
  exact(run.activate('=', 'mouse'), 5);
  assert.equal(run.physical('7'), '7');
  run.type('1234', 1, 3);
  assert.equal(run.activate('8', 'mouse'), '184');
  assert.equal(run.physical('9'), '1894');
  for (const pointerType of ['touch', undefined]) {
    const other = open();
    other.type('2');
    assert.equal(other.activate('+', pointerType), '2+');
    assert.equal(other.physical('3'), false);
  }
});


test('forward inverse-trig composition keeps the checked input; offsets and reverse composition keep their principal meaning', () => {
  for (const angle of ['deg','rad']) {
    const inMode = expression => open()('expression', expression, '', '', angle);
    for (const [name, value] of [['tan(atan(1e17))',1e17], ['tan((atan(-1e100)))',-1e100],
      ['cos(acos(-1e-20))',-1e-20], ['sin(sin⁻¹(1e-280))',1e-280], ['cos(cos⁻¹(0.125))',0.125]])
      exact(inMode(name), value);
    error(inMode('sin(asin(2))'), 'domain', 'Expression');
    error(inMode('cos(acos(-2))'), 'domain', 'Expression');
    error(inMode('tan(atan(1/0))'), 'divide_zero', 'Expression');
  }
  finiteTrig('atan(tan(3π/4))', -Math.PI/4);
  finiteTrig('sin(asin(0.5)+0.1)', Math.sin(Math.asin(0.5)+0.1));
  finiteTrig('cos(2*acos(0.5))', Math.cos(2*Math.acos(0.5)));
  finiteTrig('tan(atan(1e17)+0.1)', Math.tan(Math.atan(1e17)+0.1));
});

test('bounded rational and radical inverse-trig certificates give exact ordinary angle axes', () => {
  for (const inside of ['asin(0.5)+π/3', 'acos(1/2)+π/6', 'acos(√2/2)*2', 'atan(√3)+π/6',
    '2asin(√(1/2))', 'asin(√3/2)+π/6', 'atan(1/√3)+π/3', 'atan((3^(-1/2)))+π/3',
    'asin(−√3/2)-π/6', 'acos(-0.5)-π/6']) {
    exact(radian('cos('+inside+')'), 0);
    error(radian('tan('+inside+')'), 'domain', 'Expression');
  }
  const raw='0.50000000000000001';
  finiteTrig('tan(asin('+raw+')+π/3)',Math.tan(Math.asin(Number(raw))+Math.PI/3));
  finiteTrig('tan(acos(sqrt(2.00000000000000001)/2)*2)',Math.tan(Math.acos(Math.sqrt(Number('2.00000000000000001'))/2)*2));
  exact(open()('expression', '(asin(0.5)+60)!', '', '', 'deg'), Number((function fact(n){let v=1; while(n>1)v*=n--; return v;})(90)).toPrecision(15) * 1);
  error(open()('expression', 'sin(π/2)!', '', '', 'deg'), 'domain', 'Expression');
});


test('only proved rational operands correct divide-by-zero, root domain, and remainders', () => {
  error(radian('1/(0.1+0.2-0.3)'), 'divide_zero', 'Expression');
  error(radian('(0.1+0.2-0.3)⁻¹'), 'divide_zero', 'Expression');
  exact(radian('sqrt(0.3-0.2-0.1)'), 0);
  exact(radian('√(0.1+0.2-0.3)'), 0);
  exact(radian('(0.14×100)mod2'), 0);
  error(radian('ln(0.1+0.2-0.3)'), 'domain', 'Expression');
  error(radian('14.000000000000002!'), 'domain', 'Expression');
  finiteTrig('1/(0.1+0.2-0.3+1e-14)', 1e14);
  error(radian('sqrt(0.3-0.2-0.1-1e-14)'), 'domain', 'Expression');
});

test('proved sum bounds are exact and invalid range fields receive the error', () => {
  exact(open()('sum', 'x', '1', '(0.3-0.2)*10'), 1);
  exact(open()('sum', 'x', '0', 'sin(90)', 'deg'), 1);
  error(open()('sum', 'x', '1', 'sin(π/2)', 'deg'), 'sum_bounds', 'Upper');
  error(open()('sum', 'x', '0.5', '1', 'rad'), 'sum_bounds', 'Lower');
  error(open()('sum', 'x', '1', '9.1', 'rad'), 'sum_bounds', 'Upper');
  error(open()('sum', 'x', '1', '10001', 'rad'), 'sum_bounds', 'Upper');
  error(open()('sum', 'x', '2', '1', 'rad'), 'sum_bounds', 'Upper');
  error(open()('sum', 'sqrt(x)', '-1', '0', 'rad'), 'domain');
});

test('exact supplied positions certify axes, without sharing an x result between terms or snapping numerical neighbors', () => {
  exact(open()('sum', 'cos(π*x)', '1', '3', 'rad'), -1);
  exact(open()('sum', 'sin(π*x/2)^2', '0', '3', 'rad'), 2);
  exact(open()('sum', 'cos(π*x/2)', '1', '1', 'rad'), 0);
  error(open()('sum', 'tan(π*x/2)', '0', '2', 'rad'), 'domain');
  error(open()('derivative', 'tan(x)', 'π/2', '', 'rad'), 'domain');
  error(open()('integral', 'tan(x)', '0', 'π/2', 'rad'), 'domain');
  const number = 1.5707963267948963, got = open()('sum', 'tan('+number+'*x)', '1', '1', 'rad');
  assert.equal(got.error, false);
  assert.ok(Math.abs(Number(got.output)-Math.tan(number)) <= 6e-15*Math.abs(Math.tan(number)));
});

test('finite summation survives intermediate overflow without revisiting terms or hiding genuine overflow', () => {
  const terms = '1e308*(-1)^((x-x mod 2)/2)';
  exact(open()('sum', terms, '0', '3', 'rad'), 0);
  // +large,+large,-large,-large,1: the small residue must survive rescaling.
  exact(open()('sum', '('+terms+')*(1-x/4*(x-1)*(x-2)*(x-3)/6)+x*(x-1)*(x-2)*(x-3)/24', '0', '4', 'rad'), 1);
  error(open()('sum', '1e308', '0', '1', 'rad'), 'overflow');
  error(open()('sum', '1e308*2', '0', '1', 'rad'), 'overflow');
});


test('constant and resolved Gaussian integrals keep true scale, orientation and domain', () => {
  const area = (expr, from, to) => open()('integral', expr, from, to, 'rad');
  approx(area('1','9007199254740990','9007199254740991'),1);
  approx(area('1','9007199254740991','9007199254740990'),-1);
  approx(area('1e-308','-1e308','1e308'),2);
  error(area('1','-1e308','1e308'),'overflow');
  error(area('sqrt(-1)','2','2'),'domain');
  approx(area('exp(-1e8*(x-0.6)^2)','0','1'),0.0001772453850905516,1e-12);
  approx(area('exp(-1e8*(x-0.6)^2)','1','0'),-0.0001772453850905516,1e-12);
  approx(area('exp(-1e8*(x-0.6)^2)','0.6','1'),0.0000886226925452758,1e-12);
  approx(area('exp(-1e8*(x-0.5)^2)','0','1'),0.0001772453850905516,1e-12);
  error(area('1/(x-0.5)','0','1'),'divide_zero');
  const small = area('1e-12*sin(1000*x)^2','0','1');
  if (small.error) error(small,'numeric');
  else approx(small,0.0000000000004997674901238959657480197991,1e-20);
});


test('large fractional display stays consistent with continuation without claiming arbitrary precision', () => {
  const run = open();
  exact(run('expression','1000000000000000.1+1'),'1000000000000001.1');
  const prefix = run.press('−');
  exact(run('expression',prefix+'1000000000000001.1'),0);
  exact(open()('expression','0.14×100'),14);
});

test('stable exp-minus-unit respects the entire operand and the original overflow behavior', () => {
  exact(radian('exp(1e-20)-1'),'1e-20');
  exact(radian('1-(exp(1e-20))'),'-1e-20');
  exact(radian('exp(1e-20)*2-1'),1);
  exact(radian('exp(1e-20)-0.99999999999999999'),0); // rounded value is not an exact unit
  error(radian('exp(1000)-1'),'overflow','Expression');
});

test('exact radical bounds and explicit fractional spellings remain distinct from rounded values', () => {
  exact(open()('sum','x','1','sqrt(2)^2','rad'),3);
  exact(open()('sum','x','1','1.00000000000000000','rad'),1);
  error(open()('sum','x','1','1.00000000000000001','rad'),'sum_bounds','Upper');
  error(open()('sum','x','0','1.0000000000000001','rad'),'sum_bounds','Upper');
  error(open()('sum','x','9007199254740990.25','9007199254740991','rad'),'sum_bounds','Lower');
  error(open()('sum','x','1e-400','1','rad'),'sum_bounds','Lower');
  error(open()('sum','x','1','1E-400','rad'),'sum_bounds','Upper');
  error(radian('(14.00000000000000000001)!'),'domain','Expression');
  exact(radian('(0.29×100)ⁿ√(-1)'),-1);
  exact(radian('29ⁿ√(-1)'),-1);
  exact(radian('2ⁿ√(0.3−0.2−0.1)'),0);
  error(radian('2ⁿ√(-1)'),'domain','Expression');
});


test('certified arithmetic respects inverse-domain edges and powers without accepting nearby illegal inputs', () => {
  for (const [formula,outcome] of [['asin((0.14×100)/14)',90],['acos((0.14×100)/14)',0],
    ['asin(-((0.14×100)/14))',-90],['sin(asin((0.14×100)/14))',1],['sin(asin(0.14×100-14))',0],
    ['(-2)^(0.14×100)',16384],['(0.3-0.2-0.1)^0.5',0],['0^(0.3-0.2-0.1)',1]])
    exact(open()('expression',formula,'','','deg'),outcome);
  for (const formula of ['asin(1.000000000000001)','(-2)^14.000000000000002',
    '(-2)^14.00000000000000000001','(0.29×100-29)ⁿ√(4)']) error(radian(formula),'domain','Expression');
  exact(radian('(-2)^14.00000000000000000000'),16384);
});


test('integral endpoint proofs stay separate when different entered values round to one Number', () => {
  const decimal = '1.5707963267948966';
  assert.equal(Number(decimal), Math.PI/2);
  for (const [from,to] of [[decimal,'pi/2'],['pi/2',decimal],['pi/2','pi/2']])
    error(open()('integral','tan(x)',from,to,'rad'),'domain');
  approx(open()('integral','sqrt(x)','0','0','rad'),0);
  approx(open()('integral','sin(x)',decimal,'pi/2','rad'),0);
  error(open()('derivative','tan(x)','pi/2','','rad'),'domain');
});


test('unproved rounded fractional sum bounds and collapsed distinct decimal intervals are declined', () => {
  const sum = (from,to) => open()('sum','1',from,to,'rad');
  error(sum('0.00000000000000000001-1+1','1'),'sum_bounds','Lower');
  error(sum('1','1+1e-18'),'sum_bounds','Upper');
  exact(sum('0','10.0000000000000000e-1'),2);
  exact(sum('0','1+1e-14-1e-14'),2);
  exact(sum('0','0.30e1'),4);
  const a = '1.5707963267948963', b = '1.5707963267948964';
  assert.equal(Number(a), Number(b));
  const integral = (from,to) => open()('integral','tan(x)',from,to,'rad');
  error(integral(a,b),'numeric');
  error(integral(b,a),'numeric');
  approx(integral('1','1.0'),0);
  approx(integral('0.1000','+1e-1'),0);
  approx(integral(a,a),0);
  error(integral(a,'pi/2'),'domain');
});


for (const [expression, expected] of [
  ['0.3 mod 0.1', 0], ['0.6 mod 0.2', 0], ['0.9 mod 0.3', 0],
  ['1 mod 0.1', 0], ['3e-1 mod 1E−1', 0], ['(0.1+0.2) mod 0.1', 0],
  ['−0.3 mod 0.1', 0], ['0.3 mod −0.1', 0], ['−0.3 mod −0.1', 0],
  ['0.3 mod 0.2', 0.1], ['−0.35 mod 0.1', 0.05], ['0.35 mod −0.1', -0.05],
  ['(3/10) mod (1/30)', 0], ['(15/7) mod (−4/7)', -0.142857142857143],
  ['0.300000000000001 mod 0.1', 1e-15], ['0.299999999999999 mod 0.1', 0.099999999999999],
  ['2 + 13 mod 5', 5], ['0.31 mod 0.1 mod 0.004', 0.002],
  ['9007199254740991 mod 3', 1], ['50%', 0.5],
]) test('certified rational remainder: ' + expression, () => exact(open()('expression',expression),expected));

test('unknown or out-of-range proofs keep the existing numeric remainder', () => {
  const display = n => String(Number(n.toPrecision(15)));
  for (const [expression, expected] of [
    ['sqrt(2) mod 1', Math.SQRT2 % 1], ['π mod 1', Math.PI % 1],
    ['sin(45) mod 0.25', Math.SQRT1_2 % 0.25],
    ['0.30000000000000004 mod 0.1', 0.30000000000000004 % 0.1],
    ['0.3 mod 0.10000000000000001', 0.3 % 0.10000000000000001],
    ['1e30 mod 3', 1e30 % 3],
    ['9007199254740991 mod 0.1', 9007199254740991 % 0.1],
    ['(1/100000001) mod (1/100000007)', (1/100000001) % (1/100000007)],
  ]) exact(open()('expression',expression),display(expected));
});

test('remainder keeps divisor sign and error precedence', () => {
  for (const [expression,expected] of [['−5 mod 3',1],['5 mod −3',-1],['−5 mod −3',-2]])
    exact(open()('expression',expression),expected);
  for (const expression of ['7 mod 0','7 mod −0','sqrt(2) mod (0.1+0.2−0.3)','0.3 mod (1/0)'])
    error(open()('expression',expression),'divide_zero','Expression');
  error(open()('expression','sqrt(-1) mod 0'),'domain','Expression');
  error(open()('expression','1e309 mod 0'),'overflow','Expression');
});

test('shifted modulo key and entered operators continue from the previous result', () => {
  const keypad = open();
  exact(keypad('expression','0.1+0.2'),0.3);
  keypad.shift();
  assert.equal(keypad.press('%'),'0.3 mod ');
  for (const key of ['0','.','1']) keypad.press(key);
  exact(keypad.submit(),0);
  const keyboard = open();
  exact(keyboard('expression','−0.3'),-0.3);
  assert.match(keyboard.physical(' mod '),/^\(-0\.3\) mod $/);
  keyboard.physical('0.2');
  exact(keyboard.submit(),0.1);
  const fraction = open();
  exact(fraction('expression','1/3'),'0.333333333333333');
  fraction.shift();
  assert.equal(fraction.press('%'),'(1/3) mod ');
  fraction.physical('(1/6)');
  exact(fraction.submit(),0);
  const unknown = open();
  exact(unknown('expression','0.30000000000000004'),0.3);
  unknown.shift();
  assert.equal(unknown.press('%'),'0.30000000000000004 mod ');
  unknown.physical('0.1');
  assert.ok(Number(unknown.submit().output) > 0);
});

test('modulo inside higher operations retains angle mode and per-term variable semantics', () => {
  exact(open()('expression','cos(π/2+(0.3 mod 0.1))','','','rad'),0);
  exact(open()('expression','cos(90+(0.3 mod 0.1))','','','deg'),0);
  exact(open()('sum','(x*3/10) mod (1/5)','0','4','rad'),0.2);
  approx(open()('integral','0.6 mod 0.2','0','1','rad'),0);
  approx(open()('integral','x mod 2','0','1','rad'),0.5);
  approx(open()('derivative','x mod 2','0.5','','rad'),1);
});


test('modulo continuation never reuses a stale or merely displayed fraction', () => {
  const run = open();
  const copied = run('expression','1/3').output;
  exact(run.submit(),copied);
  run.shift();
  assert.equal(run.press('%'),'(1/3) mod ');
  run.physical('(1/6)');
  exact(run.submit(),0);
  exact(run.submit(),0);
  exact(run('expression',copied+' mod (1/6)'),0.166666666666666);

  exact(run('expression','0.1+0.2'),0.3);
  run.type('0.30000000000000004');
  run.shift();
  assert.equal(run.press('%'),'0.30000000000000004 mod ');
  run.physical('0.1');
  assert.ok(Number(run.submit().output) > 0);
});
