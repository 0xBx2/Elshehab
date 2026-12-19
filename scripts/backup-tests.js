'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/**
 * اختبار دورة النسخ الاحتياطي كاملة على نسخة منفصلة من قاعدة البيانات:
 * تصدير → مسح → استرجاع → تصدير تاني → مقارنة البصمات.
 *
 * مش بيلمس قاعدة البيانات الأصلية غير بالقراءة (VACUUM INTO بينسخها).
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const zlib = require('node:zlib');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elshehab-backup-'));
const copyDb = path.join(dir, 'copy.db');
const env = (url) => ({ ...process.env, DATABASE_URL: `file:${url}` });
const run = (args, url) => execFileSync('node', ['scripts/backup.js', ...args], { env: env(url), encoding: 'utf8' });

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) {
    pass += 1;
    console.log(`✔ ${name}`);
  } else {
    fail += 1;
    console.log(`✘ ${name} ${extra}`);
  }
};

// قاعدة الاختبار نفسها (مش قاعدة المشروع): السكربت ده بيكتب ويسترجع،
// فلازم يشتغل على القاعدة المؤقتة اللي الـrunner جهزها.
const liveUrl = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace(/^file:/, '')
  : path.resolve(process.cwd(), 'elshehab-data/elshehab.db');

(async () => {
  try {
    // صفوف معروفة عشان المسح والاسترجاع يبقى لهم معنى (سجل تدقيق وجلسة)
    const anyUser = await prisma.user.findFirst({ select: { id: true } });
    if (anyUser) {
      await prisma.auditLog.createMany({
        data: [
          { actorId: anyUser.id, actorName: 'اختبار النسخ', action: 'test.backup_1', targetType: 'test' },
          { actorId: anyUser.id, actorName: 'اختبار النسخ', action: 'test.backup_2', targetType: 'test' },
        ],
      });
      await prisma.session.create({
        data: { token: `test-${Date.now()}`, userId: anyUser.id, expiresAt: new Date(Date.now() + 3600_000) },
      });
    }

    const liveCounts = JSON.parse(run(['counts'], liveUrl)).counts;
    const total = Object.values(liveCounts).reduce((sum, value) => sum + value, 0);
    check('قاعدة البيانات فيها بيانات', total > 0, JSON.stringify(liveCounts));

    // 1) نسخة متسقة من قاعدة البيانات (مش cp عادي — WAL)
    await prisma.$executeRawUnsafe(`VACUUM INTO '${copyDb}'`);
    check('نسخة الاختبار اتنسخت', fs.existsSync(copyDb) && fs.statSync(copyDb).size > 0);

    // 2) تصدير من الأصل
    const out = JSON.parse(run(['export', '--out', dir], liveUrl));
    const backup = out.file;
    check('التصدير طلع ملف', fs.existsSync(backup) && out.bytes > 0);
    check('التصدير اتأكد من نفسه بعد الكتابة', Object.values(out.counts).reduce((a, b) => a + b, 0) === total);
    check('بصمة التصدير موجودة', typeof out.checksum === 'string' && out.checksum.length === 64);

    // 3) مسح جزء من النسخة
    const copy = new PrismaClient({ datasources: { db: { url: `file:${copyDb}` } } });
    const wiped = await copy.auditLog.deleteMany({});
    const wipedUsers = await copy.session.deleteMany({});
    await copy.$disconnect();
    check('النسخة اتمسح منها بيانات فعلاً', wiped.count > 0 && wipedUsers.count > 0, `${wiped.count}/${wipedUsers.count}`);

    // 4) استرجاع من التصدير
    const restored = JSON.parse(run(['restore', backup, '--yes', '--safety-dir', path.join(dir, 'safety')], copyDb));
    check('الاسترجاع رجع كل الأعداد زي الملف', restored.ok && restored.mismatches.length === 0, JSON.stringify(restored.mismatches));
    check('الاسترجاع عمل نسخة أمان قبل المسح', fs.existsSync(restored.safetyFile));

    // 5) تصدير من النسخة المسترجعة ومقارنة البصمة
    const out2 = JSON.parse(run(['export', '--out', path.join(dir, 'after')], copyDb));
    check('بصمة النسخة المسترجعة = بصمة الأصل', out2.checksum === out.checksum, `${out.checksum} ≠ ${out2.checksum}`);

    const compared = JSON.parse(run(['compare', backup, out2.file], liveUrl));
    check('المقارنة: الأعداد متطابقة', compared.countsMatch, JSON.stringify(compared.diffs));
    check('المقارنة: عينة السجلات متطابقة', Object.values(compared.samples).every((value) => value === 'مطابق'), JSON.stringify(compared.samples));

    // 6) ملف متلاعب بيه لازم يترفض
    const tampered = path.join(dir, 'tampered.json.gz');
    const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(backup)).toString('utf8'));
    data.tables.User[0].name = 'اسم متغيّر';
    fs.writeFileSync(tampered, zlib.gzipSync(Buffer.from(JSON.stringify(data), 'utf8')));
    let refused = false;
    try {
      run(['verify', tampered], liveUrl);
  } catch (error) {
      refused = /بصمة الملف مش مطابقة/.test(String(error.stdout || error.message));
    }
    check('الملف المتلاعب بيه بيترفض', refused);

    // الجرد لازم يغطي كل جدول في الـschema، وإلا الاسترجاع بيضيّع الجدول بصمت
    const schemaText = fs.readFileSync(path.join(__dirname, '..', 'prisma', 'schema.prisma'), 'utf8');
    const schemaModels = [...schemaText.matchAll(/^model\s+(\w+)/gm)].map((m) => m[1].toLowerCase());
    const backupSource = fs.readFileSync(path.join(__dirname, 'backup.js'), 'utf8');
    const modelsBlock = backupSource.match(/const MODELS = \[([\s\S]*?)\];/)[1];
    const backupModels = [...modelsBlock.matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1].toLowerCase());
    const missingTables = schemaModels.filter((name) => !backupModels.includes(name));
    check('كل جداول الـschema داخلة في النسخ الاحتياطي', missingTables.length === 0, `ناقص: ${missingTables.join(', ')}`);

    // 7) الاسترجاع من غير --yes بيترفض من غير ما يمسح حاجة
    let guarded = false;
    try {
      run(['restore', backup], copyDb);
    } catch (error) {
      guarded = /--yes/.test(String(error.stdout || error.message));
    }
    check('الاسترجاع من غير تأكيد بيترفض', guarded);

    // 8) الأصل زي ما هو
    const afterCounts = JSON.parse(run(['counts'], liveUrl)).counts;
    check('قاعدة البيانات الأصلية ماتغيرتش', JSON.stringify(afterCounts) === JSON.stringify(liveCounts));
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    await prisma.$disconnect();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
