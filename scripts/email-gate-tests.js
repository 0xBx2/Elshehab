'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار بوابة تأكيد البريد الإلزامية:
 * حساب مش متأكد مابيشتركش ولا يفتح حصة ولا يعمل امتحان ولا واتساب...
 * والأدمن مستثنى، والتأكيد اليدوي بيفتح كل حاجة، وتغيير البريد بيرجّع القفل.
 */

const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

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
  const created = { students: [], courses: [], lessons: [] };
  try {
    const course = await prisma.course.create({ data: { title: 'كورس بوابة', grade: '3', isPublished: true } });
    created.courses.push(course.id);
    const lesson = await prisma.lesson.create({ data: { title: 'حصة بوابة', courseId: course.id, isFree: true } });
    created.lessons.push(lesson.id);

    const unverified = await createTestStudent(prisma, { grade: '3', enrollIn: course.id });
    const verified = await createTestStudent(prisma, { grade: '3', enrollIn: course.id });
    created.students.push(unverified, verified);
    await prisma.user.update({ where: { id: unverified.id }, data: { emailVerified: false, verifyMethod: null } });
    await prisma.user.update({ where: { id: verified.id }, data: { emailVerified: true } });

    const unvRow = await prisma.user.findUnique({ where: { id: unverified.id }, select: { email: true, emailVerified: true, verifyMethod: true } });
    if (process.env.GATE_DEBUG) console.log('--- حالة الحساب: ' + JSON.stringify(unvRow));
    const unvCookie = await sessionCookie(unverified.id);
    const verCookie = await sessionCookie(verified.id);

    // تسجيل المشاهدة: متأكد 200، مش متأكد 403
    const postView = (cookie) =>
      fetch(`${BASE}/api/lesson/view`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ lessonId: lesson.id, position: 1, watched: 1, duration: 60 }),
      });
    check('حساب مش متأكد ممنوع من تسجيل المشاهدة', (await postView(unvCookie)).status === 403);
    check('حساب متأكد بيسجّل عادي', (await postView(verCookie)).status === 200);

    // صفحة الحصة: مش متأكد بيتحوّل
    const lessonPage = await fetch(`${BASE}/courses/${course.id}/lessons/${lesson.id}`, { headers: { cookie: unvCookie }, redirect: 'manual' });
    const location = lessonPage.headers.get('location') || '';
    const body = lessonPage.status === 200 ? await lessonPage.text() : '';
    if (process.env.GATE_DEBUG) {
      const text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400);
      console.log('--- نص صفحة الحصة: ' + text);
    }
    check(
      'صفحة الحصة مقفولة على غير المتأكد',
      [302, 307].includes(lessonPage.status)
        ? location.includes('/dashboard')
        : body.includes('/dashboard?verify=1') || body.includes('تأكد بريدك'),
      `status=${lessonPage.status} loc=${location} body=${body.replace(/\s+/g, ' ').slice(0, 160)}`,
    );

    // الميديا: مش متأكد 403
    const media = await fetch(`${BASE}/api/media/video/${lesson.id}`, { headers: { cookie: unvCookie } });
    check('ملفات الحصة مقفولة على غير المتأكد', media.status === 403, `status=${media.status}`);

    // الأدمن مستثنى حتى لو بريده مش متأكد
    // أدمن خاص بالاختبار: مش بنعتمد على أي أدمن موجود (ممكن يكون بحالة «غيّر الباسورد»)
    const admin = await prisma.user.create({
      data: {
        name: 'أدمن بوابة',
        phone: `0155${String(Date.now()).slice(-7)}`.slice(0, 11),
        role: 'admin',
        passwordHash: require('bcryptjs').hashSync('gate-admin-pass', 4),
        mustChangePassword: false,
        isActive: true,
        emailVerified: false,
      },
    });
    created.admins = [admin.id];
    if (admin) {
      await prisma.user.update({ where: { id: admin.id }, data: { emailVerified: false, verifyMethod: null } });
      const adminCookie = await sessionCookie(admin.id);
      const adminView = await fetch(`${BASE}/admin/students`, { headers: { cookie: adminCookie }, redirect: 'manual' });
      check('الأدمن مابيتقفلش حتى لو بريده مش متأكد', adminView.status === 200, `status=${adminView.status} loc=${adminView.headers.get('location')}`);
      /* الاختبار بيقفل حسابه في الآخر */
    }

    // التأكيد اليدوي من الأدمن بيفتح كل حاجة
    await prisma.user.update({ where: { id: unverified.id }, data: { emailVerified: true, verifyMethod: 'admin', verifiedAt: new Date() } });
    check('التأكيد اليدوي بيفتح الحساب', (await postView(unvCookie)).status === 200);

    // تغيير البريد بيرجّع القفل
    await prisma.user.update({ where: { id: unverified.id }, data: { email: `new-${Date.now()}@example.com`, emailVerified: false, verifyMethod: null } });
    check('تغيير البريد بيرجّع القفل', (await postView(unvCookie)).status === 403);
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    for (const st of created.students) if (st) await removeTestStudent(prisma, st.id).catch(() => {});
    for (const id of created.admins || []) {
      await prisma.session.deleteMany({ where: { userId: id } }).catch(() => {});
      await prisma.user.delete({ where: { id } }).catch(() => {});
    }
    for (const id of created.lessons) await prisma.lesson.delete({ where: { id } }).catch(() => {});
    for (const id of created.courses) await prisma.course.delete({ where: { id } }).catch(() => {});
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
