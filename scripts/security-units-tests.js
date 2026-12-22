'use strict';

/**
 * اختبارات وحدات أمنية بحتة (من غير قاعدة ولا سيرفر):
 * تحييد معادلات CSV، فحص المسارات الداخلية، وسقف قراءة CSV.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};
const imp = (file) => import(pathToFileURL(path.join(__dirname, '..', file)).href);

(async () => {
  const csv = await imp('lib/csv.js');
  const { csvCell, csvText, parseCsv, MAX_CSV_BYTES } = csv;
  const { safeInternalPath } = await imp('lib/url.js');

  // 1) CSV Formula Injection
  check('خانة تبدأ بـ = بتتحيّد', csvCell('=1+1').startsWith("'="), csvCell('=1+1'));
  check('خانة تبدأ بـ + بتتحيّد', csvCell('+SUM(A1)').startsWith("'+"));
  check('خانة تبدأ بـ - بتتحيّد', csvCell('-2+3').startsWith("'-"));
  check('خانة تبدأ بـ @ بتتحيّد', csvCell('@cmd').startsWith("'@"));
  check('خانة عادية مابتتغيرش', csvCell('محمد سامي') === 'محمد سامي');
  check('الفواصل والاقتباسات لسه بتتهرب', csvCell('a,"b"') === '"a,""b"""');
  check('التصدير كله بيحمل العلامة', csvText(['name'], [['=HYPERLINK("http://x")']]).includes("'="));

  // 2) المسارات الداخلية
  check('مسار داخلي بيعدي', safeInternalPath('/courses/1', '/dash') === '/courses/1');
  check('رابط خارجي بيترفض', safeInternalPath('https://evil.test', '/dash') === '/dash');
  check('//host بيترفض', safeInternalPath('//evil.test/x', '/dash') === '/dash');
  check('backslash بيترفض', safeInternalPath('/\\evil.test', '/dash') === '/dash');
  check('سكيم جافاسكريبت بيترفض', safeInternalPath('javascript:alert(1)', '/dash') === '/dash');
  check('سطر جديد بيترفض', safeInternalPath('/a\nb', '/dash') === '/dash');

  // 3) سقف حجم CSV
  let tooBig = false;
  try {
    parseCsv('a,b\n' + 'x'.repeat(MAX_CSV_BYTES + 10));
  } catch {
    tooBig = true;
  }
  check('ملف CSV أكبر من الحد بيترفض', tooBig);
  const rows = parseCsv('a,b\r\n1,2\r\n');
  check('قراءة CSV العادية شغالة', rows.length === 2 && rows[1][1] === '2', JSON.stringify(rows));

  console.log(`\n${pass} نجح · ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
