'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار أكواد الاشتراك بكوتة حصص (مثلاً 4 حصص):
 * الأدمن بيولّد الكود بعدد حصص، الطالب بيفتح بيه 4 حصص واحدة واحدة،
 * الخامسة بتترفض، طالب تاني ميقدرش يستخدمه، وكود الدرس الكامل القديم لسه شغال.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};
const bodyText = (page) => page.evaluate(() => document.body.innerText);

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(700);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(800);
  return page.url();
}

/** يفتح كود ويختار حصة: بيستخدم فورم /redeem نفسه زي الطالب. */
async function redeem(page, code, lessonIndex = 0) {
  await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
  await s(600);
  await page.evaluate(() => { const el = document.querySelector('input[name="code"]'); if (el) el.value = ''; });
  await page.type('input[name="code"]', code);
  await page.evaluate(() => {
    document.querySelector('input[name="code"]').closest('form').querySelector('button[type=submit]').click();
  });
  const found = await page.waitForSelector('input[name="lessonId"]', { timeout: 12000 }).catch(() => null);
  await s(400);
  const afterCheck = await bodyText(page);
  if (process.env.QUOTA_DEBUG) {
    const inputs = await page.$$eval('input', (els) => els.map((e) => `${e.type}:${e.name}`));
    console.log('--- الحقول في الصفحة: ' + inputs.join(', '));
    console.log('--- بعد التحقق:\n' + afterCheck.slice(0, 1200));
  }
  if (!found) return { checked: afterCheck, redeemed: false };
  const radios = await page.$$('input[name="lessonId"]');
  await radios[Math.min(lessonIndex, radios.length - 1)].click();
  await page.evaluate(() => {
    const radio = document.querySelector('input[name="lessonId"]');
    const form = radio.closest('form');
    form.requestSubmit();
  });
  // التصريف بيعمل redirect من السيرفر، فبنستنى تغيّر المسار بدل مدة ثابتة
  for (let i = 0; i < 25; i += 1) {
    if (!page.url().endsWith('/redeem')) break;
    await s(400);
  }
  await s(600);
  const afterRedeem = await bodyText(page);
  if (process.env.QUOTA_DEBUG) console.log('--- بعد التصريف: ' + page.url() + '\n' + afterRedeem.slice(0, 500));
  return { checked: afterCheck, redeemed: true, url: page.url(), text: afterRedeem };
}

(async () => {
  let admin = null;
  const students = [];
  const courseIds = [];
  let legacyCourseId = null;
  let browser = null;

  try {
    const adminPhone = `0155${STAMP}5`.slice(0, 11);
    const adminPass = `quota-admin-${STAMP}`;
    admin = await prisma.user.create({
      data: {
        name: `أدمن كوتة ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });

    // كورس للصف التاني فيه 5 حصص مدفوعة
    const course = await prisma.course.create({ data: { title: `كورس كوتة ${STAMP}`, grade: '2', isPublished: true } });
    courseIds.push(course.id);
    const lessons = [];
    for (let i = 1; i <= 5; i += 1) {
      lessons.push(await prisma.lesson.create({ data: { title: `حصة كوتة ${i}`, courseId: course.id, price: 100, sortOrder: i } }));
    }

    // كورس قديم بكود درس كامل
    const legacyCourse = await prisma.course.create({ data: { title: `كورس قديم ${STAMP}`, grade: '2', isPublished: true } });
    legacyCourseId = legacyCourse.id;
    courseIds.push(legacyCourse.id);
    await prisma.lesson.create({ data: { title: 'حصة قديمة', courseId: legacyCourse.id } });
    const legacyCode = await prisma.code.create({
      data: { code: `LEGACY${STAMP}`.toUpperCase().slice(0, 12), scope: 'course', courseId: legacyCourse.id, maxUses: 1 },
    });

    const studentA = await createTestStudent(prisma, { grade: '2' });
    const studentB = await createTestStudent(prisma, { grade: '2' });
    students.push(studentA, studentB);

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

    // 1) الأدمن يولّد كود بـ 4 حصص من الفورم
    const actx = await browser.createBrowserContext();
    const apage = await actx.newPage();
    await apage.setViewport({ width: 1280, height: 1000 });
    await login(apage, adminPhone, adminPass);
    await apage.goto(`${BASE}/admin/codes`, { waitUntil: 'networkidle2' });
    await s(700);
    await apage.select('select[name="year"]', '2');
    await apage.evaluate(() => { document.querySelector('input[name="lessons"]').value = '4'; });
    await apage.evaluate(() => { document.querySelector('input[name="count"]').value = '1'; });
    await apage.evaluate(() => {
      document.querySelector('input[name="lessons"]').closest('form').querySelector('button[type="submit"]').click();
    });
    await s(2000);
    const created = await prisma.code.findFirst({ where: { scope: 'quota' }, orderBy: { createdAt: 'desc' } });
    check('الأدمن ولّد كود كوتة', !!created && created.lessonQuota === 4, JSON.stringify(created ? { scope: created.scope, quota: created.lessonQuota } : null));

    // 2) الطالب بيفتح 4 حصص واحدة واحدة
    const ctxA = await browser.createBrowserContext();
    const pageA = await ctxA.newPage();
    await pageA.setViewport({ width: 1280, height: 1000 });
    await login(pageA, studentA.phone, studentA.password);

    // 2) منطق التصريف نفسه: 4 حصص واحدة واحدة، والخامسة تترفض
    const { redeemLessonWithCode } = await import('node:url').then(({ pathToFileURL }) =>
      import(pathToFileURL(`${process.cwd()}/lib/codes-redeem.js`).href),
    );
    const userA = await prisma.user.findUnique({ where: { id: studentA.id }, select: { id: true, grade: true } });
    const userB = await prisma.user.findUnique({ where: { id: studentB.id }, select: { id: true, grade: true } });
    const asUser = (row) => ({ id: row.id, grade: row.grade, role: 'student' });
    const results = [];
    for (let i = 0; i < 4; i += 1) {
      try {
        await prisma.$transaction((tx) => redeemLessonWithCode(tx, { codeId: created.id, user: asUser(userA), lessonId: lessons[i].id }));
        results.push('ok');
      } catch (error) {
        results.push(error.message);
      }
    }
    check('الكود بيفتح 4 حصص ورا بعض', results.every((r) => r === 'ok'), JSON.stringify(results));

    const afterFour = await prisma.code.findUnique({ where: { id: created.id } });
    const purchases = await prisma.lessonPurchase.count({ where: { userId: studentA.id } });
    check('الكوتة اتصرفت 4 مرات', afterFour.quotaUsed === 4, `quotaUsed=${afterFour.quotaUsed}`);
    check('الطالب فتح 4 حصص مختلفة', purchases === 4, `purchases=${purchases}`);

    // 3) المحاولة الخامسة بتترفض
    let fifth = null;
    try {
      await prisma.$transaction((tx) => redeemLessonWithCode(tx, { codeId: created.id, user: asUser(userA), lessonId: lessons[4].id }));
    } catch (error) {
      fifth = error.message;
    }
    check('الحصة الخامسة بتترفض', fifth === 'QUOTA', `النتيجة=${fifth}`);
    const afterFifth = await prisma.code.findUnique({ where: { id: created.id } });
    check('المحاولة المرفوضة ماصرفتش حصة زيادة', afterFifth.quotaUsed === 4, `quotaUsed=${afterFifth.quotaUsed}`);

    // حصة مفتوحة بالفعل مابتاكلش من الكوتة
    const before = (await prisma.code.findUnique({ where: { id: created.id } })).quotaUsed;
    let owned = null;
    try {
      await prisma.$transaction((tx) => redeemLessonWithCode(tx, { codeId: created.id, user: asUser(userA), lessonId: lessons[0].id }));
    } catch (error) {
      owned = error.message;
    }
    const afterOwned = (await prisma.code.findUnique({ where: { id: created.id } })).quotaUsed;
    check('الحصة المفتوحة بالفعل مابتاكلش من الكوتة', owned === 'OWNED' && afterOwned === before, `${owned} · ${before}→${afterOwned}`);

    // 4) الطالب التاني ميقدرش يستخدم نفس الكود
    const ctxB = await browser.createBrowserContext();
    const pageB = await ctxB.newPage();
    await pageB.setViewport({ width: 1280, height: 1000 });
    await login(pageB, studentB.phone, studentB.password);
    let otherErr = null;
    try {
      await prisma.$transaction((tx) => redeemLessonWithCode(tx, { codeId: created.id, user: asUser(userB), lessonId: lessons[4].id }));
    } catch (error) {
      otherErr = error.message;
    }
    check('طالب تاني ميقدرش يستخدم كود حد', otherErr === 'OTHER', `النتيجة=${otherErr}`);
    const otherPurchases = await prisma.lessonPurchase.count({ where: { userId: studentB.id } });
    check('الطالب التاني مافتحش حصة', otherPurchases === 0, `purchases=${otherPurchases}`);

    // 5) كود الدرس الكامل القديم لسه شغال زي ما هو
    // كود الدرس الكامل بيتصرف جوّه خطوة التحقق نفسها (مسار قديم منفصل)، فبنختبره من الصفحة
    await pageB.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await s(600);
    await pageB.type('input[name="code"]', legacyCode.code);
    await pageB.evaluate(() => {
      document.querySelector('input[name="code"]').closest('form').querySelector('button[type="submit"]').click();
    });
    await s(2500);
    const legacy = { url: pageB.url() };
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: studentB.id, courseId: legacyCourse.id } },
    });
    check('كود الدرس الكامل القديم بيفتح الكورس', !!enrollment, JSON.stringify(legacy).slice(0, 140));

    // 6) صفحة التفعيل بتورّي كود الطالب اللي فاضل فيه حصص
    const quotaLeft = await prisma.code.create({
      data: { code: `LEFT${STAMP}`.toUpperCase().slice(0, 12), scope: 'quota', year: '2', lessonQuota: 2, quotaUsed: 0, usedByUserId: studentB.id },
    });
    await pageB.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await s(800);
    const redeemText = await bodyText(pageB);
    check('صفحة التفعيل بتعرض الكود الفاضل', redeemText.includes('أكوادك اللي لسه فيها حصص') && redeemText.includes('فاضل لك 2'), redeemText.slice(0, 160));
    await prisma.code.delete({ where: { id: quotaLeft.id } }).catch(() => {});
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    for (const st of students) {
      if (st) await removeTestStudent(prisma, st.id).catch(() => {});
    }
    await prisma.code.deleteMany({ where: { scope: 'quota' } }).catch(() => {});
    await prisma.redemption.deleteMany({ where: { userId: { in: students.map((x) => x.id) } } }).catch(() => {});
    for (const id of courseIds) await prisma.course.delete({ where: { id } }).catch(() => {});
    if (admin) {
      await prisma.code.deleteMany({ where: { createdBy: admin.id } }).catch(() => {});
      await prisma.session.deleteMany({ where: { userId: admin.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    }
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
