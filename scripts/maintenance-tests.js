'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار أدوات الصيانة: عرض الملفات اليتيمة، إن الـ dry-run مابيمسحش،
 * والـ --apply بيمسح اليتيم بس ويسيب الملف المربوط بحصة.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const { scan, logs, inventory } = require('./maintenance.js');

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maint-'));
  const logdir = path.join(dir, 'logs');
  const prevUpload = process.env.UPLOAD_DIR;
  const prevLog = process.env.LOG_DIR;
  process.env.UPLOAD_DIR = dir;
  process.env.LOG_DIR = logdir;
  fs.mkdirSync(logdir, { recursive: true });

  let lesson = null;
  let courseId = null;
  let topupId = null;
  try {
    const linked = path.join(dir, 'linked.pdf');
    const orphan = path.join(dir, 'orphan.pdf');
    const fresh = path.join(dir, 'fresh.pdf');
    fs.writeFileSync(linked, 'linked-content');
    fs.writeFileSync(orphan, 'orphan-content');
    fs.writeFileSync(fresh, 'fresh-content');
    const old = new Date(Date.now() - 48 * 3600 * 1000);
    fs.utimesSync(linked, old, old);
    fs.utimesSync(orphan, old, old);

    const course = await prisma.course.create({
      data: { title: `كورس صيانة ${Date.now()}`, grade: '3' },
    });
    lesson = await prisma.lesson.create({
      data: { title: `حصة صيانة ${Date.now()}`, courseId: course.id, videoFile: 'linked.pdf' },
    });
    courseId = course.id;

    const dry = await scan({ apply: false, minAgeHours: 24 });
    const names = dry.orphans.map((o) => o.name);
    check('الملف المربوط بحصة مش يتيم', !names.includes('linked.pdf'), JSON.stringify(names));
    check('الملف اليتيم القديم اتشاف', names.includes('orphan.pdf'));
    check('الملف الجديد مسيَّب لحد ما يكمل 24 ساعة', !names.includes('fresh.pdf') && dry.kept === 1, `kept=${dry.kept}`);
    check('العرض بس مامسحش حاجة', fs.existsSync(orphan) && fs.existsSync(linked));

    // صورة إثبات تحويل شغالة — لازم تتحمي زي الفيديو والملف
    const shot = path.join(dir, 'topup-proof.png');
    fs.writeFileSync(shot, 'proof');
    fs.utimesSync(shot, old, old);
    const topup = await prisma.topupRequest.create({
      data: { userId: (await prisma.user.findFirst({ where: { role: 'admin' } })).id, amount: 100, reference: 'REF-1234', screenshot: 'topup-proof.png' },
    });
    topupId = topup.id;

    // المسح من غير تأكيد النسخة الاحتياطية لازم يترفض
    let refused = null;
    try {
      await scan({ apply: true, minAgeHours: 24 });
    } catch (error) {
      refused = error.message;
    }
    check('المسح بيمتنع من غير تأكيد النسخة الاحتياطية', !!refused, 'اتنفذ من غير تأكيد');
    check('صورة إثبات التحويل لسه موجودة بعد الرفض', fs.existsSync(shot));

    const applied = await scan({ apply: true, minAgeHours: 24, backupConfirmed: true });
    check('المسح شال اليتيم', !fs.existsSync(orphan), 'orphan.pdf لسه موجود');
    check('المسح ساب الملف المربوط', fs.existsSync(linked));
    check('المسح ساب الملف الجديد', fs.existsSync(fresh));
    check('صورة إثبات التحويل اتحمت', fs.existsSync(shot), 'topup-proof.png اتمسح');
    const { FILE_SOURCES } = await inventory();
    check('جرد الملفات بيغطي كل كتابة', FILE_SOURCES.length === 4 && FILE_SOURCES.some((f) => f.field === 'screenshot'), JSON.stringify(FILE_SOURCES.map((f) => f.field)));
    check('عدد الممسوح اتسجل', applied.deleted === 1, `deleted=${applied.deleted}`);

    // السجلات: ملف كبير بيتقلّم لأحدث 400 سطر
    const big = path.join(logdir, 'errors.log');
    fs.writeFileSync(big, Array.from({ length: 1200 }, (_, i) => JSON.stringify({ at: new Date().toISOString(), message: `خطأ ${i}` })).join('\n') + '\n');
    const before = await logs({ apply: false });
    check('السجل اتقري', before.files.length === 1 && before.files[0].lines === 1200, JSON.stringify(before.files));
    check('عرض السجل ماقصّش حاجة', fs.readFileSync(big, 'utf8').split('\n').filter(Boolean).length === 1200);
    const after = await logs({ apply: true, keepLines: 400 });
    check('التقليم قصّر السجل لـ 400 سطر', fs.readFileSync(big, 'utf8').split('\n').filter(Boolean).length === 400, `trimmed=${after.trimmed}`);
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    if (lesson) await prisma.lesson.delete({ where: { id: lesson.id } }).catch(() => {});
    if (courseId) await prisma.course.delete({ where: { id: courseId } }).catch(() => {});
    if (topupId) await prisma.topupRequest.delete({ where: { id: topupId } }).catch(() => {});
    if (prevUpload === undefined) delete process.env.UPLOAD_DIR; else process.env.UPLOAD_DIR = prevUpload;
    if (prevLog === undefined) delete process.env.LOG_DIR; else process.env.LOG_DIR = prevLog;
    fs.rmSync(dir, { recursive: true, force: true });
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
