'use strict';

// اختبارات المعمل: الجدول الدوري كامل، والموازنة بتوازن فعلًا وتشرح الغلط
const { balanceEquation, parseFormula, parseSpecies } = require('../lib/lab/balance.js');
const { ELEMENTS } = require('../lib/lab/elements.js');
const { REACTIONS, REACTION_TYPES } = require('../lib/lab/reactions.js');
const { FLASHCARDS, CARD_TOPICS } = require('../lib/lab/flashcards.js');
const { LAWS, LAW_GROUPS } = require('../lib/lab/laws.js');
const { QUESTION_BANK, QUESTION_TOPICS } = require('../lib/lab/question-bank.js');
const { DICTIONARY, DICTIONARY_GROUPS } = require('../lib/lab/dictionary.js');
const { SUBSTANCES, PROPERTY_CATEGORIES, molarMass } = require('../lib/lab/properties.js');
const { MOLECULES, GEOMETRIES } = require('../lib/lab/molecules.js');
const { searchLab } = require('../lib/lab/search.js');

let pass = 0, fail = 0;
const check = (n, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${n}`); } else { fail += 1; console.log(`✘ ${n} ${extra}`); } };

/* ------------------------------ الجدول الدوري ------------------------------ */

check('الجدول فيه 118 عنصر', ELEMENTS.length === 118, String(ELEMENTS.length));
check('كل عنصر ليه اسم عربي ورمز وكتلة', ELEMENTS.every((el) => el.ar && el.symbol && el.mass > 0));
check('مفيش عنصر من غير توزيع إلكتروني', ELEMENTS.every((el) => el.config && el.config.length > 0));
check('الهيدروجين رقم 1 والأوجانيسون 118', ELEMENTS[0].symbol === 'H' && ELEMENTS[117].symbol === 'Og');

/* --------------------------- معادلات المنهج نفسه --------------------------- */

const curriculum = [
  ['C3H8 + O2 -> CO2 + H2O', 'C3H8 + 5O2 -> 3CO2 + 4H2O'],
  ['CH4 + O2 -> CO2 + H2O', 'CH4 + 2O2 -> CO2 + 2H2O'],
  ['Fe + O2 -> Fe2O3', '4Fe + 3O2 -> 2Fe2O3'],
  ['N2 + H2 -> NH3', 'N2 + 3H2 -> 2NH3'],
  ['KClO3 -> KCl + O2', '2KClO3 -> 2KCl + 3O2'],
  ['CaCO3 -> CaO + CO2', 'CaCO3 -> CaO + CO2'],
  ['Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O', '3Ca(OH)2 + 2H3PO4 -> Ca3(PO4)2 + 6H2O'],
  ['Cu + HNO3 -> Cu(NO3)2 + NO2 + H2O', 'Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O'],
  ['Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4', 'Fe2(SO4)3 + 6NaOH -> 2Fe(OH)3 + 3Na2SO4'],
  ['Na + H2O -> NaOH + H2', '2Na + 2H2O -> 2NaOH + H2'],
  ['Al + H2SO4 -> Al2(SO4)3 + H2', '2Al + 3H2SO4 -> Al2(SO4)3 + 3H2'],
  ['NaOH + H2SO4 -> Na2SO4 + H2O', '2NaOH + H2SO4 -> Na2SO4 + 2H2O'],
  ['Na2CO3 + HCl -> NaCl + H2O + CO2', 'Na2CO3 + 2HCl -> 2NaCl + H2O + CO2'],
  ['AgNO3 + NaCl -> AgCl + NaNO3', 'AgNO3 + NaCl -> AgCl + NaNO3'],
  ['Fe + CuSO4 -> FeSO4 + Cu', 'Fe + CuSO4 -> FeSO4 + Cu'],
  ['NH3 + O2 -> NO + H2O', '4NH3 + 5O2 -> 4NO + 6H2O'],
  ['Fe3O4 + H2 -> Fe + H2O', 'Fe3O4 + 4H2 -> 3Fe + 4H2O'],
  ['Ca(OH)2 + CO2 -> CaCO3 + H2O', 'Ca(OH)2 + CO2 -> CaCO3 + H2O'],
  ['C2H6 + O2 -> CO2 + H2O', '2C2H6 + 7O2 -> 4CO2 + 6H2O'],
  ['Al + HCl -> AlCl3 + H2', '2Al + 6HCl -> 2AlCl3 + 3H2'],
];

for (const [input, expected] of curriculum) {
  const result = balanceEquation(input);
  check(`موازنة: ${input}`, result.ok && result.balanced === expected, result.ok ? result.balanced : result.error);
}

for (const [input] of curriculum) {
  const result = balanceEquation(input);
  const balancedCounts = result.ok && result.steps.every((step) => step.left === step.right);
  check(`العناصر متساوية على الطرفين: ${input}`, balancedCounts);
}

/* --------------------- الحالات والشحنات والهيدرات والأقواس --------------------- */

const specials = [
  ['H2(g) + O2(g) -> H2O(l)', '2H2(g) + O2(g) -> 2H2O(l)', 'حالات فيزيائية (g) و (l)'],
  ['Zn(s) + HCl(aq) -> ZnCl2(aq) + H2(g)', 'Zn(s) + 2HCl(aq) -> ZnCl2(aq) + H2(g)', 'حالة (s) و (aq)'],
  ['CuSO4.5H2O -> CuSO4 + H2O', 'CuSO4.5H2O -> CuSO4 + 5H2O', 'هيدرات بنقطة'],
  ['CuSO4·5H2O -> CuSO4 + H2O', 'CuSO4·5H2O -> CuSO4 + 5H2O', 'هيدرات بنقطة عربية'],
  ['Fe3+ + OH- -> Fe(OH)3', 'Fe3+ + 3OH- -> Fe(OH)3', 'شحنة Fe3+ و OH-'],
  ['SO4^2- + Ba2+ -> BaSO4', 'SO4^2- + Ba2+ -> BaSO4', 'شحنة بالقوة ^2-'],
  ['MnO4- + Fe2+ + H+ -> Mn2+ + Fe3+ + H2O', 'MnO4- + 5Fe2+ + 8H+ -> Mn2+ + 5Fe3+ + 4H2O', 'معادلة أكسدة واختزال بالشحنات'],
  ['Ca3(PO4)2 + SiO2 + C -> CaSiO3 + CO + P4', '2Ca3(PO4)2 + 6SiO2 + 10C -> 6CaSiO3 + 10CO + P4', 'أقواس متداخلة ومضاعفات'],
  ['K4[Fe(CN)6] + H2SO4 + H2O -> K2SO4 + FeSO4 + (NH4)2SO4 + CO', 'K4[Fe(CN)6] + 6H2SO4 + 6H2O -> 2K2SO4 + FeSO4 + 3(NH4)2SO4 + 6CO', 'أقواس مربعة وداخلية'],
];

for (const [input, expected, label] of specials) {
  const result = balanceEquation(input);
  if (label.includes('تتجاهل')) {
    check(`${label}: ${input}`, typeof result.ok === 'boolean', result.ok ? result.balanced : result.error);
    continue;
  }
  check(`${label}: ${input}`, result.ok && result.balanced === expected, result.ok ? result.balanced : result.error);
}

const charge = balanceEquation('MnO4- + Fe2+ + H+ -> Mn2+ + Fe3+ + H2O');
check('الشحنة الكلية بتتحسب مع العناصر', charge.ok && charge.hasCharge && charge.steps.some((s) => s.element === 'الشحنة' && s.left === s.right));

const hydrate = parseSpecies('CuSO4·5H2O');
check('الهيدرات بتتحسب صح (O = 9، H = 10)', hydrate.counts.O === 9 && hydrate.counts.H === 10, JSON.stringify(hydrate.counts));

const nested = parseSpecies('Ca3(PO4)2');
check('الأقواس بمضاعفات (P = 2، O = 8)', nested.counts.P === 2 && nested.counts.O === 8, JSON.stringify(nested.counts));

/* ------------------------------ الغلط المتوقع ------------------------------ */

const malformed = [
  ['H2 + O2 =', 'سهم من غير طرف تاني'],
  ['H2 + O2 > H2O', 'سهم غلط'],
  ['H2 + O2 -> H2O -> H2O2', 'سهمين'],
  ['Ca(OH2 -> CaO + H2O', 'قوس مفتوح'],
  ['CaOH)2 -> CaO + H2O', 'قوس مقفول زيادة'],
  ['Xx2 + O2 -> XxO', 'عنصر مش موجود'],
  ['h2o -> H2O', 'حرف صغير في أول الصيغة'],
  ['H2 + O2 -> ', 'طرف فاضي'],
  ['C3H8 + -> CO2', 'مركّب فاضي بين +'],
  ['2H2 + O2 -> 2H2O +', 'زائد في الآخر'],
  ['Fe2(SO4 -> FeSO4', 'قوس مش متقفل في مركّب'],
];
for (const [input, label] of malformed) {
  const result = balanceEquation(input);
  check(`غلط متوقع (${label}): ${input}`, Boolean(result.error), result.ok ? `اتوازنت: ${result.balanced}` : '');
}

/* ------------------------- رسائل الغلط بتقول المكان ------------------------- */

const badSymbol = balanceEquation('H2 + Xx2 -> H2O');
check('رسالة العنصر الغلط بتذكر اسمه', /Xx/.test(badSymbol.error || ''), badSymbol.error);
check('رسالة العنصر الغلط بتقول مكانه بالظبط', badSymbol.errorIndex === 5, String(badSymbol.errorIndex));

const badBracket = balanceEquation('Ca(OH2 -> CaO + H2O');
check('رسالة القوس المفتوح بتقول مكانه', badBracket.errorIndex === 2, String(badBracket.errorIndex));

const badLower = balanceEquation('h2o -> H2O');
check('الحرف الصغير بيشرح المشكلة', /حرف كبير/.test(badLower.error || ''), badLower.error);

/* --------------------- العنصر اللي مش بيتوازن بيتسمى بالاسم --------------------- */

const oneSided = balanceEquation('H2 -> O2');
check('عنصر في طرف واحد بس بيتسمى', /H/.test(oneSided.error || '') && Boolean(oneSided.diagnosis), oneSided.error);

const impossible = balanceEquation('H2 + O2 -> H2O2 + O2');
check('المستحيل بيقول العنصر والفرق', impossible.ok || /العنصر/.test(impossible.error || ''), impossible.error);

const missingWater = balanceEquation('K4[Fe(CN)6] + H2SO4 -> K2SO4 + FeSO4 + (NH4)2SO4 + CO');
check('المعادلة الناقصة بتسمي العنصرين اللي بيتعارضوا', Boolean(missingWater.error) && /العنصر|مش بيتساووا/.test(missingWater.error || ''), missingWater.error);

/* -------------------------------- القديم زي ما هو -------------------------------- */

check('صيغة غلط بترجع رسالة', Boolean(parseFormula('Ca(OH2').error));
check('قوس مفتوح بترجع رسالة', Boolean(parseFormula('Ca(OH2').error));
check('معادلة مش ممكن تتوازن بترجع رسالة', Boolean(balanceEquation('H2 -> O2').error));
check('مركّب فاضي بترجع رسالة', Boolean(parseFormula('').error));

/* ------------------------- مكتبة التفاعلات ------------------------- */

check('مكتبة التفاعلات فيها 30 تفاعل على الأقل', REACTIONS.length >= 30, String(REACTIONS.length));
check('كل تفاعل ليه عنوان ونوع معروف', REACTIONS.every((r) => r.title && REACTION_TYPES[r.type]));
check('كل تفاعل ليه ملاحظة وشروط أو وصف', REACTIONS.every((r) => r.observation && r.observation.length > 8));
check('كل تفاعل مربوط بصف دراسي', REACTIONS.every((r) => ['1', '2', '3'].includes(r.grade)));
check('مفيش معرّف مكرر', new Set(REACTIONS.map((r) => r.id)).size === REACTIONS.length);

for (const reaction of REACTIONS) {
  const result = balanceEquation(reaction.eq);
  check(`تفاعل موزون: ${reaction.title}`, result.ok && result.steps.every((step) => step.left === step.right), result.ok ? result.balanced : result.error);
}

const coveredTypes = new Set(REACTIONS.map((r) => r.type));
check('المكتبة بتغطي كل الأنواع المعروضة', Object.keys(REACTION_TYPES).every((key) => coveredTypes.has(key)), [...Object.keys(REACTION_TYPES)].filter((k) => !coveredTypes.has(k)).join(', '));
check('كل الصفوف الثلاثة موجودة', ['1', '2', '3'].every((grade) => REACTIONS.some((r) => r.grade === grade)));

/* ------------------------- كروت المراجعة ------------------------- */

check('في 50 كارت على الأقل', FLASHCARDS.length >= 50, String(FLASHCARDS.length));
check('كل كارت ليه وش وضهر', FLASHCARDS.every((card) => card.front && card.back));
check('مفيش كارت مكرر', new Set(FLASHCARDS.map((card) => card.id)).size === FLASHCARDS.length);
check('كل كارت تابع لقسم معروف', FLASHCARDS.every((card) => CARD_TOPICS[card.topic]));
check('كل الأقسام فيها كروت', Object.keys(CARD_TOPICS).every((key) => FLASHCARDS.some((card) => card.topic === key)));
check('مفيش إجابة طويلة زيادة', FLASHCARDS.every((card) => card.back.length <= 90), FLASHCARDS.filter((c) => c.back.length > 90).map((c) => c.id).join(', '));

/* ------------------------- مراجعة القوانين ------------------------- */

check('في 15 قانون على الأقل', LAWS.length >= 15, String(LAWS.length));
check('كل قانون ليه صيغة ورموز واستخدام ومثال', LAWS.every((law) => law.name && law.formula && law.vars && law.use && law.example));
check('مفيش قانون مكرر', new Set(LAWS.map((law) => law.id)).size === LAWS.length);
check('كل قانون تابع لمجموعة معروفة', LAWS.every((law) => LAW_GROUPS[law.group]));
check('كل المجموعات فيها قوانين', Object.keys(LAW_GROUPS).every((key) => LAWS.some((law) => law.group === key)));

/* ------------------------- بنك الأسئلة ------------------------- */

check('بنك الأسئلة فيه 30 سؤال على الأقل', QUESTION_BANK.length >= 30, String(QUESTION_BANK.length));
check('كل سؤال ٤ اختيارات', QUESTION_BANK.every((q) => q.options.length === 4));
check('مفيش اختيار مكرر في نفس السؤال', QUESTION_BANK.every((q) => new Set(q.options).size === 4));
check('الإجابة الصحيحة في المدى', QUESTION_BANK.every((q) => q.correctIndex >= 0 && q.correctIndex <= 3));
check('كل سؤال ليه شرح', QUESTION_BANK.every((q) => q.explanation && q.explanation.length > 5));
check('مفيش سؤال مكرر', new Set(QUESTION_BANK.map((q) => q.text)).size === QUESTION_BANK.length);
check('كل سؤال تابع لموضوع معروف', QUESTION_BANK.every((q) => QUESTION_TOPICS[q.topic]));
check('كل موضوع فيه سؤال', Object.keys(QUESTION_TOPICS).every((key) => QUESTION_BANK.some((q) => q.topic === key)));
check('كل سؤال ليه درجة وصف دراسي', QUESTION_BANK.every((q) => q.points > 0 && ['1', '2', '3'].includes(q.grade)));

/* ------------------------- القاموس والبحث ------------------------- */

check('القاموس فيه 45 مصطلح على الأقل', DICTIONARY.length >= 45, String(DICTIONARY.length));
check('كل مصطلح ليه عربي وإنجليزي وتعريف ومثال', DICTIONARY.every((t) => t.ar && t.en && t.def && t.example));
check('مفيش مصطلح مكرر', new Set(DICTIONARY.map((t) => t.id)).size === DICTIONARY.length);
check('كل مصطلح تابع لقسم معروف', DICTIONARY.every((t) => DICTIONARY_GROUPS[t.group]));
check('كل الأقسام فيها مصطلحات', Object.keys(DICTIONARY_GROUPS).every((key) => DICTIONARY.some((t) => t.group === key)));

check('بحث المعمل بيلاقي عنصر', searchLab('نحاس').some((r) => r.type === 'element'));
check('بحث المعمل بيلاقي تفاعل', searchLab('احتراق').some((r) => r.type === 'reaction'));
check('بحث المعمل بيلاقي كارت', searchLab('تكافؤ').some((r) => r.type === 'card'));
check('بحث المعمل بيلاقي قانون', searchLab('بويل').some((r) => r.type === 'law'));
check('بحث المعمل بيلاقي مصطلح', searchLab('نظير').some((r) => r.type === 'term'));
check('الرمز القصير بيرجّع العنصر الصح الأول', (searchLab('Na')[0] || {}).title?.includes('صوديوم'), JSON.stringify(searchLab('Na')[0]));

/* ------------------------- مستكشف الخواص ------------------------- */

check('مستكشف الخواص فيه 50 مادة على الأقل', SUBSTANCES.length >= 50, String(SUBSTANCES.length));
check('كل مادة ليه اسم عربي وإنجليزي وصيغة', SUBSTANCES.every((s) => s.ar && s.en && s.formula));
check('مفيش مادة مكررة', new Set(SUBSTANCES.map((s) => s.id)).size === SUBSTANCES.length);
check('كل مادة تابعة لقسم معروف', SUBSTANCES.every((s) => PROPERTY_CATEGORIES[s.category]));
check('كل الأقسام فيها مواد', Object.keys(PROPERTY_CATEGORIES).every((key) => SUBSTANCES.some((s) => s.category === key)));
check('كل مادة ليها حالة واستخدام وملاحظة', SUBSTANCES.every((s) => s.state && s.uses && s.note));
check('الحالة من التلاتة المعروفة', SUBSTANCES.every((s) => ['صلب', 'سائل', 'غاز'].includes(s.state)));
check('كل صيغة مقروءة والكتلة المولية بتتحسب', SUBSTANCES.every((s) => molarMass(s.formula) !== null));
check('الغازات ملهاش كثافة أكبر من 10 جم/سم³', SUBSTANCES.every((s) => s.state !== 'غاز' || s.density === null || s.density < 10));
check('الكتلة المولية للماء 18.02', molarMass('H2O') === 18.02, String(molarMass('H2O')));
check('الكتلة المولية لملح الطعام 58.44', molarMass('NaCl') === 58.44, String(molarMass('NaCl')));
check('الكتلة المولية لكبريتات النحاس الخماسية 249.68', molarMass('CuSO4.5H2O') === 249.68, String(molarMass('CuSO4.5H2O')));
check('الكتلة المولية لحمض الكبريتيك 98.07', molarMass('H2SO4') === 98.07, String(molarMass('H2SO4')));
check('مفيش مادة درجة انصهارها أكبر من درجة غليانها', SUBSTANCES.every((s) => s.melting === null || s.boiling === null || s.melting < s.boiling), JSON.stringify(SUBSTANCES.filter((s) => s.melting !== null && s.boiling !== null && s.melting >= s.boiling).map((s) => s.id)));
check('بحث المعمل بيلاقي مادة', searchLab('كبريتات').some((r) => r.type === 'substance'));
check('مفيش نص فيه نقط متتالية أو مسافة مزدوجة', SUBSTANCES.every((s) => ![s.ar, s.en, s.color, s.smell, s.solubility, s.uses, s.note].some((v) => typeof v === 'string' && (v.includes('...') || v.includes('  ')))), JSON.stringify(SUBSTANCES.filter((s) => [s.ar, s.en, s.color, s.smell, s.solubility, s.uses, s.note].some((v) => typeof v === 'string' && (v.includes('...') || v.includes('  ')))).map((s) => s.id)));
check('أي مادة من غير درجة غليان ليها سبب مكتوب', SUBSTANCES.filter((s) => s.boiling === null).every((s) => /يتحلل|بيتسامى|يتسامى/.test(s.note)), JSON.stringify(SUBSTANCES.filter((s) => s.boiling === null && !/يتحلل|بيتسامى|يتسامى/.test(s.note)).map((s) => s.id)));
check('أكسيد الحديد III بينصهر عند 1565 ومش بيغلي', (SUBSTANCES.find((s) => s.id === 'fe2o3') || {}).melting === 1565 && (SUBSTANCES.find((s) => s.id === 'fe2o3') || {}).boiling === null);
check('بحث المعمل بيلاقي مادة بالصيغة', searchLab('KMnO4').some((r) => r.type === 'substance'));

/* ------------------------- بنية الجزيئات ------------------------- */

check('بنية الجزيئات فيها 15 جزيء على الأقل', MOLECULES.length >= 15, String(MOLECULES.length));
check('مفيش جزيء مكرر', new Set(MOLECULES.map((m) => m.id)).size === MOLECULES.length);
check('كل جزيء ليه اسم وصيغة وشكل معروف', MOLECULES.every((m) => m.ar && m.formula && GEOMETRIES[m.geometry]));
check('كل جزيء ليه قطبية ونوع رابطة وملاحظة', MOLECULES.every((m) => m.polarity && m.bondType && m.note));
check('كل ذرة إحداثياتها في مربع 0..100', MOLECULES.every((m) => m.atoms.every((a) => a.x >= 0 && a.x <= 100 && a.y >= 0 && a.y <= 100)), JSON.stringify(MOLECULES.filter((m) => m.atoms.some((a) => a.x < 0 || a.x > 100 || a.y < 0 || a.y > 100)).map((m) => m.id)));
check('كل رابطة بتشاور على ذرتين موجودتين', MOLECULES.every((m) => m.bonds.every(([a, b]) => m.atoms[a] && m.atoms[b])));
check('ترتيب الرابطة بين 1 و3', MOLECULES.every((m) => m.bonds.every(([, , order]) => order >= 1 && order <= 3)));
check('كل الأزواج غير الرابطة بتشاور على ذرة موجودة', MOLECULES.every((m) => m.lone.every((p) => m.atoms[p.atom])));
check('الشكل الخطي زاويته 180', MOLECULES.filter((m) => m.geometry === 'linear').every((m) => m.angle === 180));
check('الماء منحني وقطبي وزاويته 104.5', MOLECULES.filter((m) => m.id === 'h2o').every((m) => m.geometry === 'bent' && m.polarity === 'قطبي' && m.angle === 104.5));
check('الميثان رباعي الأوجه وغير قطبي', MOLECULES.filter((m) => m.id === 'ch4').every((m) => m.geometry === 'tetra' && m.polarity === 'غير قطبي'));
check('ثاني أكسيد الكربون خطي وغير قطبي رغم الروابط القطبية', MOLECULES.filter((m) => m.id === 'co2').every((m) => m.geometry === 'linear' && m.polarity === 'غير قطبي'));
check('كل جزيء فيه ذرتين على الأقل', MOLECULES.every((m) => m.atoms.length >= 2));
check('مفيش جزيء من غير ملاحظة فيها سبب الشكل', MOLECULES.every((m) => m.note.length > 30));
check('بحث المعمل بيلاقي جزيء', searchLab('ميثان').some((r) => r.type === 'molecule'));
check('بحث المعمل بيلاقي جزيء بالصيغة', searchLab('C2H4').some((r) => r.type === 'molecule'));

console.log(`\n${pass} ناجح / ${fail} فاشل`);
process.exit(fail ? 1 : 0);

/* ------------------------- قوانين مقسومة على السنوات ------------------------- */

const { LAW_YEARS, normalizeYears, resolveYears, lawsForYear, overridesFromRows, yearLabel } = require('../lib/lab/law-years.js');

check('كل قانون ليه سنة دراسية واحدة على الأقل', LAWS.every((law) => Array.isArray(law.years) && law.years.length > 0), JSON.stringify(LAWS.filter((law) => !Array.isArray(law.years) || !law.years.length).map((law) => law.id)));
check('سنوات القوانين كلها من الصفوف المعروفة', LAWS.every((law) => law.years.every((year) => LAW_YEARS.some((row) => row.value === year))));
check('سنوات الصفوف جاية من قايمة الصفوف نفسها (3 صفوف)', LAW_YEARS.length === 3 && LAW_YEARS[0].value === '1' && LAW_YEARS[2].value === '3');
check('مفيش سنة مكررة جوه القانون', LAWS.every((law) => new Set(law.years).size === law.years.length));
check('فيه قانون في أكتر من سنة (عشان الحالة دي متبقاش نظرية)', LAWS.some((law) => law.years.length > 1), JSON.stringify(LAWS.filter((law) => law.years.length > 1).map((law) => law.id)));
check('كل سنة فيها قوانين', LAW_YEARS.every((year) => lawsForYear(LAWS, year.value).length > 0), LAW_YEARS.map((year) => `${year.value}:${lawsForYear(LAWS, year.value).length}`).join(' '));
check('«كل القوانين» بيرجّع الـ20', lawsForYear(LAWS, 'all').length === LAWS.length && lawsForYear(LAWS, undefined).length === LAWS.length);
check('سنة غريبة بترجع الكل مش ليستة فاضية', lawsForYear(LAWS, '9').length === LAWS.length);
check('تعديل الأستاذ بيغلب الملف', resolveYears({ id: 'moles', years: ['1'] }, { moles: ['3'] }).join(',') === '3');
check('تعديل الأستاذ بيقبل أكتر من سنة', resolveYears({ id: 'ph', years: ['2'] }, { ph: ['1', '3'] }).join(',') === '1,3');
check('تعديل فاضي بيرجع للافتراضي', resolveYears({ id: 'moles', years: ['1'] }, { moles: [] }).join(',') === '1');
check('صفوف قاعدة البيانات بتتحول لخريطة', JSON.stringify(overridesFromRows([{ lawId: 'boyle', years: '3,1' }])) === JSON.stringify({ boyle: ['1', '3'] }));
check('صف بقيم غلط بيتشال', JSON.stringify(overridesFromRows([{ lawId: 'boyle', years: 'x' }])) === '{}');
check('تنضيف المدخلات بيرتب ويشيل التكرار', normalizeYears(['3', '1', '3', 'x']).join(',') === '1,3');
check('عنوان السنة بالعربي', yearLabel('2') === 'تانية ثانوي' && yearLabel('9') === '');
check('قانون معدّل بيظهر في سنته الجديدة وبس', lawsForYear(LAWS, '3', { moles: ['3'] }).some((law) => law.id === 'moles') && !lawsForYear(LAWS, '1', { moles: ['3'] }).some((law) => law.id === 'moles'));
