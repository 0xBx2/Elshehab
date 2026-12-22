'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار بنود المراجعة الأمنية: الوصول للحصة الواحدة (شراء فردي/مجاني/اشتراك)،
 * تسجيل المشاهدة والميديا، موعد النشر، وقت الامتحان، تزامن المحاولات،
 * وكوكي الجهاز.
 */

const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

const imp = (file) => import(pathToFileURL(path.join(__dirname, '..', file)).href);

(async () => {
  const created = { students: [], courses: [], lessons: [], exams: [], attempts: [] };
  try {
    const { startAttemptTx, claimSubmission } = await imp('lib/exam-attempt.js');
    const { rateLimit } = await imp('lib/ratelimit.js');

    const course = await prisma.course.create({ data: { title: 'كورس أمان', grade: '3', isPublished: true } });
    created.courses.push(course.id);
    const paid = await prisma.lesson.create({ data: { title: 'حصة مدفوعة', courseId: course.id, price: 100 } });
    const free = await prisma.lesson.create({ data: { title: 'حصة مجانية', courseId: course.id, isFree: true } });
    const scheduled = await prisma.lesson.create({ data: { title: 'حصة مجدولة', courseId: course.id, price: 100, publishAt: new Date(Date.now() + 86400000) } });
    const published = await prisma.lesson.create({ data: { title: 'حصة منشورة', courseId: course.id, price: 100, publishAt: new Date(Date.now() - 3600000) } });
    created.lessons.push(paid.id, free.id, scheduled.id, published.id);

    // ملفات حقيقية في مجلد الرفع عشان مسار الميديا يرجّع 403/200 مش 404
    const fs = require('node:fs');
    const upDir = process.env.UPLOAD_DIR;
    for (const [lesson, name] of [[paid, 'sec-paid.mp4'], [scheduled, 'sec-scheduled.mp4'], [published, 'sec-published.mp4']]) {
      fs.writeFileSync(path.join(upDir, name), Buffer.alloc(1024, 7));
      await prisma.lesson.update({ where: { id: lesson.id }, data: { videoFile: name } });
    }

    const buyer = await createTestStudent(prisma, { grade: '3' });
    const other = await createTestStudent(prisma, { grade: '3' });
    const enrolled = await createTestStudent(prisma, { grade: '3', enrollIn: course.id });
    created.students.push(buyer, other, enrolled);
    await prisma.lessonPurchase.create({ data: { userId: buyer.id, lessonId: paid.id, amount: 100 } });
    await prisma.lessonPurchase.create({ data: { userId: buyer.id, lessonId: scheduled.id, amount: 100 } });
    await prisma.lessonPurchase.create({ data: { userId: buyer.id, lessonId: published.id, amount: 100 } });

    const asUser = (row, role = 'student') => ({ id: row.id, role });

    // 1) قاعدة الوصول الموحّدة بتتختبر من المسارات نفسها (lib/access.js بيستورد عبر Next)
    const sessionForEarly = async (userId) => {
      const token = crypto.randomBytes(32).toString('hex');
      await prisma.session.create({
        data: { token: crypto.createHash('sha256').update(token).digest('hex'), userId, expiresAt: new Date(Date.now() + 3600 * 1000) },
      });
      return `elshehab_session=${token}`;
    };
    const viewAs = (cookie, lessonId) =>
      fetch(`${BASE}/api/lesson/view`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
        body: JSON.stringify({ lessonId, position: 5, watched: 5, duration: 100 }),
      });

    check('زائر ممنوع من تسجيل المشاهدة', (await viewAs(null, paid.id)).status === 401);
    check('طالب من غير اشتراك ممنوع', (await viewAs(await sessionForEarly(other.id), paid.id)).status === 403);
    check('مشتري الحصة مسموح', (await viewAs(await sessionForEarly(buyer.id), paid.id)).status === 200);
    check('الحصة المجانية مسموحة لأي طالب', (await viewAs(await sessionForEarly(other.id), free.id)).status === 200);
    check('المشترك في الكورس مسموح', (await viewAs(await sessionForEarly(enrolled.id), paid.id)).status === 200);

    // 2) مسار تسجيل المشاهدة
    const otherCookie = await sessionForEarly(other.id);
    const buyerCookie = await sessionForEarly(buyer.id);
    check('تسجيل المشاهدة ممنوع لغير المشتري', (await viewAs(otherCookie, paid.id)).status === 403);
    check('تسجيل المشاهدة شغال لمشتري الحصة', (await viewAs(buyerCookie, paid.id)).status === 200);
    check('تسجيل المشاهدة شغال للحصة المجانية', (await viewAs(otherCookie, free.id)).status === 200);

    // 3) ميديا الفيديو وموعد النشر
    const media = (cookie, kind, id) => fetch(`${BASE}/api/media/${kind}/${id}`, { headers: { cookie } });
    const paidVideo = await media(otherCookie, 'video', paid.id);
    check('الفيديو المدفوع ممنوع لغير المشتري', paidVideo.status === 403, `status=${paidVideo.status} body=${(await paidVideo.text()).slice(0, 80)}`);
    check('الحصة المجدولة ممنوعة قبل معادها', (await media(buyerCookie, 'video', scheduled.id)).status === 403);
    check('الحصة المنشورة بتفتح للمشتري', (await media(buyerCookie, 'video', published.id)).status !== 403);

    // 4) تزامن بدء المحاولات: 5 طلبات في نفس اللحظة = محاولة واحدة
    const exam = await prisma.exam.create({
      data: { courseId: course.id, title: 'امتحان أمان', durationMinutes: 30, maxAttempts: 2, isPublished: true },
    });
    created.exams.push(exam.id);
    // SQLite بتقفل القاعدة تحت الضغط المتزامن: بنعيد المحاولة مرة قبل ما نعتبره فشل
    const runParallel = () =>
      Promise.allSettled(
        Array.from({ length: 5 }, () => startAttemptTx(prisma, { examId: exam.id, userId: other.id, maxAttempts: 2, durationMinutes: 30 })),
      );
    let results = await runParallel();
    if (results.every((r) => r.status === 'rejected')) {
      await new Promise((r) => setTimeout(r, 500));
      results = await runParallel();
    }
    const openCount = await prisma.attempt.count({ where: { examId: exam.id, userId: other.id, status: 'open' } });
    const totalCount = await prisma.attempt.count({ where: { examId: exam.id, userId: other.id } });
    check('5 طلبات متزامنة = محاولة واحدة', openCount === 1 && totalCount === 1, `open=${openCount} total=${totalCount} settled=${results.filter((r) => r.status === 'fulfilled').length}`);

    // 5) وقت الامتحان بيتفرض عند التسليم
    const attempt = await prisma.attempt.findFirst({ where: { examId: exam.id, userId: other.id, status: 'open' } });
    created.attempts.push(attempt.id);
    const late = await claimSubmission(prisma, { attemptId: attempt.id, userId: other.id, now: Date.now() + 60 * 60 * 1000 });
    const afterLate = await prisma.attempt.findUnique({ where: { id: attempt.id } });
    check('التسليم بعد الوقت بيتم بدرجة صفر', late.status === 'late' && afterLate.score === 0, JSON.stringify(late));
    const twice = await claimSubmission(prisma, { attemptId: attempt.id, userId: other.id });
    check('التسليم التاني بيترفض', twice.status === 'already', JSON.stringify(twice));

    // 5ب) محدد المحاولات: سقف لعدد المفاتيح (مفاتيح عشوائية كتير مش بتاكل الذاكرة)
    const { buckets } = await imp('lib/ratelimit.js');
    let capped = true;
    for (let i = 0; i < 30000; i += 1) rateLimit(`random-${i}-${Math.random()}`, 1, 60000);
    const size = buckets && typeof buckets.size === 'number' ? buckets.size : null;
    check('محدد المحاولات عنده سقف للمفاتيح', size !== null && size <= 20000, `size=${size}`);

    // 5ج) قيود المحفظة موجودة في قاعدة البيانات (تريجر + فهرس فريد)
    const trigger = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type='trigger' AND name='wallet_entry_no_negative'");
    const refIndex = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type='index' AND name='WalletEntry_ref_unique'");
    check('تريجر منع الرصيد السالب موجود', trigger.length === 1, JSON.stringify(trigger));
    check('فهرس مرجع الحركة الفريد موجود', refIndex.length === 1, JSON.stringify(refIndex));

    // 6) كوكي الجهاز: حساب مربوط بجهاز لازم يجيب الكوكي
    const deviceUser = await createTestStudent(prisma, { grade: '3' });
    created.students.push(deviceUser);
    await prisma.user.update({ where: { id: deviceUser.id }, data: { deviceKey: 'device-abc' } });
    const deviceRow = await prisma.user.findUnique({ where: { id: deviceUser.id }, select: { deviceKey: true } });
    check('الحساب اتعلّم على جهاز', deviceRow.deviceKey === 'device-abc', JSON.stringify(deviceRow));
    const deviceCookie = await sessionForEarly(deviceUser.id);
    // القاعدة بتتختبر من مسار API: جلسة من غير كوكي الجهاز = زائر
    const viewNoDevice = await viewAs(deviceCookie, free.id);
    check('من غير كوكي الجهاز الجلسة بتترفض', viewNoDevice.status === 401, `status=${viewNoDevice.status}`);
    const viewWithDevice = await viewAs(`${deviceCookie}; elshehab-device=device-abc`, free.id);
    check('مع كوكي الجهاز الصح الجلسة شغالة', viewWithDevice.status === 200, `status=${viewWithDevice.status}`);
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    for (const id of created.attempts) await prisma.attempt.delete({ where: { id } }).catch(() => {});
    for (const id of created.exams) await prisma.exam.delete({ where: { id } }).catch(() => {});
    for (const st of created.students) {
      if (st) await removeTestStudent(prisma, st.id).catch(() => {});
    }
    for (const id of created.lessons) await prisma.lesson.delete({ where: { id } }).catch(() => {});
    for (const id of created.courses) await prisma.course.delete({ where: { id } }).catch(() => {});
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
