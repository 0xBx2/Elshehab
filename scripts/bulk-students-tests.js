'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/** اختبار العمليات الجماعية: تفعيل/إيقاف، تغيير الصف، فتح كورس، وتأكيد الحسابات. */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent } = require('./test-fixtures.js');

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

async function runBulk(page, { ids, action, grade, courseId, days }) {
  await page.evaluate(({ ids: list, action: act, grade: gr, courseId: cid, days: d }) => {
    document.querySelectorAll('.bulk-check input').forEach((box) => { box.checked = list.includes(box.value); });
    const bar = document.querySelector('.bulk-bar');
    bar.querySelector('select[name="action"]').value = act;
    if (gr) bar.querySelector('select[name="grade"]').value = gr;
    if (cid) bar.querySelector('select[name="courseId"]').value = cid;
    if (d) bar.querySelector('select[name="days"]').value = String(d);
    bar.querySelector('button[type="submit"]').click();
  }, { ids, action, grade, courseId, days });
  for (let i = 0; i < 20; i += 1) {
    await s(300);
    const text = await bodyText(page);
    if (/اتفعّل|اتوقف|اتغير صف|اتفتح|اتأكد/.test(text)) return text;
  }
  return bodyText(page);
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  const created = [];
  let admin = null;
  let browser = null;

  try {
    const course = await prisma.course.findFirst({ select: { id: true, title: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');

    admin = await prisma.user.create({
      data: {
        name: `أدمن جماعي ${STAMP}`, phone: adminPhone, role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4), mustChangePassword: false, isActive: true,
      },
    });
    for (let i = 0; i < 3; i += 1) {
      const student = await createTestStudent(prisma, {});
      created.push(student);
    }
    const ids = created.map((row) => row.id);

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    await login(page, adminPhone, adminPass);
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(900);
    check('شريط العمليات الجماعية ظاهر', await page.evaluate(() => Boolean(document.querySelector('.bulk-bar'))));
    check('كل طالب عنده شيك بوكس', (await page.evaluate(() => document.querySelectorAll('.bulk-check input').length)) >= 3);

    // إيقاف
    let text = await runBulk(page, { ids, action: 'deactivate' });
    check('رسالة الإيقاف ظاهرة', /اتوقف 3/.test(text), text.slice(0, 200));
    check('الحسابات اتوقفت فعلًا', (await prisma.user.count({ where: { id: { in: ids }, isActive: false } })) === 3);

    // تفعيل
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await runBulk(page, { ids, action: 'activate' });
    check('التفعيل رجّعهم', (await prisma.user.count({ where: { id: { in: ids }, isActive: true } })) === 3, text.slice(0, 120));

    // تغيير الصف
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await runBulk(page, { ids, action: 'grade', grade: '3' });
    check('الصف اتغير للتلاتة', (await prisma.user.count({ where: { id: { in: ids }, grade: '3' } })) === 3, text.slice(0, 120));

    // فتح كورس
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await runBulk(page, { ids, action: 'enroll', courseId: course.id, days: 30 });
    check('رسالة فتح الكورس ظاهرة', /اتفتح/.test(text), text.slice(0, 200));
    const enrollments = await prisma.enrollment.count({ where: { userId: { in: ids }, courseId: course.id } });
    check('الكورس اتفتح للتلاتة', enrollments === 3, String(enrollments));
    const withExpiry = await prisma.enrollment.count({ where: { userId: { in: ids }, courseId: course.id, expiresAt: { not: null } } });
    check('المدة اتحددت', withExpiry === 3, String(withExpiry));

    // تأكيد الحسابات
    await prisma.user.updateMany({ where: { id: { in: ids } }, data: { emailVerified: false, phoneVerified: false } });
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await runBulk(page, { ids, action: 'verify' });
    check('التأكيد اشتغل', (await prisma.user.count({ where: { id: { in: ids }, emailVerified: true, phoneVerified: true } })) === 3, text.slice(0, 120));

    // من غير اختيار
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(800);
    await page.evaluate(() => {
      document.querySelectorAll('.bulk-check input').forEach((box) => { box.checked = false; });
      document.querySelector('.bulk-bar button[type="submit"]').click();
    });
    await s(1500);
    text = await bodyText(page);
    check('من غير اختيار بيترفض برسالة', /اختار طالب واحد على الأقل/.test(text), text.slice(0, 200));

    // الشيك بوكس مايفتحش الكارت
    await page.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(800);
    const opened = await page.evaluate(() => {
      const details = document.querySelector('details.panel');
      const wasOpen = details.open;
      details.querySelector('.bulk-check').click();
      return details.open !== wasOpen;
    });
    check('الضغط على الشيك بوكس مايفتحش كارت الطالب', opened === false);

    await page.screenshot({ path: '/downloads/admin-bulk-students.png', fullPage: false });

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    for (const student of created) {
      await prisma.enrollment.deleteMany({ where: { userId: student.id } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: student.id } }).catch(() => {});
    }
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
