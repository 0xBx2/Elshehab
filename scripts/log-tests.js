'use strict';

/** اختبار سجل الأخطاء: بيكتب، بيحجب الأسرار، وبيقرأ الأحدث الأول. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elshabab-log-'));
process.env.LOG_DIR = dir;

const { logError, readErrors, logFile } = require('../lib/error-log.js');

let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); } };

check('السجل بيروح لمجلد مؤقت في الاختبار', logFile().startsWith(dir), logFile());

logError({ scope: 'test', message: 'خطأ أول', detail: 'stack line' });
logError({ scope: 'test', message: 'خطأ تاني مع password=hunter2 و token: abc123' });

const { entries, total } = readErrors(10);
check('الأخطاء اتسجلت', total === 2, String(total));
check('الأحدث الأول', entries[0].message.includes('خطأ تاني'), entries[0].message);
check('الباسورد اتحجب', !entries[0].message.includes('hunter2') && entries[0].message.includes('محجوب'), entries[0].message);
check('التوكن اتحجب', !entries[0].message.includes('abc123'), entries[0].message);
check('كل سطر فيه وقت ومكان', entries.every((entry) => entry.at && entry.scope === 'test'));

const raw = fs.readFileSync(logFile(), 'utf8');
check('الملف سطر JSON لكل خطأ', raw.trim().split('\n').length === 2 && raw.includes('"scope":"test"'));

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${pass} ناجح / ${fail} فاشل`);
process.exit(fail ? 1 : 0);
