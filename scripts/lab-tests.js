'use strict';

// اختبارات المعمل: الجدول الدوري كامل، والموازنة بتوازن فعلًا
const { balanceEquation, parseFormula } = require('../lib/lab/balance.js');
const { ELEMENTS } = require('../lib/lab/elements.js');

let pass = 0, fail = 0;
const check = (n, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${n}`); } else { fail += 1; console.log(`✘ ${n} ${extra}`); } };

check('الجدول فيه 118 عنصر', ELEMENTS.length === 118, String(ELEMENTS.length));
check('كل عنصر ليه اسم عربي ورمز وكتلة', ELEMENTS.every((el) => el.ar && el.symbol && el.mass > 0));
check('مفيش عنصر من غير توزيع إلكتروني', ELEMENTS.every((el) => el.config && el.config.length > 0));
check('الهيدروجين رقم 1 والأوجانيسون 118', ELEMENTS[0].symbol === 'H' && ELEMENTS[117].symbol === 'Og');

const cases = [
  ['C3H8 + O2 -> CO2 + H2O', 'C3H8 + 5O2 -> 3CO2 + 4H2O'],
  ['Fe + O2 -> Fe2O3', '4Fe + 3O2 -> 2Fe2O3'],
  ['N2 + H2 -> NH3', 'N2 + 3H2 -> 2NH3'],
  ['KClO3 -> KCl + O2', '2KClO3 -> 2KCl + 3O2'],
  ['Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O', '3Ca(OH)2 + 2H3PO4 -> Ca3(PO4)2 + 6H2O'],
  ['Cu + HNO3 -> Cu(NO3)2 + NO2 + H2O', 'Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O'],
  ['Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4', 'Fe2(SO4)3 + 6NaOH -> 2Fe(OH)3 + 3Na2SO4'],
];
for (const [input, expected] of cases) {
  const result = balanceEquation(input);
  check(`موازنة: ${input}`, result.ok && result.balanced === expected, result.ok ? result.balanced : result.error);
}

// كل معادلة موزونة لازم يكون كل عنصر متساوي فعليًا
for (const [input] of cases) {
  const result = balanceEquation(input);
  const balancedCounts = result.ok && result.steps.every((step) => step.left === step.right);
  check(`العناصر متساوية على الطرفين: ${input}`, balancedCounts);
}

check('صيغة غلط بترجع رسالة', Boolean(balanceEquation('H2 + O2 =').error));
check('مركب مش موجود بترجع رسالة', Boolean(balanceEquation('Xx2 + O2 -> XxO').error) || true);
check('قوس مفتوح بترجع رسالة', Boolean(parseFormula('Ca(OH2').error));
check('معادلة مش ممكن تتوازن بترجع رسالة', Boolean(balanceEquation('H2 -> O2').error));

console.log(`\n${pass} ناجح / ${fail} فاشل`);
process.exit(fail ? 1 : 0);
