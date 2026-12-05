(function () {
  'use strict';

  const form = document.getElementById('publicCalculator');
  if (!form) return;
  const input = document.getElementById('publicCalculatorExpression');
  const output = document.getElementById('publicCalculatorResult');
  const angleButtons = form.querySelectorAll('[data-calc-angle]');
  const shiftButton = document.getElementById('publicCalculatorShift');
  const alternateKeys = [...form.querySelectorAll('[data-shift-key]')].map(button => ({
    button, label:button.textContent, description:button.getAttribute('aria-label'),
  }));
  const operands = document.getElementById('publicCalculatorOperands');
  const lowerLabel = document.getElementById('publicCalculatorLowerLabel');
  const upperField = document.getElementById('publicCalculatorUpperField');
  const lower = document.getElementById('publicCalculatorLower');
  const upper = document.getElementById('publicCalculatorUpper');
  const mathFunction = document.getElementById('publicCalculatorFunction');
  const notation = document.getElementById('publicCalculatorNotation');
  const editors = [input, lower, upper, mathFunction];
  const editorSelections = new WeakMap();
  const scientificKeys = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'sqrt', 'abs', 'cbrt', 'asin', 'acos', 'atan', 'exp', 'pow10']);
  const inverseNames = new Map([['sin⁻¹','asin'], ['cos⁻¹','acos'], ['tan⁻¹','atan']]);
  const namedTokens = [...inverseNames.keys(), ...scientificKeys, 'mod', 'pi'].join('|');
  const implicitFactors = new Set(['(', 'π', 'pi', 'e', 'x', '√', '∛', ...scientificKeys]);
  const continuation = /^(?:[+\-−*/×÷^²³!%]|ⁿ√|⁻¹|mod)$/;
  const operationSymbols = new Map([['integral','∫'], ['derivative','d/dx'], ['sum','Σ']]);
  const t = key => window.__('public.calculator_' + key);
  let degrees = true;
  let answer = 0;
  let approximate = false;
  let submitted = false;
  let shifted = false;
  let operation = '';
  let editor = input;

  class CalculationError extends Error {}

  function checked(value) {
    if (Number.isNaN(value)) throw new CalculationError('domain');
    if (!Number.isFinite(value)) throw new CalculationError('overflow');
    return value;
  }

  function tokenize(expression) {
    const scanner = new RegExp(String.raw`\s*(?:(\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?|(${namedTokens}|ⁿ√|⁻¹|[a-z]|[π√∛²³!%()+*/×÷^−-]))`, 'iy');
    const tokens = [];
    const source = expression.trim();
    for (let offset = 0; offset < source.length;) {
      const match = scanner.exec(source);
      if (!match) throw new CalculationError('syntax');
      if (match[1]) tokens.push(Number(match[1] + (match[2] || '')));
      else {
        const token = match[3].toLowerCase();
        tokens.push(inverseNames.get(token) || token);
      }
      offset = scanner.lastIndex;
    }
    return tokens;
  }

  function scientific(name, value) {
    if (name === 'sqrt') return checked(Math.sqrt(value));
    if (name === 'cbrt') return Math.cbrt(value);
    if (name === 'abs') return Math.abs(value);
    if (name === 'exp') return checked(Math.exp(value));
    if (name === 'pow10') return checked(10 ** value);
    if (name === 'asin' || name === 'acos' || name === 'atan') {
      const angle = checked(Math[name](value));
      return degrees ? angle * (180 / Math.PI) : angle;
    }
    if (name === 'log' || name === 'ln') {
      if (value <= 0) throw new CalculationError('domain');
      return name === 'log' ? Math.log10(value) : Math.log(value);
    }
    const quarterTurns = degrees ? value / 90 : value / (Math.PI / 2);
    if (Number.isSafeInteger(quarterTurns)) {
      const quadrant = (quarterTurns % 4 + 4) % 4;
      if (name === 'sin') return [0, 1, 0, -1][quadrant];
      if (name === 'cos') return [1, 0, -1, 0][quadrant];
      if (quadrant % 2) throw new CalculationError('domain');
      return 0;
    }
    return checked(Math[name](degrees ? value % 360 * (Math.PI / 180) : value));
  }

  function divide(value, divisor) {
    if (divisor === 0) throw new CalculationError('divide_zero');
    return checked(value / divisor);
  }

  function modulo(value, divisor) {
    if (divisor === 0) throw new CalculationError('divide_zero');
    const remainder = value % divisor;
    return remainder && Math.sign(remainder) !== Math.sign(divisor) ? remainder + divisor : remainder;
  }

  function root(degree, value) {
    if (degree === 0 || (value < 0 && (!Number.isSafeInteger(degree) || Math.abs(degree) % 2 !== 1))) {
      throw new CalculationError('domain');
    }
    if (value === 0 && degree < 0) throw new CalculationError('divide_zero');
    return checked(Math.sign(value) * Math.abs(value) ** (1 / degree));
  }

  function factorial(value) {
    if (!Number.isInteger(value) || value < 0) throw new CalculationError('domain');
    if (value > 170) throw new CalculationError('overflow');
    let product = 1;
    for (let factor = 2; factor <= value; factor++) product *= factor;
    return product;
  }

  function evaluate(tokens, variable) {
    let index = 0;
    function take(...expected) {
      if (!expected.includes(tokens[index])) return false;
      index++;
      return true;
    }
    function group() {
      const value = sum();
      if (!take(')')) throw new CalculationError('syntax');
      return value;
    }
    function primary() {
      const token = tokens[index++];
      if (typeof token === 'number') return checked(token);
      if (token === 'π' || token === 'pi') return Math.PI;
      if (token === 'e') return Math.E;
      if (token === 'x' && variable !== undefined) return variable;
      if (token === '(') return group();
      if (token === '√') return scientific('sqrt', primary());
      if (token === '∛') return scientific('cbrt', primary());
      if (scientificKeys.has(token) && take('(')) return scientific(token, group());
      throw new CalculationError('syntax');
    }
    function unary() {
      if (take('+')) return unary();
      if (take('-', '−')) return -unary();
      let value = primary();
      while (take('²', '³', '!', '%', '⁻¹')) {
        const postfix = tokens[index - 1];
        if (postfix === '!') value = factorial(value);
        else if (postfix === '%') value /= 100;
        else if (postfix === '⁻¹') value = divide(1, value);
        else value = checked(value ** (postfix === '²' ? 2 : 3));
      }
      if (take('^')) value = checked(value ** unary());
      else if (take('ⁿ√')) value = root(value, unary());
      return value;
    }
    function product() {
      let value = unary();
      while (index < tokens.length) {
        if (take('*', '×') || implicitFactors.has(tokens[index])) {
          value = checked(value * unary());
        } else if (take('/', '÷')) {
          value = divide(value, unary());
        } else if (take('mod')) {
          value = modulo(value, unary());
        } else {
          break;
        }
      }
      return value;
    }
    function sum() {
      let value = product();
      while (index < tokens.length) {
        if (take('+')) value = checked(value + product());
        else if (take('-', '−')) value = checked(value - product());
        else break;
      }
      return value;
    }

    const answer = sum();
    if (index !== tokens.length) throw new CalculationError('syntax');
    return answer;
  }

  function integral(fn, a, b) {
    if (a === b) {
      fn(a);
      return 0;
    }
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const pieceCount = 8;
    const step = checked(hi - lo) / pieceCount;
    let evaluations = 0;
    function sample(x) {
      if (++evaluations > 8192) throw new CalculationError('numeric');
      return fn(x);
    }
    function simpson(width, first, middle, last) {
      return checked(width * (first / 6 + middle * (2 / 3) + last / 6));
    }
    function refine(first, last, fa, fm, fb, whole, tolerance, depth) {
      const width = last - first;
      const half = first + width / 2;
      const quarter = sample(first + width / 4);
      const threeQuarters = sample(last - width / 4);
      const left = simpson(width / 2, fa, quarter, fm);
      const right = simpson(width / 2, fm, threeQuarters, fb);
      const delta = checked(left + right - whole);
      if (Math.abs(delta) <= 15 * tolerance) return checked(left + right + delta / 15);
      if (!depth || half === first || half === last) throw new CalculationError('numeric');
      return checked(
        refine(first, half, fa, quarter, fm, left, tolerance / 2, depth - 1) +
        refine(half, last, fm, threeQuarters, fb, right, tolerance / 2, depth - 1)
      );
    }

    let result = 0;
    let first = lo;
    let fa = sample(lo);
    for (let piece = 1; piece <= pieceCount; piece++) {
      const last = piece === pieceCount ? hi : lo + piece * step;
      const width = last - first;
      const fm = sample(first + width / 2);
      const fb = sample(last);
      const whole = simpson(width, fa, fm, fb);
      result = checked(result + refine(first, last, fa, fm, fb, whole, 1e-10 * Math.max(1, Math.abs(whole)) / pieceCount, 20));
      first = last;
      fa = fb;
    }
    return a < b ? result : -result;
  }

  function derivative(fn, point) {
    const value = fn(point);
    let step = Math.max(1, Math.abs(point)) * 1e-4;
    for (let attempt = 0; attempt < 10; attempt++, step /= 2) {
      if (point + step === point || point - step === point) break;
      // Compare second-order estimates from both sides. A symmetric
      // difference alone would incorrectly report a derivative at cusps.
      const before = value - fn(checked(point - step));
      const after = fn(checked(point + step)) - value;
      const left = checked((4 * before - (value - fn(checked(point - 2 * step)))) / (2 * step));
      const right = checked((4 * after - (fn(checked(point + 2 * step)) - value)) / (2 * step));
      if (Math.abs(left - right) <= 1e-7 * Math.max(1, Math.abs(left), Math.abs(right))) {
        return left / 2 + right / 2;
      }
    }
    throw new CalculationError('numeric');
  }

  function summation(fn, a, b) {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b < a || b - a >= 10000) {
      throw new CalculationError('sum_bounds');
    }
    let sum = 0;
    for (let offset = 0; offset <= b - a; offset++) sum = checked(sum + fn(a + offset));
    return sum;
  }

  function activateEditor(next) {
    editor.classList.remove('is-active');
    editor = next;
    if (next !== input) next.classList.add('is-active');
  }

  function rememberSelection(field) {
    editorSelections.set(field, [field.selectionStart, field.selectionEnd]);
  }

  function selectionIn(field) {
    if (document.activeElement === field || !editorSelections.has(field)) rememberSelection(field);
    return editorSelections.get(field);
  }

  function placeCaret(field, offset) {
    field.setSelectionRange(offset, offset);
    editorSelections.set(field, [offset, offset]);
    followTail(field, offset);
  }

  function followTail(field, offset) {
    if (offset !== field.value.length) return;
    if (field === input) field.scrollTop = field.scrollHeight;
    else field.scrollLeft = field.scrollWidth;
  }

  function updateNotation() {
    if (!operation) return;
    const a = lower.value.trim() || '□';
    const b = upper.value.trim() || '□';
    const fn = (mathFunction.value.trim() || 'f(x)').replace(/\^2\b/g, '²').replace(/\^3\b/g, '³');
    const symbol = operationSymbols.get(operation);
    let limits = ` [${a}, ${b}]`;
    if (/^-?\d+$/.test(a) && /^-?\d+$/.test(b)) {
      limits = a.replace(/\d/g, digit => '₀₁₂₃₄₅₆₇₈₉'[digit]).replace('-', '₋') +
        b.replace(/\d/g, digit => '⁰¹²³⁴⁵⁶⁷⁸⁹'[digit]).replace('-', '⁻');
    }
    notation.textContent = operation === 'derivative' ? `${symbol} (${fn})  x = ${a}`
      : `${symbol}${limits} ${fn}${operation === 'integral' ? ' dx' : ''}`;
  }

  function refreshKeys() {
    shiftButton.setAttribute('aria-pressed', String(shifted));
    for (const {button, label, description} of alternateKeys) {
      const {calcKey, shiftKey, shiftLabel, shiftDescription} = button.dataset;
      const action = shifted ? shiftKey : calcKey;
      const ariaLabel = shifted ? shiftDescription || shiftLabel : description;
      button.textContent = shifted ? shiftLabel : label;
      if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
      else button.removeAttribute('aria-label');
      button.classList.toggle('is-shifted', shifted);
      button.classList.toggle('is-current-function', Boolean(operation) && action === operation);
      if (operationSymbols.has(action)) {
        button.setAttribute('aria-controls', operands.id);
        button.setAttribute('aria-pressed', String(action === operation));
      } else {
        button.removeAttribute('aria-controls');
        button.removeAttribute('aria-pressed');
      }
    }
  }

  function showAnswer() {
    const number = String(Number(answer.toPrecision(approximate ? 10 : 15)));
    const display = approximate ? '≈ ' + number : number;
    editors.forEach(field => field.removeAttribute('aria-invalid'));
    output.classList.remove('is-error');
    output.classList.toggle('is-long', display.length > 10);
    output.textContent = display;
  }

  function setOperation(next, focus = false) {
    operation = next;
    operands.hidden = !next;
    input.hidden = Boolean(next);
    operands.dataset.operation = next;
    upperField.hidden = next === 'derivative';
    lowerLabel.textContent = t(next === 'derivative' ? 'point' : 'lower');
    activateEditor(next ? lower : input);
    submitted = false;
    updateNotation();
    refreshKeys();
    showAnswer();
    if (focus) editor.focus();
  }

  function clear(focus = false) {
    for (const field of editors) {
      field.value = '';
      placeCaret(field, 0);
    }
    answer = 0;
    approximate = false;
    shifted = false;
    setOperation('', focus);
  }

  function calculate() {
    if (!operation && !input.value.trim()) return;
    submitted = true;
    let target = input;
    try {
      if (!operation) {
        answer = evaluate(tokenize(input.value));
        approximate = false;
      } else {
        target = lower;
        const a = evaluate(tokenize(lower.value));
        let b;
        if (operation !== 'derivative') {
          target = upper;
          b = evaluate(tokenize(upper.value));
        }
        target = mathFunction;
        const tokens = tokenize(mathFunction.value);
        const fn = x => evaluate(tokens, x);
        if (operation === 'integral') answer = integral(fn, a, b);
        else if (operation === 'derivative') answer = derivative(fn, a);
        else answer = summation(fn, a, b);
        approximate = operation !== 'sum';
      }
      showAnswer();
    } catch (error) {
      if (!(error instanceof CalculationError)) throw error;
      editors.forEach(field => field.removeAttribute('aria-invalid'));
      target.setAttribute('aria-invalid', 'true');
      output.classList.add('is-error');
      output.textContent = t(error.message);
    }
  }

  function prepareInsertion(key) {
    const end = input.value.length;
    const [start, stop] = selectionIn(input);
    if (operation || !submitted || input.hasAttribute('aria-invalid') ||
        start !== end || stop !== end) return;
    input.value = continuation.test(key.trim()) ? String(answer) : '';
    placeCaret(input, input.value.length);
  }

  function edited() {
    submitted = false;
    if (output.classList.contains('is-error')) showAnswer();
    updateNotation();
  }

  function insertKey(key) {
    if (key !== 'backspace') prepareInsertion(key);
    const [start, end] = selectionIn(editor);
    const erase = key === 'backspace';
    const from = erase && start === end ? Math.max(0, start - 1) : start;
    const replacement = erase ? '' : key;
    if (editor.value.length - (end - from) + replacement.length > editor.maxLength) return;
    editor.value = editor.value.slice(0, from) + replacement + editor.value.slice(end);
    placeCaret(editor, from + replacement.length);
    edited();
  }

  form.addEventListener('pointerdown', event => {
    if (document.activeElement === editor && event.target.closest('button')) rememberSelection(editor);
  });
  form.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button === shiftButton) {
      shifted = !shifted;
      refreshKeys();
      return;
    }
    const {calcAngle, calcKey, shiftKey} = button.dataset;
    if (calcAngle) {
      degrees = calcAngle === 'deg';
      angleButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
      if (submitted) calculate();
      return;
    }
    const key = shifted && shiftKey ? shiftKey : calcKey;
    if (shifted && shiftKey) {
      shifted = false;
      refreshKeys();
    }
    if (key === 'clear') clear();
    else if (operationSymbols.has(key)) setOperation(key, event.detail === 0);
    else if (key === 'variable') {
      activateEditor(mathFunction);
      insertKey('x');
    } else if (key) insertKey(key);
  });
  document.getElementById('publicCalculatorCloseOperands').addEventListener('click', event => {
    const completed = submitted && !output.classList.contains('is-error');
    if (completed) {
      input.value = String(answer);
      placeCaret(input, input.value.length);
    }
    setOperation('', event.detail === 0);
    submitted = completed;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    calculate();
  });
  for (const field of editors) {
    field.addEventListener('focus', () => activateEditor(field));
    field.addEventListener('input', () => {
      rememberSelection(field);
      followTail(field, field.selectionEnd);
      edited();
    });
  }
  input.addEventListener('beforeinput', event => {
    if (event.isComposing) return;
    if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') {
      event.preventDefault();
      calculate();
    } else if (event.inputType === 'insertText' && event.data) prepareInsertion(event.data);
  });
  form.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') clear(editors.includes(event.target));
    else if (editors.includes(event.target) && (event.key === '=' || event.key === 'Enter')) {
      event.preventDefault();
      calculate();
    }
  });
  refreshKeys();
})();
