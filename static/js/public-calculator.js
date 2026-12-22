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
    const scanner = new RegExp(String.raw`\s*(?:(\d+(?:\.\d*)?|\.\d+)(e[+−-]?\d+)?|(${namedTokens}|ⁿ√|⁻¹|[a-z]|[π√∛²³!%()+*/×÷^−-]))`, 'iy');
    const tokens = [];
    const source = expression.trim();
    for (let offset = 0; offset < source.length;) {
      const match = scanner.exec(source);
      if (!match) throw new CalculationError('syntax');
      if (match[1]) tokens.push(Number(match[1] + (match[2] || '').replace('−', '-')));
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

  // Clenshaw–Curtis on nonuniform cosine nodes (weights for unit width).
  // The lower-order rule reuses every other sample of the higher-order rule.
  function integralWeights(order) {
    const endpoint = 1 / (order * order - 1);
    const weights = [endpoint / 2];
    for (let i = 1; i < order; i++) {
      const theta = Math.PI * i / order;
      let weight = 1 - endpoint * (i % 2 ? -1 : 1);
      for (let k = 1; k < order / 2; k++) {
        weight -= 2 * Math.cos(2 * k * theta) / (4 * k * k - 1);
      }
      weights.push(weight / order);
    }
    weights.push(endpoint / 2);
    return weights;
  }

  const integralOrder = 32;
  const integralCoarse = integralWeights(integralOrder / 2);
  const integralFine = integralWeights(integralOrder);
  const integralNodes = integralFine.map((_, i) =>
    i === integralOrder / 2 ? 0.5 : (1 - Math.cos(Math.PI * i / integralOrder)) / 2
  );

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

    function estimate(first, last, fa, fb) {
      const width = last - first;
      let coarse = fa * integralCoarse[0] + fb * integralCoarse[0];
      let fine = fa * integralFine[0] + fb * integralFine[0];
      for (let i = 1; i < integralOrder; i++) {
        const value = sample(first + width * integralNodes[i]);
        fine += value * integralFine[i];
        if (i % 2 === 0) coarse += value * integralCoarse[i / 2];
      }
      const value = checked(width * fine);
      return {first, last, fa, fb, value, error: Math.abs(value - checked(width * coarse))};
    }

    function panel(whole, depth) {
      // The asymmetric split tests two more grids before accepting a panel.
      // A dyadic subdivision can keep all probes at the same phase of f.
      const {first, last, fa, fb} = whole;
      const split = first + (last - first) * (0.5 - Math.SQRT2 / 64);
      if (split <= first || split >= last) throw new CalculationError('numeric');
      const fm = sample(split);
      const left = estimate(first, split, fa, fm);
      const right = estimate(split, last, fm, fb);
      const value = checked(left.value + right.value);
      const error = Math.max(left.error + right.error, Math.abs(value - whole.value));
      return {left, right, value, error, depth};
    }

    const panels = [];
    let first = lo;
    let fa = sample(lo);
    for (let piece = 1; piece <= pieceCount; piece++) {
      const last = piece === pieceCount ? hi : lo + piece * step;
      const fb = sample(last);
      panels.push(panel(estimate(first, last, fa, fb), 0));
      first = last;
      fa = fb;
    }

    for (;;) {
      let result = 0;
      let correction = 0;
      let error = 0;
      let worst = 0;

      for (let i = 0; i < panels.length; i++) {
        const p = panels[i];
        const next = result + p.value;
        // Preserve small areas when positive and negative contributions cancel.
        correction += Math.abs(result) >= Math.abs(p.value) ? (result - next) + p.value : (p.value - next) + result;
        result = next;
        error += p.error;
        if (p.error > panels[worst].error) worst = i;
      }
      result = checked(result + correction);

      // Only return an approximation when the estimated total error fits.
      if (error <= 1e-10 * Math.max(1, Math.abs(result))) return a < b ? result : -result;

      const {left, right, depth} = panels[worst];
      if (depth >= 20) throw new CalculationError('numeric');
      panels.splice(worst, 1, panel(left, depth + 1), panel(right, depth + 1));
    }
  }

  function derivative(fn, point, dependsOnX) {
    const value = fn(point);
    if (!dependsOnX) return 0;

    // Reuse each outer pair when halving the step. Even the independent
    // off-grid checks share a fixed evaluation budget.
    let samples = 1;
    function sample(delta) {
      const x = point + delta;
      const step = Math.abs(x - point);
      if (!step || !Number.isFinite(x)) return null;
      if (++samples > 49) throw new CalculationError('numeric');
      const y = fn(x);
      return {
        value: checked((y - value) / (x - point)), step,
        noise: (2 * Number.EPSILON * Math.max(Math.abs(y), Math.abs(value))) / step,
      };
    }
    function probes(step) {
      const left = sample(-step), right = sample(step);
      return left && right ? {left, right} : null;
    }
    function extrapolate(near, far, order) {
      const leftOrRight = (a, b) => {
        const scale = (b.step / a.step) ** order - 1;
        if (!(scale > 0)) return null;
        return {
          value: checked(a.value + (a.value - b.value) / scale),
          step: a.step,
          noise: a.noise + (a.noise + b.noise) / scale,
        };
      };
      const left = leftOrRight(near.left, far.left), right = leftOrRight(near.right, far.right);
      return left && right ? {left, right} : null;
    }

    let step = Math.max(1, Math.abs(point)) * 1e-4;
    let far = probes(2 * step);
    if (!far) throw new CalculationError('numeric');
    const reference = Math.min(1, Math.max(Math.abs(far.left.value), Math.abs(far.right.value)));
    function close(a, b) {
      const tolerance = 1e-8 * Math.max(reference, Math.abs(a.value), Math.abs(b.value));
      return Math.abs(a.value - b.value) <= tolerance + a.noise + b.noise;
    }
    function resolved(a) {
      return a.noise <= 1e-7 * Math.max(reference, Math.abs(a.value), Math.min(1, Math.abs(value)));
    }
    function shrinks(a, b) {
      return Math.abs(a.value) + a.noise < 0.8 * (Math.abs(b.value) - b.noise);
    }
    let earlier, last, previous, refinement = 2, stalledGap = false;
    for (let level = 0; level < 18; level++, step /= refinement) {
      const near = probes(step);
      if (!near) break;
      // Compare the cheaper first-order secants too: once a resolved
      // left/right gap stops narrowing, later round-off must not hide it.
      const gap = near.right.value - near.left.value, oldGap = far.right.value - far.left.value;
      if (Math.abs(gap) > 3 * (near.left.noise + near.right.noise) &&
          Math.abs(oldGap) > 3 * (far.left.noise + far.right.noise)) {
        if (Math.sign(gap) !== Math.sign(oldGap) || Math.abs(gap) < 0.75 * Math.abs(oldGap)) stalledGap = false;
        else if (Math.abs(gap - oldGap) <= 0.2 * Math.abs(oldGap)) stalledGap = true;
      }
      // Each side gets a second-order slope at actual floating-point
      // spacings. A second extrapolation removes the common O(h²) bias.
      const raw = extrapolate(near, far, 1);
      if (!raw) break;
      const current = last && extrapolate(raw, last, 2);
      if (!stalledGap && current && previous && resolved(current.left) && resolved(current.right) &&
          resolved(previous.left) && resolved(previous.right) &&
          close(current.left, previous.left) && close(current.right, previous.right) && close(current.left, current.right)) {
        // Non-dyadic probes guard against grid aliasing. Compare both
        // sides of the refined result, not just their mean.
        const skewStep = step * Math.SQRT1_2;
        const skewNear = probes(skewStep), skewFar = probes(refinement * skewStep);
        const skew = skewNear && skewFar && extrapolate(skewNear, skewFar, 1);
        const check = skew && extrapolate(skew, raw, 2);
        if (check && resolved(check.left) && resolved(check.right) &&
            close(check.left, current.left) && close(check.right, current.right) && close(check.left, check.right)) {
          return check.left.value / 2 + check.right.value / 2;
        }
      }
      // Two resolved contractions on each side justify sampling closer,
      // not accepting zero. Restart extrapolation history so estimates use
      // the same stencil ratio, and retain the original accuracy checks.
      if (refinement === 2 && level >= 4 && !stalledGap && earlier &&
          shrinks(raw.left, last.left) && shrinks(raw.right, last.right) &&
          shrinks(last.left, earlier.left) && shrinks(last.right, earlier.right)) {
        refinement = 4;
        earlier = last = previous = null;
      } else {
        earlier = last;
        last = raw;
        previous = current;
      }
      far = near;
    }
    throw new CalculationError('numeric');
  }

  function summation(fn, a, b) {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b < a || b - a >= 10000) {
      throw new CalculationError('sum_bounds');
    }
    let sum = 0, correction = 0;
    for (let offset = 0; offset <= b - a; offset++) {
      const term = fn(a + offset);
      const next = checked(sum + term);
      // Neumaier compensation retains a small term between large,
      // cancelling terms, regardless of which addend is larger.
      const lost = Math.abs(sum) >= Math.abs(term) ? (sum - next) + term : (term - next) + sum;
      correction = checked(correction + lost);
      sum = next;
    }
    return checked(sum + correction);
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
    // Rounding to fifteen significant digits can change a safe integer.
    const number = !approximate && Number.isSafeInteger(answer) ? String(answer)
      : String(Number(answer.toPrecision(approximate ? 10 : 15)));
    const display = approximate ? '≈ ' + number : number;
    editors.forEach(field => field.removeAttribute('aria-invalid'));
    output.classList.remove('is-error');
    output.textContent = display;
    output.scrollLeft = 0;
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
        else if (operation === 'derivative') answer = derivative(fn, a, tokens.includes('x'));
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
      output.scrollLeft = 0;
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
