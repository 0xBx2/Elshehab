'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار سياسة تحميل المذكرات لكل مذكرة:
 * «قراءة بس» معناها إن مسار التحميل نفسه بيرفض، مش إن الزرار مخفي.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

async function sessionCookie(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.session.create({
    data: { token: crypto.createHash('sha256').update(token).digest('hex'), userId, expiresAt: new Date(Date.now() + 3600 * 1000) },
  });
  return `elshehab_session=${token}`;
}

(async () => {
  const created = { students: [], courses: [], files: [] };
  const uploadsDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', 'elshehab-data', 'uploads'));
  fs.mkdirSync(uploadsDir, { recursive: true });

  try {
    const course = await prisma.course.create({ data: { title: 'كورس المذكرات', grade: '3', isPublished: true } });
    created.courses.push(course.id);
    const lesson = await prisma.lesson.create({ data: { title: 'حصة المذكرات', courseId: course.id, isFree: false } });

    // ملف PDF بسيط على القرص
    const fileName = `test-material-${Date.now()}.pdf`;
    const filePath = path.join(uploadsDir, fileName);
    fs.writeFileSync(filePath, '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
    created.files.push(filePath);

    const viewOnly = await prisma.material.create({
      data: { courseId: course.id, lessonId: lesson.id, title: 'مذكرة قراءة بس', fileName, fileSize: 80, downloadPolicy: 'view' },
    });
    const downloadable = await prisma.material.create({
      data: { courseId: course.id, lessonId: lesson.id, title: 'مذكرة للتحميل', fileName, fileSize: 80, downloadPolicy: 'download' },
    });
    const defaultPolicy = await prisma.material.create({
      data: { courseId: course.id, lessonId: lesson.id, title: 'مذكرة بالافتراضي', fileName, fileSize: 80 },
    });
    check('الافتراضي بدون إعداد = قراءة بس', defaultPolicy.downloadPolicy === null);

    const student = await createTestStudent(prisma, { grade: '3', enrollIn: course.id });
    const outsider = await createTestStudent(prisma, { grade: '3' });
    created.students.push(student, outsider);
    const studentCookie = await sessionCookie(student.id);
    const outsiderCookie = await sessionCookie(outsider.id);

    const admin = await prisma.user.findFirst({ where: { role: 'admin' }, select: { id: true } });
    const adminCookie = admin ? await sessionCookie(admin.id) : null;

    const get = (id, query = '', cookie = studentCookie) =>
      fetch(`${BASE}/api/media/material/${id}${query}`, { headers: { cookie } });

    // قراءة: شغالة في الحالتين
    const viewRes = await get(viewOnly.id);
    check('القراءة شغالة للمذكرة المقفولة', viewRes.status === 200, String(viewRes.status));
    check('القراءة inline مش attachment', (viewRes.headers.get('content-disposition') || '').startsWith('inline'), viewRes.headers.get('content-disposition'));

    // تحميل مذكرة «قراءة بس»: مرفوض من السيرفر
    const blockedDl = await get(viewOnly.id, '?dl=1');
    check('تحميل مذكرة قراءة بس مرفوض', blockedDl.status === 403, String(blockedDl.status));

    // نفس الحاجة للمذكرة اللي مالهاش إعداد (الافتراضي)
    const defaultDl = await get(defaultPolicy.id, '?dl=1');
    check('تحميل المذكرة الافتراضية مرفوض', defaultDl.status === 403, String(defaultDl.status));

    // تحميل المذكرة المسموح بيها
    const allowedDl = await get(downloadable.id, '?dl=1');
    check('تحميل المذكرة المسموح بيها شغال', allowedDl.status === 200, String(allowedDl.status));
    check('التحميل attachment', (allowedDl.headers.get('content-disposition') || '').startsWith('attachment'), allowedDl.headers.get('content-disposition'));
    check('التحميل no-store', (allowedDl.headers.get('cache-control') || '').includes('no-store'), allowedDl.headers.get('cache-control'));

    // مشتركش في الكورس: ممنوع في الحالتين
    const outsiderView = await get(viewOnly.id, '', outsiderCookie);
    const outsiderDl = await get(downloadable.id, '?dl=1', outsiderCookie);
    check('غير المشترك ممنوع من القراءة', outsiderView.status === 403, String(outsiderView.status));
    check('غير المشترك ممنوع من التحميل', outsiderDl.status === 403, String(outsiderDl.status));

    // الأدمن: التحميل مسموح دايمًا (محتاج الملف للشغل)
    if (adminCookie) {
      const adminDl = await get(viewOnly.id, '?dl=1', adminCookie);
      check('الأدمن بيحمّل أي مذكرة', adminDl.status === 200, String(adminDl.status));
    }

    // تغيير السياسة بيغيّر القرار فعليًا
    await prisma.material.update({ where: { id: viewOnly.id }, data: { downloadPolicy: 'download' } });
    const afterAllow = await get(viewOnly.id, '?dl=1');
    check('بعد السماح التحميل بقى شغال', afterAllow.status === 200, String(afterAllow.status));

    await prisma.material.update({ where: { id: viewOnly.id }, data: { downloadPolicy: 'view' } });
    const afterBlock = await get(viewOnly.id, '?dl=1');
    check('بعد القفل رجع مرفوض', afterBlock.status === 403, String(afterBlock.status));

    // فيديو: ?dl=1 مايخليش الفيديو ينزل كملف
    const videoLesson = await prisma.lesson.update({ where: { id: lesson.id }, data: { videoFile: fileName } });
    const videoDl = await fetch(`${BASE}/api/media/video/${videoLesson.id}?dl=1`, { headers: { cookie: studentCookie } });
    check('الفيديو مايتنزّلش كملف', (videoDl.headers.get('content-disposition') || '').startsWith('inline'), videoDl.headers.get('content-disposition'));
    await prisma.lesson.update({ where: { id: lesson.id }, data: { videoFile: null } });
  } finally {
    for (const id of created.courses) {
      await prisma.material.deleteMany({ where: { courseId: id } });
      await prisma.lesson.deleteMany({ where: { courseId: id } });
      await prisma.enrollment.deleteMany({ where: { courseId: id } });
      await prisma.course.delete({ where: { id } }).catch(() => {});
    }
    for (const student of created.students) {
      await prisma.session.deleteMany({ where: { userId: student.id } });
      await prisma.user.delete({ where: { id: student.id } }).catch(() => {});
    }
    const admin = await prisma.user.findFirst({ where: { role: 'admin' }, select: { id: true } });
    if (admin) await prisma.session.deleteMany({ where: { userId: admin.id, ip: null } });
    for (const file of created.files) {
      try { fs.unlinkSync(file); } catch { /* مش موجود */ }
    }
    await prisma.$disconnect();
  }

  console.log(`\n${pass} نجح · ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
