'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/** اختبار التقرير المجدول: بيتكتب كملف باسم بيقول نوعه وفترته، والاحتفاظ بيشيل الأقدم. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elshabab-reports-'));

try {
  const run = (args) => JSON.parse(execFileSync(process.execPath, ['scripts/report.js', 'weekly', '--out', dir, ...args], { encoding: 'utf8' }));

  const first = run(['--to', '2026-12-16']);
  const name = path.basename(first.file);
  check('اسم الملف بيقول نوعه وفترته', /^elshehab-report-weekly-2026-12-10_to_2026-12-16\.md$/.test(name), name);
  check('الملف اتكتب فعلاً', fs.existsSync(first.file) && first.bytes > 100, String(first.bytes));

  const body = fs.readFileSync(first.file, 'utf8');
  check('فيه عنوان بالفترة', body.includes('2026-12-10') && body.includes('2026-12-16'), body.split('\n')[0]);
  check('فيه أقسام الأرقام والمحفظة والحصص', body.includes('الأرقام الأساسية') && body.includes('المحفظة') && body.includes('أكتر 5 حصص'));
  check('مفيش مكان فاضي متسايب', !/undefined|NaN|null/.test(body), body.slice(0, 200));

  // فترة تانية، ونتأكد إن الاحتفاظ بيشيل الأقدم لما نزوّد العدد
  run(['--to', '2026-12-15']);
  check('تقرير تاني بفترة تانية ملفه مختلف', fs.readdirSync(dir).length === 2, String(fs.readdirSync(dir).length));

  for (let day = 1; day <= 4; day += 1) run(['--to', `2026-11-0${day}`]);
  const before = fs.readdirSync(dir).length;
  const pruned = run(['--to', '2026-12-14', '--keep', '3']);
  const after = fs.readdirSync(dir).length;
  check('الاحتفاظ بيشيل الأقدم', after === 3 && pruned.removed.length === before - 2, `${before} → ${after}, removed ${pruned.removed.length}`);
  check('الأحدث هو اللي فضل', fs.readdirSync(dir).some((file) => file.includes('2026-12-14')), JSON.stringify(fs.readdirSync(dir)));
} catch (error) {
  fail += 1;
  console.log(`✘ الاختبار وقع: ${error.message}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${pass} ناجح / ${fail} فاشل`);
process.exit(fail ? 1 : 0);
