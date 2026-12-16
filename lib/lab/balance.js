/**
 * موازنة المعادلات الكيميائية — حساب حقيقي مش تخمين.
 *
 * بيقرا الصيغة بالحالات اللي الطالب بيكتبها فعلًا: (s) (l) (g) (aq)،
 * الهيدرات CuSO4·5H2O، الشحنات Fe3+ و SO4^2-، والأقواس المتداخلة.
 * الحساب كله بأرقام كسرية دقيقة (BigInt) فالكسور اللي بتطلع في النص
 * بتتحول لأعداد صحيحة من غير أي تقريب.
 */

import { ELEMENTS } from './elements.js';

const SYMBOLS = new Set(ELEMENTS.map((element) => element.symbol));

/* ---------------------------- أرقام كسرية دقيقة ---------------------------- */

const ZERO = { n: 0n, d: 1n };

function bigGcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
}

function rat(n, d) {
  if (d === 0n) throw new Error('قسمة على صفر');
  let num = n;
  let den = d;
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = bigGcd(num, den) || 1n;
  return { n: num / g, d: den / g };
}

const rAdd = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
const rSub = (a, b) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
const rMul = (a, b) => rat(a.n * b.n, a.d * b.d);
const rDiv = (a, b) => rat(a.n * b.d, a.d * b.n);
const rIsZero = (a) => a.n === 0n;
const rSign = (a) => (a.n > 0n ? 1 : a.n < 0n ? -1 : 0);

function lcmBig(a, b) {
  if (a === 0n || b === 0n) return 0n;
  const g = bigGcd(a, b);
  return (a / g) * b;
}

/* ------------------------------- قراءة الصيغة ------------------------------- */

function blank(text) {
  return !String(text || '').replace(/\s+/g, '');
}

/**
 * قراءة مركّب واحد. بترجع:
 *  counts: عدد ذرات كل عنصر
 *  charge: الشحنة (0 لو مفيش)
 *  segments: قطع للعرض (نص + رقم صغير) عشان الواجهة ترسمها زي الكتاب
 * أو { error, index } و index هو مكان الغلط بالحرف في النص اللي الطالب كتبه.
 */
export function parseSpecies(raw, offset = 0) {
  const original = String(raw ?? '');
  let start = 0;
  let end = original.length;
  while (start < end && /\s/.test(original[start])) start += 1;
  while (end > start && /\s/.test(original[end - 1])) end -= 1;
  if (start >= end) return { error: 'في مركّب فاضي بين علامات +.', index: offset + start };

  let text = original.slice(start, end);
  let base = start;

  const fail = (message, localIndex) => ({ error: message, index: offset + base + localIndex });

  // معامل قبل المركّب: الطالب بيكتبه أحيانًا وبنبقى متجاهلينه
  let lead = 0;
  while (lead < text.length && /\d/.test(text[lead])) lead += 1;
  if (lead > 0 && lead < text.length && /[A-Za-z([\]]/.test(text[lead])) {
    text = text.slice(lead);
    base += lead;
  }

  const segments = [];

  // الحالة الفيزيائية في الآخر: (s) (l) (g) (aq)
  let state = '';
  const stateMatch = text.match(/\((s|l|g|aq)\)\s*$/i);
  if (stateMatch) {
    state = stateMatch[0].trim();
    text = text.slice(0, text.length - stateMatch[0].length);
  }

  // الشحنة في الآخر: + ، - ، 3+ ، ^2- ، -2
  let charge = 0;
  let chargeText = '';
  const chargeMatch = readCharge(text);
  if (chargeMatch) {
    charge = chargeMatch.charge;
    chargeText = chargeMatch.text;
    text = text.slice(0, text.length - chargeMatch.text.length);
  }

  if (!text) return fail('المركّب ده مفيهوش أي عنصر.', 0);

  const counts = {};
  const add = (target, element, amount) => {
    target[element] = (target[element] || 0) + amount;
  };

  // الهيدرات: CuSO4·5H2O — كل جزء بعد النقطة بيتضرب في الرقم اللي قبله
  const pieces = [];
  let pieceStart = 0;
  for (let i = 0; i < text.length; i += 1) {
    if ('·.*'.includes(text[i])) {
      pieces.push({ body: text.slice(pieceStart, i), at: pieceStart });
      pieces.push({ dot: true, at: i });
      pieceStart = i + 1;
    }
  }
  pieces.push({ body: text.slice(pieceStart), at: pieceStart });

  const groupStack = [{}];
  let sawElement = false;

  for (const piece of pieces) {
    if (piece.dot) {
      segments.push({ text: '·' });
      continue;
    }
    let body = piece.body;
    let localBase = piece.at;
    let multiplier = 1;
    if (localBase > 0) {
      const digits = body.match(/^\d+/);
      if (digits) {
        multiplier = Number(digits[0]);
        if (!multiplier) return fail('الرقم اللي قبل نقطة الهيدرات لازم يكون أكبر من صفر.', localBase);
        segments.push({ text: digits[0] });
        body = body.slice(digits[0].length);
        localBase += digits[0].length;
      }
    }
    if (!body) return fail('في نقطة هيدرات من غير مركّب بعدها.', localBase);

    let i = 0;
    while (i < body.length) {
      const ch = body[i];

      if (ch === '(' || ch === '[') {
        groupStack.push({});
        segments.push({ text: ch });
        i += 1;
        continue;
      }

      if (ch === ')' || ch === ']') {
        if (groupStack.length === 1) {
          return fail(`في قوس مقفول «${ch}» من غير ما يتفتح.`, localBase + i);
        }
        const openChar = ch === ')' ? '(' : '[';
        if (!segments.length) return fail('قوس غلط.', localBase + i);
        const group = groupStack.pop();
        i += 1;
        let digits = '';
        while (i < body.length && /\d/.test(body[i])) {
          digits += body[i];
          i += 1;
        }
        segments.push({ text: ch });
        if (digits) segments.push({ text: digits, sub: true });
        const factor = digits ? Number(digits) : 1;
        for (const [element, amount] of Object.entries(group)) {
          add(groupStack[groupStack.length - 1], element, amount * factor * multiplier);
        }
        void openChar;
        continue;
      }

      if (/[A-Z]/.test(ch)) {
        let symbol = ch;
        let j = i + 1;
        while (j < body.length && /[a-z]/.test(body[j])) {
          symbol += body[j];
          j += 1;
        }
        if (!SYMBOLS.has(symbol)) {
          return fail(`العنصر «${symbol}» مش موجود في الجدول الدوري — راجع الرمز.`, localBase + i);
        }
        let digits = '';
        while (j < body.length && /\d/.test(body[j])) {
          digits += body[j];
          j += 1;
        }
        const amount = digits ? Number(digits) : 1;
        if (!amount) return fail(`الرقم تحت «${symbol}» لازم يكون أكبر من صفر.`, localBase + i);
        add(groupStack[groupStack.length - 1], symbol, amount * multiplier);
        segments.push({ text: symbol });
        if (digits) segments.push({ text: digits, sub: true });
        sawElement = true;
        i = j;
        continue;
      }

      if (/\d/.test(ch)) {
        return fail(`الرقم «${ch}» مش متحط على عنصر أو قوس.`, localBase + i);
      }

      if (/[a-z]/.test(ch)) {
        return fail(`الحرف «${ch}» لازم يكون مع رمز عنصر بحرف كبير قبله (زي Cl أو Na).`, localBase + i);
      }

      return fail(`الرمز «${ch}» مش مفهوم في الصيغة.`, localBase + i);
    }
  }

  if (groupStack.length !== 1) {
    return fail('في قوس مفتوح من غير ما يتقفل.', text.lastIndexOf('(') >= 0 ? text.lastIndexOf('(') : 0);
  }
  if (!sawElement) return fail('المركّب ده مفيهوش أي عنصر.', 0);

  if (chargeText) segments.push({ text: chargeText, sup: true });
  if (state) segments.push({ text: state });

  return { counts: groupStack[0], charge, segments, formula: text + chargeText + state };
}


/**
 * الشحنة الأيونية في آخر المركّب. الفرق المهم: الرقم اللي بعد العنصر عادةً
 * رقم صغير (MnO4) مش شحنة، إلا لو الصيغة كلها عنصر واحد (Fe3+).
 */
function readCharge(text) {
  let match = text.match(/\^(\d*)([+-])$/);
  if (match) {
    const sign = match[2] === '+' ? 1 : -1;
    return { charge: sign * (match[1] ? Number(match[1]) : 1), text: match[0] };
  }
  match = text.match(/([+-])(\d+)$/);
  if (match) {
    const sign = match[1] === '+' ? 1 : -1;
    return { charge: sign * Number(match[2]), text: match[0] };
  }
  match = text.match(/([+-])$/);
  if (!match) return null;
  const sign = match[1] === '+' ? 1 : -1;
  const before = text.slice(0, text.length - 1);
  const digits = before.match(/\d+$/);
  if (digits) {
    const base = before.slice(0, before.length - digits[0].length);
    if (/^[A-Z][a-z]?$/.test(base)) return { charge: sign * Number(digits[0]), text: digits[0] + match[1] };
    if (digits[0].length >= 2) {
      const last = digits[0].slice(-1);
      return { charge: sign * Number(last), text: last + match[1] };
    }
  }
  return { charge: sign, text: match[1] };
}

/** قراءة صيغة لوحدها (من غير شحنات أو حالات) — للاختبارات والأدوات. */
export function parseFormula(raw) {
  const parsed = parseSpecies(raw);
  if (parsed.error) return { error: parsed.error, index: parsed.index };
  return { counts: parsed.counts, segments: parsed.segments };
}

/* -------------------------------- فضاء العدم -------------------------------- */

function rref(matrix, n) {
  const m = matrix.length;
  const M = matrix.map((row) => row.map((value) => rat(BigInt(value), 1n)));
  const pivots = [];
  let row = 0;
  for (let col = 0; col < n && row < m; col += 1) {
    let found = -1;
    for (let k = row; k < m; k += 1) {
      if (!rIsZero(M[k][col])) {
        found = k;
        break;
      }
    }
    if (found === -1) continue;
    [M[row], M[found]] = [M[found], M[row]];
    const pivot = M[row][col];
    for (let j = 0; j < n; j += 1) M[row][j] = rDiv(M[row][j], pivot);
    for (let k = 0; k < m; k += 1) {
      if (k === row || rIsZero(M[k][col])) continue;
      const factor = M[k][col];
      for (let j = 0; j < n; j += 1) M[k][j] = rSub(M[k][j], rMul(factor, M[row][j]));
    }
    pivots.push(col);
    row += 1;
  }
  return { M, pivots };
}

/** متجهات أساس فضاء العدم (حلول المعادلة المتجانسة) بأرقام كسرية. */
function nullBasis(matrix, n) {
  const { M, pivots } = rref(matrix, n);
  const free = [];
  for (let col = 0; col < n; col += 1) if (!pivots.includes(col)) free.push(col);
  const basis = free.map((freeCol) => {
    const vector = new Array(n).fill(ZERO);
    vector[freeCol] = rat(1n, 1n);
    pivots.forEach((pivotCol, index) => {
      vector[pivotCol] = { n: -M[index][freeCol].n, d: M[index][freeCol].d };
    });
    return vector;
  });
  return { basis, free, pivots };
}

/** تحويل متجه كسري لعدد صحيح موجب، أو null لو مستحيل. */
function toPositiveIntegers(vector) {
  if (!vector.some((value) => !rIsZero(value))) return null;
  const sign = vector.find((value) => !rIsZero(value));
  const factor = rSign(sign) < 0 ? -1n : 1n;
  let denominator = 1n;
  for (const value of vector) denominator = lcmBig(denominator, value.d);
  const ints = vector.map((value) => (value.n * factor * (denominator / value.d)));
  if (ints.some((value) => value <= 0n)) return null;
  let divisor = 0n;
  for (const value of ints) divisor = bigGcd(divisor, value);
  if (divisor === 0n) return null;
  return ints.map((value) => value / divisor);
}

/** البحث عن تركيبة موجبة من متجهات الأساس (لو فيه أكتر من حل). */
function positiveCombination(basis, n) {
  if (!basis.length) return null;
  if (basis.length === 1) return toPositiveIntegers(basis[0]);

  const limit = basis.length <= 3 ? 5 : 3;
  let best = null;
  const pick = new Array(basis.length).fill(0);

  const walk = (index) => {
    if (best) return;
    if (index === basis.length) {
      if (pick.every((value) => value === 0)) return;
      const combined = new Array(n).fill(ZERO);
      pick.forEach((factor, k) => {
        if (!factor) return;
        for (let j = 0; j < n; j += 1) {
          combined[j] = rAdd(combined[j], rMul(basis[k][j], rat(BigInt(factor), 1n)));
        }
      });
      const ints = toPositiveIntegers(combined);
      if (ints) {
        const size = ints.reduce((sum, value) => sum + value, 0n);
        if (!best || size < best.size) best = { ints, size };
      }
      return;
    }
    for (let factor = -limit; factor <= limit; factor += 1) {
      pick[index] = factor;
      walk(index + 1);
      if (best) return;
    }
    pick[index] = 0;
  };
  walk(0);
  return best ? best.ints : null;
}

/* ------------------------------ قراءة المعادلة ------------------------------ */

const ARROWS = ['⇌', '⟶', '→', '->', '=>', '='];

function findArrow(text) {
  for (const arrow of ARROWS) {
    const at = text.indexOf(arrow);
    if (at >= 0) return { at, arrow };
  }
  return null;
}

/** تقسيم طرف لمركّبات، مع الفرق بين علامة + اللي بين مركّبين وشحنة زي Fe3+. */
function splitSide(side) {
  const parts = [];
  let buffer = '';
  let bufferStart = 0;
  for (let i = 0; i < side.length; i += 1) {
    const ch = side[i];
    if (ch === '+') {
      let next = i + 1;
      while (next < side.length && /\s/.test(side[next])) next += 1;
      const prev = side[i - 1];
      const isCharge = Boolean(prev) && /[A-Za-z0-9)\]\^]/.test(prev) && (next >= side.length || side[next] === '+');
      if (isCharge) {
        buffer += ch;
        continue;
      }
      parts.push({ text: buffer, start: bufferStart });
      buffer = '';
      bufferStart = i + 1;
      continue;
    }
    buffer += ch;
  }
  parts.push({ text: buffer, start: bufferStart });
  return parts;
}

function sideSpecies(side, offset) {
  if (blank(side)) return { error: 'في طرف فاضي في المعادلة.', index: offset };
  const parts = splitSide(side);
  for (const part of parts) {
    if (!part.text.trim()) {
      const plusAt = part.start > 0 ? offset + part.start - 1 : offset + part.start;
      return { error: 'في علامة + زيادة — مركّب ناقص قبلها أو بعدها.', index: plusAt };
    }
  }
  const species = [];
  for (const part of parts) {
    const parsed = parseSpecies(part.text, offset + part.start);
    if (parsed.error) return { error: parsed.error, index: parsed.index };
    species.push(parsed);
  }
  return { species };
}

/** الأرقام اللي على الطرفين لعنصر معين مع معاملات معينة. */
function totals(species, leftCount, coefficients, element) {
  let left = 0;
  let right = 0;
  species.forEach((item, index) => {
    const amount = (item.counts[element] || 0) * Number(coefficients[index]);
    if (index < leftCount) left += amount;
    else right += amount;
  });
  return { left, right };
}

/**
 * موازنة معادلة كاملة: "C3H8 + O2 -> CO2 + H2O"
 * لو مش ممكن تتوازن، الرسالة بتقول العنصر المسؤول والفرق بالظبط.
 */
export function balanceEquation(input) {
  const text = String(input ?? '').trim();
  if (!text) return { error: 'اكتب المعادلة الأول.' };

  const arrow = findArrow(text);
  if (!arrow) {
    return { error: 'المعادلة لازم يكون فيها سهم «->» بين المتفاعلات والنواتج.', index: null };
  }
  const rest = text.slice(arrow.at + arrow.arrow.length);
  const another = findArrow(rest);
  if (another) {
    return { error: 'في أكتر من سهم في المعادلة — سهم واحد بس بين الطرفين.', index: arrow.at + arrow.arrow.length + another.at };
  }

  const leftRaw = text.slice(0, arrow.at);
  const rightRaw = rest;
  const rightOffset = arrow.at + arrow.arrow.length;

  const left = sideSpecies(leftRaw, 0);
  if (left.error) return { error: left.error, errorIndex: left.index, errorFormula: text };
  const right = sideSpecies(rightRaw, rightOffset);
  if (right.error) return { error: right.error, errorIndex: right.index, errorFormula: text };

  const species = [...left.species, ...right.species];
  const leftCount = left.species.length;
  const elements = [...new Set(species.flatMap((item) => Object.keys(item.counts)))].sort();

  // عنصر موجود في طرف واحد بس: مفيش أي موازنة تنفع
  const oneSided = elements.filter((element) => {
    const onLeft = left.species.some((item) => item.counts[element]);
    const onRight = right.species.some((item) => item.counts[element]);
    return !onLeft || !onRight;
  });
  if (oneSided.length) {
    const element = oneSided[0];
    const where = left.species.some((item) => item.counts[element]) ? 'المتفاعلات' : 'النواتج';
    return {
      error: `العنصر ${element} موجود في ${where} بس، فمستحيل يتساوى على الطرفين.`,
      element,
      diagnosis: `العنصر ${element} مش موجود في الطرف التاني خالص — يا إما ناقص مركّب، يا إما الصيغة غلط.`,
      missingElements: oneSided,
    };
  }

  const rows = elements.map((element) =>
    species.map((item, index) => {
      const count = item.counts[element] || 0;
      return index < leftCount ? count : -count;
    })
  );

  const hasCharge = species.some((item) => item.charge);
  if (hasCharge) {
    rows.push(
      species.map((item, index) => {
        const charge = item.charge || 0;
        return index < leftCount ? charge : -charge;
      })
    );
  }

  const { basis } = nullBasis(rows, species.length);
  let coefficients = positiveCombination(basis, species.length);

  if (!coefficients) {
    // تشخيص: نجرب نشيل عنصر واحد ونشوف المعادلة بتتوازن ولا لأ
    let culprit = null;
    for (let skip = 0; skip < rows.length; skip += 1) {
      const reduced = rows.filter((_, index) => index !== skip);
      const attempt = positiveCombination(nullBasis(reduced, species.length).basis, species.length);
      if (attempt) {
        culprit = { element: elements[skip], coefficients: attempt };
        break;
      }
    }
    if (culprit) {
      const element = culprit.element;
      const { left: leftTotal, right: rightTotal } = totals(species, leftCount, culprit.coefficients, element);
      return {
        error: `المعادلة مش بتتوازن: العنصر ${element} بيطلع ${leftTotal} في المتفاعلات و${rightTotal} في النواتج.`,
        element,
        diagnosis: `لو وزنّا باقي العناصر، ${element} هيفضل زيادة ${Math.abs(leftTotal - rightTotal)} على ${leftTotal > rightTotal ? 'المتفاعلات' : 'النواتج'} — راجع صيغة مركّب فيه ${element}.`,
        imbalance: { element, left: leftTotal, right: rightTotal },
        steps: elements.map((item) => ({ element: item, ...totals(species, leftCount, culprit.coefficients, item) })),
      };
    }
    // مفيش عنصر واحد مسؤول: نجرب كل اتنين مع بعض ونقول اللي بيتعارضوا
    for (let a = 0; a < rows.length; a += 1) {
      for (let b = a + 1; b < rows.length; b += 1) {
        const reduced = rows.filter((_, index) => index !== a && index !== b);
        const attempt = positiveCombination(nullBasis(reduced, species.length).basis, species.length);
        if (!attempt) continue;
        const first = elements[a];
        const second = elements[b];
        const one = totals(species, leftCount, attempt, first);
        const two = totals(species, leftCount, attempt, second);
        return {
          error: `المعادلة مش بتتوازن: ${first} و${second} مش بيتساووا في نفس الوقت.`,
          element: first,
          diagnosis:
            `لو وزنّا باقي العناصر: ${first} ${one.left} في المتفاعلات و${one.right} في النواتج، ` +
            `${second} ${two.left} في المتفاعلات و${two.right} في النواتج. ` +
            'ده معناه إن فيه مركّب ناقص أو صيغة غلط.',
          imbalance: { element: first, left: one.left, right: one.right },
          steps: elements.map((item) => ({ element: item, ...totals(species, leftCount, attempt, item) })),
        };
      }
    }
    return {
      error: 'المعادلة دي مش ليها حل بمعاملات موجبة — الصيغ نفسها متعارضة.',
      diagnosis: 'جربت أشيل كل عنصر لوحده وكل اتنين مع بعض، وباقي المعادلة برضه مش بتتوازن. راجع الصيغ من الأول.',
    };
  }

  if (coefficients.some((value) => value <= 0n)) {
    return { error: 'المعادلة دي مش ليها حل بمعاملات موجبة — راجع الصيغ.' };
  }

  const numeric = coefficients.map((value) => Number(value));

  const formatSide = (list, start) =>
    list
      .map((item, index) => `${numeric[start + index] === 1 ? '' : numeric[start + index]}${item.formula}`)
      .join(' + ');

  const steps = elements.map((element) => {
    const { left: leftTotal, right: rightTotal } = totals(species, leftCount, numeric, element);
    return { element, left: leftTotal, right: rightTotal };
  });
  if (hasCharge) {
    steps.push({
      element: 'الشحنة',
      left: species.reduce((sum, item, index) => (index < leftCount ? sum + (item.charge || 0) * numeric[index] : sum), 0),
      right: species.reduce((sum, item, index) => (index >= leftCount ? sum + (item.charge || 0) * numeric[index] : sum), 0),
    });
  }

  return {
    ok: true,
    leftCount,
    balanced: `${formatSide(left.species, 0)} -> ${formatSide(right.species, leftCount)}`,
    coefficients: numeric,
    species: species.map((item, index) => ({ ...item, coefficient: numeric[index] })),
    elements,
    hasCharge,
    steps,
  };
}
