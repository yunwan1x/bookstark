(function () {
  'use strict';

  const form = document.getElementById('publicCalculator');
  if (!form) return;
  const input = document.getElementById('publicCalculatorExpression');
  const output = document.getElementById('publicCalculatorResult');
  const angleButtons = form.querySelectorAll('[data-calc-angle]');
  const scientificKeys = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'sqrt']);
  const implicitFactors = new Set(['(', 'π', 'pi', 'e', '√', ...scientificKeys]);
  const continuation = /^[+\-−*/×÷^²]$/;
  let degrees = true;
  let answer = 0;
  let submitted = false;

  class CalculationError extends Error {}

  function checked(value) {
    if (Number.isNaN(value)) throw new CalculationError('domain');
    if (!Number.isFinite(value)) throw new CalculationError('overflow');
    return value;
  }

  function tokenize(expression) {
    const scanner = /\s*(?:(\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?|([a-z]+|[π√²()+*/×÷^−-]))/iy;
    const tokens = [];
    const source = expression.trim();
    for (let offset = 0; offset < source.length;) {
      const match = scanner.exec(source);
      if (!match) throw new CalculationError('syntax');
      tokens.push(match[1] ? Number(match[1] + (match[2] || '')) : match[3].toLowerCase());
      offset = scanner.lastIndex;
    }
    return tokens;
  }

  function scientific(name, value) {
    if (name === 'sqrt') return checked(Math.sqrt(value));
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

  function evaluate(expression) {
    const tokens = tokenize(expression);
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
      if (token === '(') return group();
      if (token === '√') return scientific('sqrt', primary());
      if (scientificKeys.has(token) && take('(')) return scientific(token, group());
      throw new CalculationError('syntax');
    }
    function unary() {
      if (take('+')) return unary();
      if (take('-', '−')) return -unary();
      let value = primary();
      while (take('²')) value = checked(value ** 2);
      if (take('^')) value = checked(value ** unary());
      return value;
    }
    function product() {
      let value = unary();
      while (index < tokens.length) {
        if (take('*', '×') || implicitFactors.has(tokens[index])) {
          value = checked(value * unary());
        } else if (take('/', '÷')) {
          const divisor = unary();
          if (divisor === 0) throw new CalculationError('divide_zero');
          value = checked(value / divisor);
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

  function showAnswer() {
    const display = String(Number(answer.toPrecision(15)));
    input.removeAttribute('aria-invalid');
    output.classList.remove('is-error');
    output.classList.toggle('is-long', display.length > 10);
    output.textContent = display;
  }

  function clear() {
    input.value = '';
    answer = 0;
    submitted = false;
    showAnswer();
  }

  function calculate() {
    if (!input.value.trim()) return;
    submitted = true;
    try {
      answer = evaluate(input.value);
      showAnswer();
    } catch (error) {
      if (!(error instanceof CalculationError)) throw error;
      input.setAttribute('aria-invalid', 'true');
      output.classList.add('is-error');
      output.textContent = window.__('public.calculator_' + error.message);
    }
  }

  function prepareInsertion(key) {
    const end = input.value.length;
    if (!submitted || input.hasAttribute('aria-invalid') ||
        input.selectionStart !== end || input.selectionEnd !== end) return;
    input.value = continuation.test(key) ? String(answer) : '';
  }

  function edited() {
    submitted = false;
    if (input.hasAttribute('aria-invalid')) showAnswer();
  }

  function insertKey(key) {
    if (key !== 'backspace') prepareInsertion(key);
    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (key === 'backspace') input.setRangeText('', start === end ? Math.max(0, start - 1) : start, end, 'end');
    else if (input.value.length - (end - start) + key.length <= input.maxLength) input.setRangeText(key, start, end, 'end');
    edited();
  }

  form.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {calcAngle, calcKey} = button.dataset;
    if (calcAngle) {
      degrees = calcAngle === 'deg';
      angleButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
      if (submitted) calculate();
    } else if (calcKey === 'clear') clear();
    else if (calcKey) insertKey(calcKey);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    calculate();
  });
  input.addEventListener('beforeinput', event => {
    if (event.inputType === 'insertText' && event.data) prepareInsertion(event.data);
  });
  input.addEventListener('input', edited);
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape') clear();
    else if (event.target === input && event.key === '=') {
      event.preventDefault();
      calculate();
    }
  });
})();
