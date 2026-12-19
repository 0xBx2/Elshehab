'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار أرشيف مجلد الرفع:
 * إنشاء أرشيف، التحقق من البصمات، رفض الأرشيف المتلاعب بيه، الفك الآمن،
 * وربط نسخة القاعدة بأرشيف الرفع، ثم إثبات إن الحصة بترجع تشتغل بعد الفقد.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const archive = require('./uploads-archive.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uploads-archive-'));
  // بنشتغل في نفس مجلد الرفع اللي السيرفر بيستخدمه، عشان اختبار الميديا في الآخر يبقى حقيقي
  const uploads = process.env.UPLOAD_DIR || path.join(dir, 'uploads');
  const out = path.join(dir, 'backups');
  const restored = path.join(dir, 'restored');
  const prevBackup = process.env.BACKUP_DIR;
  fs.mkdirSync(uploads, { recursive: true });
  fs.mkdirSync(out, { recursive: true });
  process.env.UPLOAD_DIR = uploads;
  process.env.BACKUP_DIR = out;

  let courseId = null;
  let lessonId = null;
  let adminId = null;

  try {
    // ملفات بالحجم الحقيقي تقريبًا: فيديو 2 ميجا، مذكرة، وصورة إثبات تحويل
    const videoBody = Buffer.alloc(2 * 1024 * 1024);
    for (let i = 0; i < videoBody.length; i += 1) videoBody[i] = i % 251;
    fs.writeFileSync(path.join(uploads, 'lesson-video-1.mp4'), videoBody);
    fs.writeFileSync(path.join(uploads, 'note-1.pdf'), '%PDF-1.4 مذكرة تجريبية');
    fs.writeFileSync(path.join(uploads, 'topup-proof-1.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]));

    const created = archive.create({ outDir: out });
    check('الأرشيف اتعمل وفيه كل الملفات', created.count === 3, `count=${created.count}`);
    check('الأرشيف مضغوط فعلاً', fs.statSync(created.file).size > 0 && fs.statSync(created.file).size < created.bytes);

    const verified = archive.verify(created.file);
    check('التحقق بيمشي على الأرشيف السليم', verified.ok, verified.problems.join(' · '));

    // ملف متلاعب بيه: بايت واحد اتغير جوه الأرشيف
    const tampered = path.join(out, 'tampered.tar.gz');
    const raw = fs.readFileSync(created.file);
    raw[Math.floor(raw.length / 2)] ^= 0xff;
    fs.writeFileSync(tampered, raw);
    let rejected = false;
    try {
      archive.verify(tampered);
    } catch {
      rejected = true;
    }
    check('الأرشيف المتلاعب بيه بيترفض', rejected);

    // الفك من غير --yes ممنوع
    const guard = spawnSync(process.execPath, [path.join(__dirname, 'uploads-archive.js'), 'extract', created.file, '--to', restored], {
      env: process.env,
      encoding: 'utf8',
    });
    check('الفك من غير تأكيد بيترفض', guard.status !== 0 && /--yes/.test(guard.stdout + guard.stderr), (guard.stdout + guard.stderr).slice(0, 120));
    check('الفك المرفوض ماعملش ملفات', !fs.existsSync(restored));

    // الفك الصح
    const extracted = archive.extract(created.file, restored);
    check('الفك رجّع الملفات', extracted.count === 3, `count=${extracted.count}`);
    const sameBytes = fs.readFileSync(path.join(restored, 'lesson-video-1.mp4')).equals(videoBody);
    check('الفيديو رجع بايت ببايت', sameBytes);
    const listing = fs.readdirSync(restored).sort().join(',');
    check('أسماء الملفات زي ما هي', listing === 'lesson-video-1.mp4,note-1.pdf,topup-proof-1.png', listing);

    // الربط: نسخة قاعدة + أرشيف رفع + ملف يربطهم
    const admin = await prisma.user.create({
      data: {
        name: 'أدمن أرشيف',
        phone: `0155${String(Date.now()).slice(-7)}`.slice(0, 11),
        role: 'admin',
        passwordHash: bcrypt.hashSync('archive-admin-pass', 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    adminId = admin.id;
    const course = await prisma.course.create({ data: { title: 'كورس أرشيف', grade: '3' } });
    courseId = course.id;
    const lesson = await prisma.lesson.create({ data: { title: 'حصة أرشيف', courseId: course.id, videoFile: 'lesson-video-1.mp4' } });
    lessonId = lesson.id;

    const paired = archive.pair({ outDir: out });
    check('الربط عمل ملف قاعدة', fs.existsSync(paired.databaseFile));
    check('الربط عمل أرشيف رفع', fs.existsSync(paired.uploadsFile));
    check('ملف الربط فيه الاثنين', fs.existsSync(paired.linkFile) && paired.database && paired.uploads === path.basename(paired.uploadsFile));
    const dbCounts = await prisma.lesson.count();
    check('نسخة القاعدة فيها الحصة', dbCounts >= 1, `lessons=${dbCounts}`);

    // محاكاة فقد الملفات: نمسح مجلد الرفع ونرجّعه من الأرشيف
    fs.rmSync(uploads, { recursive: true, force: true });
    check('مجلد الرفع اتمسح', !fs.existsSync(uploads));
    archive.extract(paired.uploadsFile, uploads);
    check('الملفات رجعت بعد الفقد', fs.existsSync(path.join(uploads, 'lesson-video-1.mp4')));

    // الحصة بقت تفتح من الموقع تاني؟
    const login = await fetch(`${BASE}/login`, { method: 'GET' });
    check('السيرفر شغال', login.status === 200, `status=${login.status}`);
    // بنعمل جلسة للمستخدم مباشرة (تسجيل الدخول نفسه مغطى في اختبارات تانية)
    const token = require('node:crypto').randomBytes(32).toString('hex');
    const hashed = require('node:crypto').createHash('sha256').update(token).digest('hex');
    await prisma.session.create({ data: { token: hashed, userId: admin.id, expiresAt: new Date(Date.now() + 3600 * 1000) } });
    const media = await fetch(`${BASE}/api/media/video/${lesson.id}`, { headers: { cookie: `elshehab_session=${token}` } });
    check('الفيديو بيرجع من الموقع بعد الاسترجاع', media.status === 200, `status=${media.status}`);
    const served = Buffer.from(await media.arrayBuffer());
    check('اللي رجع هو نفس الفيديو', served.length === videoBody.length && served.equals(videoBody), `served=${served.length}`);
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    if (lessonId) await prisma.lesson.delete({ where: { id: lessonId } }).catch(() => {});
    if (courseId) await prisma.course.delete({ where: { id: courseId } }).catch(() => {});
    if (adminId) {
      await prisma.session.deleteMany({ where: { userId: adminId } }).catch(() => {});
      await prisma.user.delete({ where: { id: adminId } }).catch(() => {});
    }
    if (prevBackup === undefined) delete process.env.BACKUP_DIR; else process.env.BACKUP_DIR = prevBackup;
    fs.rmSync(dir, { recursive: true, force: true });
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
