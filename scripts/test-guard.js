'use strict';

/**
 * بوابة أمان للاختبارات: أي اختبار بيكتب في قاعدة البيانات أو بيسجّل دخول
 * لازم يتشغّل على قاعدة مؤقتة وسيرفر محلي. لو الشروط مش متحققة، السكربت بيقف
 * فورًا وبرسالة واضحة — بدل ما يعدّل بيانات حقيقية بالغلط.
 *
 * الشرط اللي بيفشل مقصود إنه يوقف كل حاجة: مفيش "تجاوز" ولا "متابعة على أي حال".
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

/** المسار الحقيقي لقاعدة البيانات اللي Prisma هيستخدمها. */
function resolveDatabaseFile() {
  const raw = String(process.env.DATABASE_URL || '').trim();
  if (!raw) return null;
  const withoutScheme = raw.replace(/^file:/, '');
  if (!withoutScheme) return null;
  // Prisma بيحسب المسار النسبي من مجلد prisma/
  return path.isAbsolute(withoutScheme) ? withoutScheme : path.resolve(process.cwd(), 'prisma', withoutScheme);
}

function checkEnvironment() {
  const problems = [];
  const dbFile = resolveDatabaseFile();
  const base = String(process.env.BASE_URL || '').trim();

  if (process.env.ELSHABAB_TEST_ENV !== '1') {
    problems.push('ELSHABAB_TEST_ENV مش متظبط على 1 — الاختبارات مش هتشتغل على قاعدة مش متأكد إنها مؤقتة.');
  }

  if (!dbFile) {
    problems.push('DATABASE_URL مش متظبط، فمش عارف الاختبار هيكتب فين.');
  } else {
    const insideProjectData = /(^|[\\/])elshehab-data([\\/]|$)/.test(dbFile);
    const insideTemp = dbFile.startsWith(path.resolve(os.tmpdir()) + path.sep);
    const namedTest = /\.test\.db$/i.test(dbFile);
    if (insideProjectData) {
      problems.push(`قاعدة البيانات ${dbFile} هي قاعدة المشروع نفسها — الاختبارات ممنوعة عليها.`);
    }
    if (!insideTemp && !namedTest) {
      problems.push(`قاعدة البيانات ${dbFile} مش مؤقتة. المسموح: ملف جوه ${os.tmpdir()} أو اسمه بينتهي بـ .test.db`);
    }
  }

  if (!base) {
    problems.push('BASE_URL مش متظبط — الاختبار محتاج سيرفر محلي خاص بيه.');
  } else {
    let parsed = null;
    try {
      parsed = new URL(base);
    } catch {
      problems.push(`BASE_URL مش لينك صحيح: ${base}`);
    }
    if (parsed) {
      if (!LOOPBACK.has(parsed.hostname)) problems.push(`BASE_URL (${base}) مش على السيرفر المحلي — الاختبارات بتحاور سيرفر محلي بس.`);
      if (['80', '443', '3000', ''].includes(parsed.port)) problems.push(`BASE_URL (${base}) على بورت ${parsed.port || 'افتراضي'} — ده بورت التشغيل العادي مش بورت اختبار.`);
    }
  }

  if (String(process.env.NODE_ENV || '') === 'production') {
    problems.push('NODE_ENV=production — الاختبارات مش بتشتغل على تشغيل إنتاج.');
  }

  return { ok: problems.length === 0, problems, dbFile, base };
}

/** بتوقف السكربت لو البيئة مش مؤقتة. */
function assertDisposableTestEnv() {
  const result = checkEnvironment();
  if (!result.ok) {
    console.error('\n✘ الاختبار اتوقف: البيئة دي مش بيئة اختبار مؤقتة.\n');
    for (const problem of result.problems) console.error(`   - ${problem}`);
    console.error('\n   شغّل الاختبارات من: npm run test:run -- scripts/اسم-الاختبار.js');
    console.error('   (بيجهّز قاعدة مؤقتة وسيرفر محلي خاص بالاختبار وبيمسحهم بعد كده)\n');
    process.exit(1);
  }
  return result;
}

module.exports = { assertDisposableTestEnv, checkEnvironment, resolveDatabaseFile };
