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
  const inverseFor = new Map([['sin','asin'], ['cos','acos'], ['tan','atan']]);
  const inverseFunctions = new Set(inverseFor.values());
  const namedTokens = [...inverseNames.keys(), ...scientificKeys, 'mod', 'pi'].join('|');
  const implicitFactors = new Set(['(', 'π', 'pi', 'e', 'x', '√', '∛', ...scientificKeys]);
  const continuation = /^(?:[+\-−*/×÷^²³!%]|ⁿ√|⁻¹|mod)$/;
  const operationSymbols = new Map([['integral','∫'], ['derivative','d/dx'], ['sum','Σ']]);
  const t = key => window.__('public.calculator_' + key);
  let degrees = true;
  let answer = 0;
  let answerTokens;
  let approximate = false;
  let submitted = false;
  let shifted = false;
  let operation = '';
  let editor = input;
  let mouseButton = null;

  class CalculationError extends Error {}

  function checked(value) {
    if (Number.isNaN(value)) throw new CalculationError('domain');
    if (!Number.isFinite(value)) throw new CalculationError('overflow');
    return value;
  }

  const numberSpellings = new WeakMap();
  function tokenize(expression) {
    const scanner = new RegExp(String.raw`\s*(?:(\d+(?:\.\d*)?|\.\d+)(e[+−-]?\d+)?|(${namedTokens}|ⁿ√|⁻¹|[a-z]|[π√∛²³!%()+*/×÷^−-]))`, 'iy');
    const tokens = [], spellings = [];
    numberSpellings.set(tokens, spellings);
    const source = expression.trim();
    for (let offset = 0; offset < source.length;) {
      const match = scanner.exec(source);
      if (!match) throw new CalculationError('syntax');
      if (match[1]) {
        const literal = match[1] + (match[2] || '').replace('−', '-');
        spellings[tokens.length] = literal;
        tokens.push(Number(literal));
      } else {
        const token = match[3].toLowerCase();
        tokens.push(inverseNames.get(token) || token);
      }
      offset = scanner.lastIndex;
    }
    return tokens;
  }

  // Certify common calculator expressions as n/d × π^p, using *safe integer*
  // arithmetic only. Unknown variables, transcendental approximations and
  // unrepresentable intermediates return null, never a rounded quadrant.
  const proofCache = new WeakMap();
  const exactEuler = Symbol(); // An identity for ln(e), not a rational approximation.
  function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return Math.abs(a);
  }
  function ratio(n, d = 1, p = 0) {
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || !Number.isSafeInteger(p) || !d) return null;
    if (!n) return [0, 1, 0];
    const g = gcd(n, d) * Math.sign(d);
    return [n / g, d / g, p];
  }
  // Keep the original decimal spelling: e.g. 0.50000000000000001 and 0.5
  // round to the same Number but only the latter proves a half-turn factor.
  function literalRatio(text) {
    const [mantissa, exponent] = text.toLowerCase().split('e');
    const [integer, fraction = ''] = mantissa.split('.');
    const significant = (integer + fraction).replace(/^0+/, '');
    if (!significant) return ratio(0);
    const digits = significant.replace(/0+$/, '');
    const point = significant.length - fraction.length + Number(exponent || 0);
    if (!Number.isSafeInteger(point) || point > 16 || point < -15 || digits.length - point > 15) return null;
    const units = point > 0 ? Number(digits.slice(0, point) + '0'.repeat(Math.max(0, point - digits.length))) : 0;
    const rest = '0'.repeat(Math.max(0, -point)) + digits.slice(Math.max(0, point));
    const part = ratio(Number(rest), 10 ** rest.length);
    // Reduce the fraction before combining: 4503599627370495.5 = MAX_SAFE / 2.
    return Number.isSafeInteger(units) && part ? ratio(units * part[1] + part[0], part[1]) : null;
  }
  function whole(x) { return x && x[1] === 1 && !x[2] ? x[0] : NaN; }
  function axisOf(x) {
    if (!x || x === exactEuler || x.square) return NaN;
    if (!x[0]) return 0;
    return x[2] === 1 && (x[1] === 1 || x[1] === 2) ? (x[0] % 4) * (2 / x[1]) : NaN;
  }
  function degreeAxisOf(x) {
    const n = whole(x);
    return n % 90 === 0 ? (n % 360) / 90 : NaN;
  }
  function safePower(base, n) {
    let result = 1;
    while (n > 0) {
      if (n % 2) { result *= base; if (!Number.isSafeInteger(result)) return NaN; }
      n = Math.floor(n / 2);
      if (n) { base *= base; if (!Number.isSafeInteger(base)) return NaN; }
    }
    return result;
  }
  function perfectRoot(n, degree) {
    if (n < 0 && degree % 2 !== 1) return NaN;
    const x = Math.sign(n) * Math.round(Math.abs(n) ** (1 / degree));
    return safePower(x, degree) === n ? x : NaN;
  }
  function exactRoot(x, degree) {
    if (!x || !Number.isSafeInteger(degree) || !degree || x[2] % degree) return null;
    const n = perfectRoot(x[0], Math.abs(degree)), d = perfectRoot(x[1], Math.abs(degree));
    return degree > 0 ? ratio(n, d, x[2]/degree) : ratio(d, n, x[2]/degree);
  }
  function exactPower(x, exponent) {
    if (!x || !exponent || exponent[2]) return null;
    const [power, root] = exponent;
    if (root !== 1) {
      const rational = exactRoot(x, root);
      if (!rational) {
        return root === 2 && Math.abs(power) === 1 && !x[2] && x[0] > 0
          ? fromSquare(power === 1 ? x : ratio(x[1],x[0]), 1) : null;
      }
      x = rational;
    }
    const n = safePower(x[0], Math.abs(power)), d = safePower(x[1], Math.abs(power));
    return power >= 0 ? ratio(n, d, x[2]*power) : ratio(d, n, x[2]*power);
  }
  // A signed square is enough to recognize a standard inverse-trig input.
  // Keep only real square roots of bounded rationals and simple scaling;
  // this does not extend the proof into general irrational cancellation.
  function fromSquare(square, sign) {
    if (!square || square[2] || square[0] < 0) return null;
    const rational = exactRoot(square, 2);
    return rational ? ratio(sign*rational[0], rational[1]) : {square, sign};
  }
  function exactSquareRoot(x) {
    if (x.square) return null;
    return exactRoot(x, 2) || (!x[2] ? fromSquare(x, 1) : null);
  }
  function squareOf(x) { return x.square || (!x[2] ? ratio(x[0]*x[0], x[1]*x[1]) : null); }
  function signOf(x) { return x.square ? x.sign : Math.sign(x[0]); }
  function inverseProof(op, x) {
    const square = squareOf(x);
    if (!square) return null;
    const [n,d] = square, sign = signOf(x);
    if (!n) return op === 'acos' ? (degrees ? ratio(90) : ratio(1,2,1)) : ratio(0);
    let denominator;
    if (op === 'atan') {
      if (n === 1) denominator = d === 3 ? 6 : d === 1 ? 4 : 0;
      else if (n === 3 && d === 1) denominator = 3;
    } else {
      if (n === 1) denominator = d === 4 ? 6 : d === 2 ? 4 : d === 1 ? 2 : 0;
      else if (n === 3 && d === 4) denominator = 3;
    }
    if (!denominator) return null;
    const a = op === 'acos' ? denominator - 2*sign : sign;
    const b = op === 'acos' ? 2*denominator : denominator;
    return degrees ? ratio(180*a,b) : ratio(a,b,1);
  }
  function exactBinary(op, x, y) {
    // The numeric pass has already validated the base. A *proved* zero
    // exponent returns 1 with the calculator's existing power semantics.
    if (op === '^' && whole(y) === 0) return ratio(1);
    if (!x || !y || x === exactEuler || y === exactEuler) return null;
    if (op === '^') {
      if (y.square) return null;
      if (!x.square) return exactPower(x,y);
      const n = whole(y);
      return n % 2 === 0 ? exactPower(x.square,ratio(n/2)) : null;
    }
    if (op === 'ⁿ√') return y.square ? null : whole(x) === 2 ? exactSquareRoot(y) : exactRoot(y, whole(x));
    if (x.square || y.square) {
      if (op !== '*' && op !== '/') return null;
      return fromSquare(exactBinary(op,squareOf(x),squareOf(y)), signOf(x)*signOf(y));
    }
    if (op === '*' || op === '/') {
      const [a, b, p] = x, c = op === '*' ? y[0] : y[1], d = op === '*' ? y[1] : y[0];
      if (!d) return null;
      const g = gcd(a, d), h = gcd(c, b);
      return ratio((a/g)*(c/h), (b/h)*(d/g), p + (op === '*' ? y[2] : -y[2]));
    }
    if (x[0] && y[0] && x[2] !== y[2]) return null;
    const g = gcd(x[1], y[1]), a = x[0]*(y[1]/g), b = y[0]*(x[1]/g);
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || (op === 'mod' && !b)) return null;
    return ratio(op === '+' ? a+b : op === '-' ? a-b : modulo(a,b), x[1]*(y[1]/g), x[0] ? x[2] : y[2]);
  }
  function decimalPower(n) {
    let power = 0;
    while (n > 1 && n % 10 === 0) { n /= 10; power++; }
    return n === 1 ? power : NaN;
  }
  function exactUnary(op, x) {
    if (!x) return null;
    if (x === exactEuler) return op === 'ln' ? ratio(1) : null;
    if (inverseFunctions.has(op)) return inverseProof(op, x);
    if (x.square) {
      if (op === '-') return {square: x.square, sign: -x.sign};
      if (op === 'abs') return {square: x.square, sign: 1};
      if (op === '²') return x.square;
      if (op === '⁻¹') return fromSquare(ratio(x.square[1],x.square[0]),x.sign);
      return null;
    }
    const k = whole(x);
    if (op === '-') return [-x[0],x[1],x[2]];
    if (op === 'abs') return [Math.abs(x[0]),x[1],x[2]];
    if (op === '%') return exactBinary('/', x, [100,1,0]);
    if (op === '⁻¹') return ratio(x[1], x[0], -x[2]);
    if (op === '²' || op === '³') return exactPower(x, [op === '²' ? 2 : 3,1,0]);
    if (op === '!') return k >= 0 && k <= 18 ? ratio(factorial(k)) : null;
    if (op === 'sqrt') return exactSquareRoot(x);
    if (op === 'cbrt') return exactRoot(x, 3);
    if (inverseFor.has(op)) {
      const q = degrees ? degreeAxisOf(x) : axisOf(x);
      return Number.isInteger(q) && !(op === 'tan' && q % 2) ? ratio(quarterTurnValue(op, q)) : null;
    }
    if (op === 'ln' && k === 1) return ratio(0);
    if (op === 'log' && !x[2] && x[0] > 0) return ratio(decimalPower(x[0]) - decimalPower(x[1]));
    if (op === 'exp' && k === 0) return ratio(1);
    if (op === 'pow10' && Number.isSafeInteger(k)) return exactPower([10,1,0], x);
    return null;
  }
  function expressionProof(tokens, start = 0, end = tokens.length, knownX) {
    const xAt = tokens.indexOf('x', start);
    // Explicitly proven substitution values vary between terms. Never reuse
    // another term's proof or call an ordinary numerical probe exact.
    if (knownX && xAt !== -1 && xAt < end) return evaluate(tokens, undefined, true, start, end, knownX);
    let cache = proofCache.get(tokens);
    if (!cache) proofCache.set(tokens, cache = new Map());
    const key = (degrees ? 'd' : 'r') + start + ':' + end;
    if (!cache.has(key)) cache.set(key, evaluate(tokens, undefined, true, start, end));
    return cache.get(key);
  }
  function certifiedInteger(tokens, start = 0, end = tokens.length, knownX) {
    return whole(expressionProof(tokens, start, end, knownX));
  }
  function decimalLiteral(tokens, start, end) {
    let negative = false;
    while (start < end) {
      if (tokens[start] === '-' || tokens[start] === '−') { negative = !negative; start++; }
      else if (tokens[start] === '+') start++;
      else if (tokens[start] === '(' && tokens[end-1] === ')') { start++; end--; }
      else break;
    }
    if (end !== start+1 || typeof tokens[start] !== 'number') return null;
    const [mantissa, exponent] = numberSpellings.get(tokens)[start].toLowerCase().split('e');
    const [integer, fraction = ''] = mantissa.split('.');
    const full = (integer + fraction).replace(/^0+/, ''), digits = full.replace(/0+$/, '');
    const power = Number(exponent || 0) + full.length - digits.length - fraction.length;
    // An explicit spelling preserves significant digits past the safe
    // rational bound. This describes a literal, not an arithmetic result.
    return {fractional: Boolean(digits) && power < 0,
      key: !digits ? '0' : Number.isSafeInteger(power) ? (negative ? '-' : '') + digits + 'e' + power : null};
  }
  function fractionalLiteral(tokens, start, end) { return Boolean(decimalLiteral(tokens,start,end)?.fractional); }
  function differentDecimalLiterals(aTokens, bTokens) {
    const a = decimalLiteral(aTokens,0,aTokens.length)?.key, b = decimalLiteral(bTokens,0,bTokens.length)?.key;
    return Boolean(a && b && a !== b);
  }
  function integerOperand(value, tokens, start, end, knownX) {
    const exact = expressionProof(tokens,start,end,knownX);
    return exact ? whole(exact) : fractionalLiteral(tokens,start,end) ? NaN : value;
  }
  function summationBound(value, proof, tokens) {
    if (proof) return whole(proof);
    // Do not quietly accept an integer if an explicit out-of-proof decimal
    // may have lost a fractional part. Proven arithmetic still wins above.
    const spellings = numberSpellings.get(tokens);
    if (Number.isSafeInteger(value) && spellings.some((text,i) =>
      fractionalLiteral(tokens,i,i+1) && !literalRatio(text))) return NaN;
    return value;
  }
  function isRational(exact) {
    return exact && exact !== exactEuler && !exact.square && exact[2] === 0;
  }
  function rationalNumber(value, exact) {
    return isRational(exact) ? exact[0]/exact[1] : value;
  }
  function rationalValue(value, tokens, start, end, knownX) {
    // Do not perturb normal literals or estimate mathematical zero by size.
    if (end === start + 1 && typeof tokens[start] === 'number') return value;
    return rationalNumber(value, expressionProof(tokens, start, end, knownX));
  }

  function quarterTurnValue(name, turns) {
    const q = (turns % 4 + 4) % 4;
    if (name === 'sin') return [0, 1, 0, -1][q];
    if (name === 'cos') return [1, 0, -1, 0][q];
    if (q % 2) throw new CalculationError('domain');
    return 0;
  }
  function scientific(name, value, radianQuarterTurns) {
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
    if (!degrees) {
      return Number.isInteger(radianQuarterTurns) ? quarterTurnValue(name,radianQuarterTurns) : checked(Math[name](value));
    }
    const reduced = value % 360, turn = Math.round(reduced / 90);
    // Subtract the exact degree axis *before* converting the small residual.
    const residual = reduced - 90*turn;
    if (residual === 0) return quarterTurnValue(name,turn);
    const angle = residual * (Math.PI / 180), q = (turn % 4 + 4) % 4;
    if (name === 'tan') return checked(q % 2 ? -1/Math.tan(angle) : Math.tan(angle));
    const useCosine = name === 'sin' ? q % 2 : !(q % 2);
    const negative = name === 'sin' ? q >= 2 : q === 1 || q === 2;
    const magnitude = useCosine ? Math.cos(angle) : Math.sin(angle);
    return negative ? -magnitude : magnitude;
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

  // The same parser can establish small polynomials in x. Unsupported forms
  // fall back to the numerical derivative instead of guessing a zero slope.
  const unknownConstant = Symbol();
  const polynomialDegreeLimit = 12;
  const pZero = ratio(0), pOne = ratio(1);
  function polynomialConstant(x) { return [x || unknownConstant]; }
  function trimmed(coefficients) {
    while (coefficients.length > 1 && coefficients.at(-1)[0] === 0) coefficients.pop();
    return coefficients;
  }
  function polynomialMultiply(a, b) {
    if (a.length + b.length - 2 > polynomialDegreeLimit) return null;
    const coefficients = Array(a.length + b.length - 1).fill(pZero);
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
      if (a[i][0] === 0 || b[j][0] === 0) continue;
      if (a[i] === unknownConstant || b[j] === unknownConstant) {
        if (i+j) return null;
        coefficients[0] = unknownConstant;
        continue;
      }
      const old = coefficients[i+j];
      if (old !== unknownConstant) {
        coefficients[i+j] = exactBinary('+',old,exactBinary('*',a[i],b[j]));
        if (!coefficients[i+j]) return null;
      }
    }
    return trimmed(coefficients);
  }
  function polynomialBinary(op, a, b) {
    if (!a || !b) return null;
    if (op === '*') return polynomialMultiply(a,b);
    if (op === '^') {
      const power = b.length === 1 ? whole(b[0]) : NaN;
      if (!(power >= 0 && power <= polynomialDegreeLimit)) return null;
      let value = [pOne];
      for (let i=0;i<power;i++) if (!(value = polynomialMultiply(value,a))) return null;
      return value;
    }
    if (op === '/') {
      if (b.length !== 1 || !b[0][0]) return null;
      const value = a.map(x => x === unknownConstant ? x : exactBinary('/',x,b[0]));
      return value.every(Boolean) ? trimmed(value) : null;
    }
    if (op !== '+' && op !== '-') return null;
    const v = Array.from({length:Math.max(a.length,b.length)},(_,i) => {
      const x = a[i] || pZero, y = b[i] || pZero;
      return x === unknownConstant || y === unknownConstant ? unknownConstant : exactBinary(op,x,y);
    });
    return v.every(Boolean) ? trimmed(v) : null;
  }
  function polynomialUnary(op, a) {
    if (op === '-') return polynomialBinary('-', [pZero], a);
    if (op === '²' || op === '³') return polynomialBinary('^', a, [ratio(op === '²' ? 2 : 3)]);
    if (op === '%') return polynomialBinary('/', a, [ratio(100)]);
    return null;
  }

  function evaluate(tokens, variable, proof = false, start = 0, end = tokens.length, knownX) {
    let index = start, lastInverse, lastExponential;
    const polynomial = proof === 'polynomial';
    const proveUnary = polynomial ? polynomialUnary : exactUnary;
    const proveBinary = polynomial ? polynomialBinary : exactBinary;
    function take(...expected) {
      if (index >= end || !expected.includes(tokens[index])) return false;
      index++;
      return true;
    }
    function group() {
      const value = sum();
      if (!take(')')) throw new CalculationError('syntax');
      return value;
    }
    function wholeCall(call, l, r) {
      if (!call) return false;
      while (l < call.start && tokens[l] === '(' && tokens[r-1] === ')') { l++; r--; }
      return l === call.start && r === call.end;
    }
    function signedPrimary() {
      if (take('+')) return signedPrimary();
      if (take('-', '−')) { const x = signedPrimary(); return proof ? proveUnary('-',x) : -x; }
      return primary();
    }
    function primary() {
      const tokenStart = index, token = tokens[index++];
      if (typeof token === 'number') {
        if (!proof) return checked(token);
        const exact = literalRatio(numberSpellings.get(tokens)[index - 1]);
        return polynomial ? polynomialConstant(exact) : exact;
      }
      if (token === 'π' || token === 'pi') return polynomial ? polynomialConstant(null) : proof ? [1,1,1] : Math.PI;
      if (token === 'e') return polynomial ? polynomialConstant(null) : proof ? exactEuler : Math.E;
      if (token === 'x' && (proof || variable !== undefined)) return polynomial ? [pZero,pOne] : proof ? knownX || null : variable;
      if (token === '(') return group();
      if (token === '√' || token === '∛') {
        const fn = token === '√' ? 'sqrt' : 'cbrt', from = index, arg = signedPrimary();
        if (proof) return proveUnary(fn, arg);
        return scientific(fn, rationalValue(arg,tokens,from,index,knownX));
      }
      if (scientificKeys.has(token) && take('(')) {
        const from = index, value = group(), to = index - 1;
        // Forward composition is exact only when the already-validated
        // inverse call is the entire argument, possibly with extra groups.
        if (!polynomial && lastInverse && inverseFor.get(token) === lastInverse.name && wholeCall(lastInverse,from,to))
          return lastInverse.input;
        const axis = !proof && !degrees && inverseFor.has(token) ? axisOf(expressionProof(tokens,from,to,knownX)) : NaN;
        const exactDomain = !proof && ['sqrt','ln','log','cbrt','asin','acos'].includes(token);
        const argument = exactDomain ? rationalValue(value,tokens,from,to,knownX) : value;
        const result = proof ? proveUnary(token,value) : scientific(token,argument,axis);
        if (inverseFunctions.has(token)) lastInverse = {name: token, start: tokenStart, end: index, input: argument};
        if (!proof && token === 'exp') lastExponential = {start: tokenStart, end: index, input: value};
        return result;
      }
      throw new CalculationError('syntax');
    }
    function unary() {
      if (take('+')) return unary();
      if (take('-', '−')) { const x = unary(); return proof ? proveUnary('-',x) : -x; }
      const operandStart = index;
      let value = primary();
      while (take('²', '³', '!', '%', '⁻¹')) {
        const postfix = tokens[index - 1];
        if (proof) value = proveUnary(postfix, value);
        else if (postfix === '!') value = factorial(integerOperand(value,tokens,operandStart,index-1,knownX));
        else if (postfix === '%') value /= 100;
        else if (postfix === '⁻¹') value = divide(1,rationalValue(value,tokens,operandStart,index-1,knownX));
        else value = checked(value ** (postfix === '²' ? 2 : 3));
      }
      if (take('^')) {
        const right = index, y = unary();
        if (proof) value = proveBinary('^',value,y);
        else {
          const base = rationalValue(value,tokens,operandStart,right-1,knownX);
          const power = rationalValue(y,tokens,right,index,knownX);
          if (base < 0 && Number.isInteger(power) && fractionalLiteral(tokens,right,index)) throw new CalculationError('domain');
          value = checked(base ** power);
        }
      }
      else if (take('ⁿ√')) {
        const right = index, y = unary();
        value = proof ? proveBinary('ⁿ√',value,y) : root(rationalValue(value,tokens,operandStart,right-1,knownX),
          rationalValue(y,tokens,right,index,knownX));
      }
      return value;
    }
    function product() {
      const from = index;
      let value = unary();
      while (index < end) {
        if (take('*', '×') || implicitFactors.has(tokens[index])) {
          const y = unary(); value = proof ? proveBinary('*',value,y) : checked(value*y);
        } else if (take('/', '÷')) {
          const right = index, y = unary();
          value = proof ? proveBinary('/',value,y) : divide(value,rationalValue(y,tokens,right,index,knownX));
        } else if (take('mod')) {
          const right = index, y = unary();
          if (proof) value = proveBinary('mod',value,y);
          else {
            const leftExact = expressionProof(tokens,from,right-1,knownX);
            const rightExact = expressionProof(tokens,right,index,knownX);
            // Take the remainder on a common integer denominator before
            // rounding either operand; unknown proofs keep the old fallback.
            const exact = isRational(leftExact) && isRational(rightExact) ? exactBinary('mod',leftExact,rightExact) : null;
            value = exact ? exact[0]/exact[1] : modulo(rationalNumber(value,leftExact),rationalNumber(y,rightExact));
          }
        } else {
          break;
        }
      }
      return value;
    }
    function sum() {
      const from = index;
      let value = product();
      while (index < end) {
        if (take('+')) { const y = product(); value = proof ? proveBinary('+',value,y) : checked(value+y); }
        else if (take('-', '−')) {
          const last = lastExponential, right = index, y = product();
          if (proof) value = proveBinary('-',value,y);
          // Only the entire checked exp call and an exact unit are folded.
          else if (y === 1 && wholeCall(last,from,right-1) && certifiedInteger(tokens,right,index,knownX) === 1)
            value = checked(Math.expm1(last.input));
          else if (value === 1 && wholeCall(lastExponential,right,index) && certifiedInteger(tokens,from,right-1,knownX) === 1)
            value = checked(-Math.expm1(lastExponential.input));
          else value = checked(value-y);
        } else break;
      }
      return value;
    }

    const answer = sum();
    if (index !== end) throw new CalculationError('syntax');
    return answer;
  }

  function polynomialSlope(coefficients, point, atPoint) {
    if (!coefficients) return NaN;
    if (coefficients.length === 1) return 0;
    // Horner over certified rational coefficients can return a proven zero
    // even when finite differences around an expanded polynomial cancel.
    let exact = pZero, value = 0;
    for (let i=coefficients.length-1;i>0;i--) {
      const term = coefficients[i];
      exact = atPoint ? exactBinary('+',exactBinary('*',exact,atPoint),exactBinary('*',term,ratio(i))) : null;
      value = value * point + i*(term[0]/term[1]);
    }
    if (exact && !exact[2] && !exact.square) return exact[0]/exact[1];
    return Number.isFinite(value) && value !== 0 ? value : NaN;
  }

  function gaussianProfile(tokens) {
    const exp = tokens.indexOf('exp');
    if (exp < 0 || tokens[exp+1] !== '(' || tokens.at(-1) !== ')' ||
        (exp && (tokens[exp-1] !== '*' && tokens[exp-1] !== '×'))) return null;
    // A single exp of a verified concave quadratic, optionally multiplied
    // by a polynomial. No assumptions about unrelated narrow features.
    let depth = 1, end = exp+2;
    for (;end < tokens.length;end++) {
      if (tokens[end] === '(') depth++;
      else if (tokens[end] === ')' && !--depth) break;
    }
    if (end !== tokens.length-1 || (exp && !evaluate(tokens,undefined,'polynomial',0,exp-1))) return null;
    const q = evaluate(tokens,undefined,'polynomial',exp+2,end);
    if (!q || q.length !== 3 || q[0] === unknownConstant || !(q[2][0] < 0)) return null;
    const curvature = -q[2][0]/q[2][1];
    return {center: (q[1][0]/q[1][1])/(2*curvature), width: 1/Math.sqrt(curvature), exponent: exp ? null : q};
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

  function integral(fn, a, b, dependsOnX, peak, aProof, bProof, distinctDecimals) {
    if (a === b) {
      // Distinct entered endpoints can round to the same Number. Check both
      // as entered so an exact pole at either endpoint is not treated as zero area.
      fn(a,aProof); fn(b,bProof);
      if (distinctDecimals) throw new CalculationError('numeric');
      return 0;
    }
    if (!dependsOnX) {
      const value = fn(a,aProof), width = b - a;
      // A finite constant area can still exist if the raw width overflows.
      return checked(Number.isFinite(width) ? width*value : b*value-a*value);
    }
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const pieceCount = 8;
    const step = checked(hi - lo) / pieceCount;
    let evaluations = 0;

    function sample(x, endpoint) {
      if (++evaluations > 8192) throw new CalculationError('numeric');
      return fn(x,endpoint);
    }

    function estimate(first, last, fa, fb) {
      const width = last - first;
      let coarse = fa * integralCoarse[0] + fb * integralCoarse[0];
      let fine = fa * integralFine[0] + fb * integralFine[0];
      let magnitude = (Math.abs(fa)*1e-10 + Math.abs(fb)*1e-10)*integralFine[0];
      for (let i = 1; i < integralOrder; i++) {
        const value = sample(first + width * integralNodes[i]);
        fine += value * integralFine[i];
        magnitude += Math.abs(value)*1e-10*integralFine[i];
        if (i % 2 === 0) coarse += value * integralCoarse[i / 2];
      }
      const value = checked(width * fine);
      return {first, last, fa, fb, value, tolerance: width*magnitude, error: Math.abs(value - checked(width * coarse))};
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
      return {left, right, value, error, tolerance: left.tolerance+right.tolerance, depth};
    }

    const cuts = new Set([hi]);
    for (let piece=1;piece<pieceCount;piece++) {
      const x = lo + piece*step;
      if (x > lo && x < hi) cuts.add(x);
    }
    if (peak) {
      const {center,width} = peak;
      if (center >= lo && center <= hi && center-width === center && center+width === center)
        throw new CalculationError('numeric');
      for (const radius of [-6,-3,-1,0,1,3,6]) {
        const x = center+radius*width;
        if (x > lo && x < hi) cuts.add(x);
      }
    }
    const panels = [];
    let first = lo;
    let fa = sample(lo,a < b ? aProof : bProof);
    for (const last of [...cuts].sort((a,b) => a-b)) {
      const fb = sample(last,last === hi ? (a < b ? bProof : aProof) : undefined);
      panels.push(panel(estimate(first, last, fa, fb), 0));
      first = last;
      fa = fb;
    }

    for (;;) {
      let result = 0;
      let correction = 0;
      let error = 0, tolerance = 0;
      let worst = 0;

      for (let i = 0; i < panels.length; i++) {
        const p = panels[i];
        const next = result + p.value;
        // Preserve small areas when positive and negative contributions cancel.
        correction += Math.abs(result) >= Math.abs(p.value) ? (result - next) + p.value : (p.value - next) + result;
        result = next;
        error += p.error;
        tolerance += p.tolerance;
        if (p.error > panels[worst].error) worst = i;
      }
      result = checked(result + correction);

      // Scale the error budget by absolute area, not a fixed unit-sized
      // floor or a cancelling signed sum. Never treat infinity as tolerance.
      if (!Number.isFinite(tolerance)) throw new CalculationError('numeric');
      if (error <= tolerance) return a < b ? result : -result;

      const {left, right, depth} = panels[worst];
      if (depth >= 20) throw new CalculationError('numeric');
      panels.splice(worst, 1, panel(left, depth + 1), panel(right, depth + 1));
    }
  }

  function derivative(fn, point, dependsOnX, tokens, atPoint, peak) {
    const value = fn(point,atPoint);
    if (!dependsOnX) return 0;
    const slope = polynomialSlope(evaluate(tokens,undefined,'polynomial'),point,atPoint);
    if (Number.isFinite(slope)) return slope;
    if (peak?.exponent) {
      // exp of a proven polynomial is smooth. The chain rule can establish
      // its stationary point exactly; equal rounded probes cannot do that.
      const exponentSlope = polynomialSlope(peak.exponent,point,atPoint);
      if (exponentSlope === 0) return 0;
      const derivative = exponentSlope * value;
      if (value > 0 && Number.isFinite(derivative)) return derivative;
    }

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
    if (peak && Math.abs(point-peak.center) <= 6*peak.width) step = Math.min(step,0.02*peak.width);
    let far, boundaryError;
    for (let attempt=0;attempt<=12;attempt++,step/=4) {
      try { far = probes(2*step); break; }
      catch (error) {
        if (!(error instanceof CalculationError) || !['domain','divide_zero'].includes(error.message)) throw error;
        boundaryError = error;
      }
    }
    if (!far) throw boundaryError || new CalculationError('numeric');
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
    let sum = 0, correction = 0, scale = 1, residual = 0;
    function scaled(value) {
      if (scale === 1) return value;
      const small = value / scale;
      residual += value - small * scale; // retain underflow-level discarded bits
      return small;
    }
    function compensation(term, next) {
      return Math.abs(sum) >= Math.abs(term) ? (sum - next) + term : (term - next) + sum;
    }
    for (let offset = 0; offset <= b - a; offset++) {
      const x = a + offset, raw = fn(x,ratio(x));
      let term = scaled(raw), next = sum + term, lost = compensation(term,next);
      if (!Number.isFinite(next) || !Number.isFinite(correction + lost)) {
        // The terms themselves were already validated. One power-of-two
        // rescale bounds even 10,000 terms, without visiting any term twice.
        if (scale !== 1) throw new CalculationError('overflow');
        scale = 16384;
        sum = scaled(sum); correction = scaled(correction); term = scaled(raw);
        next = sum + term; lost = compensation(term,next);
      }
      correction = checked(correction + lost);
      sum = checked(next);
    }
    return checked((sum + correction) * scale + residual);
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
    // Do not render a large fractional Number as a different integer.
    // Keep the shortest round-trip value when display rounding loses that fraction.
    const rounded = Number(answer.toPrecision(approximate ? 10 : 15));
    const number = !approximate && (Number.isSafeInteger(answer) ||
      (Math.abs(answer) >= 1e14 && !Number.isInteger(answer) && Number.isInteger(rounded)))
      ? String(answer) : String(rounded);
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
    answerTokens = undefined;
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
        const tokens = tokenize(input.value);
        answer = evaluate(tokens);
        answerTokens = tokens;
        approximate = false;
      } else {
        answerTokens = undefined;
        target = lower;
        const lowerTokens = tokenize(lower.value);
        let a = evaluate(lowerTokens), b, upperTokens;
        if (operation !== 'derivative') {
          target = upper;
          upperTokens = tokenize(upper.value);
          b = evaluate(upperTokens);
        }
        target = mathFunction;
        const tokens = tokenize(mathFunction.value);
        const aProof = expressionProof(lowerTokens), bProof = upperTokens && expressionProof(upperTokens);
        const fn = (x, knownX) => evaluate(tokens,x,false,0,tokens.length,knownX);
        if (operation === 'integral') answer = integral(fn,a,b,tokens.includes('x'),gaussianProfile(tokens),aProof,bProof,
          a === b && differentDecimalLiterals(lowerTokens,upperTokens));
        else if (operation === 'derivative') answer = derivative(fn,a,tokens.includes('x'),tokens,aProof,gaussianProfile(tokens));
        else {
          a = summationBound(a,aProof,lowerTokens); b = summationBound(b,bProof,upperTokens);
          if (!Number.isSafeInteger(a)) { target = lower; throw new CalculationError('sum_bounds'); }
          if (!Number.isSafeInteger(b) || b < a || b - a >= 10000) { target = upper; throw new CalculationError('sum_bounds'); }
          answer = summation(fn,a,b);
        }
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

  function moduloContinuation(exact) {
    if (!isRational(exact) || exact[1] === 1) return null;
    const [n,d] = exact, decimal = String(Math.abs(n)/d);
    const literal = literalRatio(decimal);
    // Keep the familiar decimal when it proves the same value; otherwise
    // reuse the exact fraction rather than a rounded display or binary value.
    if (literal?.[0] === Math.abs(n) && literal[1] === d) return n < 0 ? '(-' + decimal + ')' : decimal;
    return '(' + n + '/' + d + ')';
  }

  function prepareInsertion(key) {
    const end = input.value.length;
    const [start, stop] = selectionIn(input);
    if (operation || !submitted || input.hasAttribute('aria-invalid') ||
        start !== end || stop !== end) return;
    const action = key.trim();
    if (continuation.test(action)) {
      const proof = answerTokens && expressionProof(answerTokens);
      const integer = whole(proof), prior = Number.isSafeInteger(integer) ? integer : answer;
      const rational = action === 'mod' ? moduloContinuation(proof) : null;
      input.value = rational ?? (prior < 0 ? '(' + prior + ')' : String(prior));
    } else input.value = '';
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

  function focusMouseEditor() {
    if (document.activeElement === editor) return;
    const [start, end] = selectionIn(editor);
    editor.focus({preventScroll: true});
    editor.setSelectionRange(start, end);
    editorSelections.set(editor, [start, end]);
  }

  form.addEventListener('pointerdown', event => {
    const button = event.target.closest('button');
    mouseButton = event.pointerType === 'mouse' && event.button === 0 ? button : null;
    if (button && document.activeElement === editor) {
      rememberSelection(editor);
      if (mouseButton) event.preventDefault();
    }
  });
  form.addEventListener('pointercancel', () => { mouseButton = null; });
  form.addEventListener('click', event => {
    const button = event.target.closest('button');
    const mouse = button && button === mouseButton && event.detail > 0;
    mouseButton = null;
    if (!button) return;
    if (button === shiftButton) {
      shifted = !shifted;
      refreshKeys();
      if (mouse) focusMouseEditor();
      return;
    }
    const {calcAngle, calcKey, shiftKey} = button.dataset;
    if (calcAngle) {
      degrees = calcAngle === 'deg';
      angleButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
      if (submitted) calculate();
      if (mouse) focusMouseEditor();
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
    if (mouse) focusMouseEditor();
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
