'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار إدارة أولياء الأمور وسجل النشاط:
 * لوحة أولياء الأمور بتعرض الربط، فك الربط بيشتغل، الكود بيتجدد،
 * وسجل النشاط بيجمع الأحداث ويفلترها.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(800);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(900);
  return page.url();
}

const bodyText = (page) => page.evaluate(() => document.body.innerText);

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  const ids = { users: [], links: [], exam: null };
  let browser = null;

  try {
    const course = await prisma.course.findFirst({ select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');

    const admin = await prisma.user.create({
      data: {
        name: `أدمن أولياء ${STAMP}`, phone: adminPhone, role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4), mustChangePassword: false, isActive: true,
      },
    });
    ids.users.push(admin.id);

    const parent = await prisma.user.create({
      data: {
        name: `ولي أمر ${STAMP}`, phone: `010${STAMP}${'11'}`, role: 'parent',
        passwordHash: bcrypt.hashSync('parent12345', 4), isActive: true,
      },
    });
    ids.users.push(parent.id);

    const student = await prisma.user.create({
      data: {
        name: `طالب ولي ${STAMP}`, phone: `011${STAMP}${'22'}`, role: 'student', grade: '2',
        passwordHash: bcrypt.hashSync('student12345', 4), phoneVerified: true, emailVerified: true,
        isActive: true, parentCode: 'ABCD1234',
      },
    });
    ids.users.push(student.id);
    await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id, source: 'admin' } });

    const link = await prisma.parentLink.create({ data: { parentId: parent.id, studentId: student.id } });
    ids.links.push(link.id);

    // نشاط للطالب عشان يبان في السجل
    const exam = await prisma.exam.create({
      data: {
        courseId: course.id, title: `امتحان سجل ${STAMP}`, isPublished: true,
        questions: { create: [{ topic: 'symbols', text: 'س', options: JSON.stringify(['أ', 'ب']), correctIndex: 0 }] },
      },
    });
    ids.exam = exam.id;
    await prisma.attempt.create({
      data: {
        examId: exam.id, userId: student.id, status: 'submitted', submittedAt: new Date(),
        score: 1, total: 1, answers: JSON.stringify({}),
      },
    });
    await prisma.walletEntry.create({ data: { userId: student.id, amount: 150, kind: 'topup', reason: 'شحن اختبار' } });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    const url = await login(page, adminPhone, adminPass);
    check('الأدمن دخل', /\/admin/.test(url), url);

    // ── لوحة أولياء الأمور
    await page.goto(`${BASE}/admin/parents`, { waitUntil: 'networkidle2' });
    await s(900);
    let text = await bodyText(page);
    check('صفحة أولياء الأمور بتفتح', /أولياء الأمور/.test(text), text.slice(0, 150));
    check('ولي الأمر ظاهر بالاسم', text.includes(parent.name), text.slice(0, 300));
    check('الطالب المرتبط ظاهر', text.includes(student.name), text.slice(0, 300));
    await page.screenshot({ path: '/downloads/admin-parents.png', fullPage: true });

    // فك الربط
    await page.evaluate((studentName) => {
      const row = [...document.querySelectorAll('table.table tbody tr')].find((tr) => tr.innerText.includes(studentName));
      row.querySelector('form button[type="submit"]').click();
    }, student.name);
    await s(2000);
    check('فك الربط اشتغل', (await prisma.parentLink.count({ where: { parentId: parent.id } })) === 0);
    const afterUnlink = await bodyText(page);
    check('رسالة فك الربط ظاهرة', /اتفك الربط/.test(afterUnlink), afterUnlink.slice(0, 200));

    // تجديد الكود
    await page.evaluate((studentName) => {
      const row = [...document.querySelectorAll('table.table tbody tr')].find((tr) => tr.innerText.includes(studentName));
      row.querySelector('form button[type="submit"]').click();
    }, student.name);
    await s(2000);
    const refreshed = await prisma.user.findUnique({ where: { id: student.id }, select: { parentCode: true } });
    check('الكود اتجدد', refreshed.parentCode && refreshed.parentCode !== 'ABCD1234', refreshed.parentCode);
    const afterCode = await bodyText(page);
    check('الكود الجديد ظاهر في الرسالة', afterCode.includes(refreshed.parentCode), afterCode.slice(0, 250));

    // ── سجل النشاط
    await page.goto(`${BASE}/admin/activity`, { waitUntil: 'networkidle2' });
    await s(900);
    text = await bodyText(page);
    check('سجل النشاط بيفتح', /سجل النشاط/.test(text), text.slice(0, 150));
    check('محاولة الطالب ظاهرة', text.includes(student.name) && text.includes(`امتحان سجل ${STAMP}`), text.slice(0, 400));
    check('حركة المحفظة ظاهرة', /\+150 ج/.test(text), text.slice(0, 500));
    await page.screenshot({ path: '/downloads/admin-activity.png', fullPage: true });

    // فلترة بالنوع
    await page.goto(`${BASE}/admin/activity?kind=wallet`, { waitUntil: 'networkidle2' });
    await s(700);
    text = await bodyText(page);
    check('فلتر المحفظة بيشيل الامتحانات', !text.includes(`امتحان سجل ${STAMP}`) && /\+150 ج/.test(text), text.slice(0, 400));

    // بحث بالاسم
    await page.goto(`${BASE}/admin/activity?q=${encodeURIComponent(student.name)}`, { waitUntil: 'networkidle2' });
    await s(700);
    text = await bodyText(page);
    check('البحث بالاسم بيرجّع نشاطه', text.includes(student.name), text.slice(0, 300));

    // مفيش نشاط لاسم مش موجود
    await page.goto(`${BASE}/admin/activity?q=zzz-${STAMP}-none`, { waitUntil: 'networkidle2' });
    await s(700);
    text = await bodyText(page);
    check('اسم مش موجود بيرجّع فاضي', /مفيش نشاط مطابق/.test(text), text.slice(0, 300));

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (ids.exam) await prisma.exam.deleteMany({ where: { id: ids.exam } }).catch(() => {});
    await prisma.parentLink.deleteMany({ where: { parentId: { in: ids.users } } }).catch(() => {});
    await prisma.walletEntry.deleteMany({ where: { userId: { in: ids.users } } }).catch(() => {});
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids.users } } }).catch(() => {});
    await prisma.enrollment.deleteMany({ where: { userId: { in: ids.users } } }).catch(() => {});
    await prisma.session.deleteMany({ where: { userId: { in: ids.users } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: ids.users } } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
