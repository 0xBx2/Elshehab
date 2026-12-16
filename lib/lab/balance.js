/**
 * موازنة المعادلات الكيميائية — حساب حقيقي مش تخمين.
 * بيقرا الصيغة، بيعدّ الذرات في كل طرف، وبعدين بيحل مصفوفة المعادلات
 * (فضاء العدم) ويطلع أصغر معاملات صحيحة.
 */

const OPEN = '(';
const CLOSE = ')';

/** قراءة صيغة مركّب: Ca(OH)2 + Na2CO3 → { Ca: 1, O: 2, H: 2, ... } */
export function parseFormula(raw) {
  const formula = String(raw || '').replace(/\s+/g, '');
  if (!formula) return { error: 'في مركّب فاضي.' };
  if (!/^[A-Za-z0-9()]+$/.test(formula)) return { error: `الصيغة «${formula}» فيها رموز مش مفهومة.` };

  const counts = {};
  const stack = [{}];
  let i = 0;

  const add = (target, element, amount) => {
    target[element] = (target[element] || 0) + amount;
  };

  while (i < formula.length) {
    const ch = formula[i];

    if (ch === OPEN) {
      stack.push({});
      i += 1;
      continue;
    }

    if (ch === CLOSE) {
      if (stack.length === 1) return { error: 'في قوس مقفول من غير ما يتفتح.' };
      const group = stack.pop();
      i += 1;
      let multiplier = '';
      while (i < formula.length && /\d/.test(formula[i])) {
        multiplier += formula[i];
        i += 1;
      }
      const factor = multiplier ? Number(multiplier) : 1;
      for (const [element, amount] of Object.entries(group)) add(stack[stack.length - 1], element, amount * factor);
      continue;
    }

    if (/[A-Z]/.test(ch)) {
      let symbol = ch;
      i += 1;
      while (i < formula.length && /[a-z]/.test(formula[i])) {
        symbol += formula[i];
        i += 1;
      }
      let digits = '';
      while (i < formula.length && /\d/.test(formula[i])) {
        digits += formula[i];
        i += 1;
      }
      add(stack[stack.length - 1], symbol, digits ? Number(digits) : 1);
      continue;
    }

    return { error: `حرف غلط في الصيغة عند «${formula[i]}».` };
  }

  if (stack.length !== 1) return { error: 'في قوس مفتوح من غير ما يتقفل.' };

  return { counts: stack[0] };
}

/**
 * حل فضاء العدم بمقاس m×n. بنحسب المتجه بأعداد عشرية، وبعدها بنحوّله لأصغر
 * أعداد صحيحة (المعاملات في الكيمياء صغيرة، فالتحويل ده دقيق).
 */
function nullSpaceInteger(rows, n) {
  const m = rows.length;
  const matrix = rows.map((row) => row.map(Number));

  const pivotCols = [];
  let r = 0;
  for (let c = 0; c < n && r < m; c += 1) {
    let pivot = -1;
    let best = 1e-9;
    for (let k = r; k < m; k += 1) {
      if (Math.abs(matrix[k][c]) > best) {
        best = Math.abs(matrix[k][c]);
        pivot = k;
      }
    }
    if (pivot === -1) continue;
    [matrix[r], matrix[pivot]] = [matrix[pivot], matrix[r]];

    const pivotVal = matrix[r][c];
    for (let j = 0; j < n; j += 1) matrix[r][j] /= pivotVal;

    for (let k = 0; k < m; k += 1) {
      if (k === r) continue;
      const factor = matrix[k][c];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = 0; j < n; j += 1) matrix[k][j] -= factor * matrix[r][j];
    }
    pivotCols.push(c);
    r += 1;
  }

  const freeCols = [];
  for (let c = 0; c < n; c += 1) if (!pivotCols.includes(c)) freeCols.push(c);
  if (!freeCols.length) return { error: 'المعادلة دي مش محتاجة موازنة أو مفيش حل ليها.' };

  const solution = new Array(n).fill(0);
  solution[freeCols[0]] = 1;
  for (let k = pivotCols.length - 1; k >= 0; k -= 1) {
    const col = pivotCols[k];
    let sum = 0;
    for (let j = 0; j < n; j += 1) {
      if (j === col) continue;
      sum += matrix[k][j] * solution[j];
    }
    solution[col] = -sum;
  }

  // تحويل لأصغر أعداد صحيحة: بنجرب مضاعفات صغيرة لحد ما كل الأجزاء تختفي
  for (let k = 1; k <= 200; k += 1) {
    const scaled = solution.map((value) => value * k);
    const rounded = scaled.map((value) => Math.round(value));
    const close = scaled.every((value, index) => Math.abs(value - rounded[index]) < 1e-6);
    if (close && rounded.some((value) => value !== 0)) {
      const divisor = rounded.reduce((acc, value) => gcd(acc, value), 0) || 1;
      const ints = rounded.map((value) => value / divisor);
      if (ints.every((value) => value > 0)) return { solution: ints };
    }
  }

  return { error: 'مش قادر أطلع معاملات صحيحة للمعادلة دي — راجع الصيغ.' };
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

function lcm(a, b) {
  return Math.abs(a * b) / gcd(a, b);
}

/** موازنة معادلة كاملة: "C3H8 + O2 -> CO2 + H2O" */
export function balanceEquation(input) {
  const text = String(input || '').replace(/[→⟶]/g, '->').replace(/=/g, '->').trim();
  if (!text) return { error: 'اكتب المعادلة الأول.' };

  const sides = text.split(/->|⇌/);
  if (sides.length !== 2) return { error: 'المعادلة لازم يكون فيها طرفين وبينهم سهم «->».' };

  const parseSide = (side) => {
    const parts = side.split('+').map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return { error: 'في طرف فاضي.' };
    const species = [];
    for (const part of parts) {
      const cleaned = part.replace(/^\d+\s*/, ''); // بنتجاهل أي معامل كتبه الطالب
      const parsed = parseFormula(cleaned);
      if (parsed.error) return { error: parsed.error };
      species.push({ formula: cleaned, counts: parsed.counts });
    }
    return { species };
  };

  const left = parseSide(sides[0]);
  if (left.error) return { error: left.error };
  const right = parseSide(sides[1]);
  if (right.error) return { error: right.error };

  const species = [...left.species, ...right.species];
  const elements = [...new Set(species.flatMap((item) => Object.keys(item.counts)))].sort();

  const rows = elements.map((element) =>
    species.map((item, index) => {
      const count = item.counts[element] || 0;
      return index < left.species.length ? count : -count;
    })
  );

  const solved = nullSpaceInteger(rows, species.length);
  if (solved.error) return { error: solved.error };

  let coefficients = solved.solution.map((value) => Math.round(value));
  if (coefficients.some((value) => value <= 0)) {
    const sign = coefficients.find((value) => value !== 0) < 0 ? -1 : 1;
    coefficients = coefficients.map((value) => value * sign);
  }
  if (coefficients.some((value) => value <= 0)) {
    return { error: 'المعادلة دي مش ليها حل بمعاملات موجبة — راجع الصيغ.' };
  }

  const leftText = left.species
    .map((item, index) => `${coefficients[index] === 1 ? '' : coefficients[index]}${item.formula}`)
    .join(' + ');
  const rightText = right.species
    .map((item, index) => {
      const coefficient = coefficients[left.species.length + index];
      return `${coefficient === 1 ? '' : coefficient}${item.formula}`;
    })
    .join(' + ');

  return {
    ok: true,
    leftCount: left.species.length,
    balanced: `${leftText} -> ${rightText}`,
    coefficients,
    species: species.map((item, index) => ({ ...item, coefficient: coefficients[index] })),
    elements,
    steps: elements.map((element) => ({
      element,
      left: left.species.reduce((sum, item) => sum + (item.counts[element] || 0) * coefficients[species.indexOf(item)], 0),
      right: right.species.reduce((sum, item) => sum + (item.counts[element] || 0) * coefficients[species.indexOf(item)], 0),
    })),
  };
}
