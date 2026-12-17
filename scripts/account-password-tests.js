'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار كلمة السر للطالب: يغيّرها بنفسه من صفحة حسابه،
 * والأستاذ يقدر يعيّنله واحدة جديدة من صفحة الطلاب.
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

/** دخول عادي من صفحة الدخول. */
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

/** بيملا فورم كلمة السر ويبعت الزرار اللي جوه الفورم نفسه (الهيدر فيه فورم خروج كمان). */
async function submitPasswordForm(page, { current, password, confirm }) {
  await page.goto(`${BASE}/account/password`, { waitUntil: 'networkidle2' });
  await s(700);
  // قواعد المتصفح بتمنع الإرسال قبل 8 حروف — عايزين نتأكد إن السيرفر نفسه بيرفض
  await page.evaluate(() => {
    document.querySelectorAll('input[minlength]').forEach((input) => input.removeAttribute('minlength'));
  });
  if (current !== undefined) await page.type('input[name="current"]', current);
  if (password !== undefined) await page.type('input[name="password"]', password);
  if (confirm !== undefined) await page.type('input[name="confirm"]', confirm);
  await page.evaluate(() => {
    const form = document.querySelector('input[name="current"]').closest('form');
    form.querySelector('button[type="submit"]').click();
  });
  await s(1600);
  return bodyText(page);
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  const newPass = `new-pass-${STAMP}`;
  const resetPass = `reset-pass-${STAMP}`;
  let admin = null;
  let student = null;
  let browser = null;

  try {
    admin = await prisma.user.create({
      data: {
        name: `أدمن كلمة السر ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    student = await createTestStudent(prisma, {});

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

    // جلسة تانية قبل التغيير — لازم تخرج لوحدها بعد التغيير
    const otherContext = await browser.createBrowserContext();
    const otherPage = await otherContext.newPage();
    await otherPage.setViewport({ width: 1280, height: 950 });
    const otherUrl = await login(otherPage, student.phone, student.password);
    check('جلسة تانية فتحت قبل التغيير', !/\/login/.test(otherUrl), otherUrl);

    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    const studentUrl = await login(page, student.phone, student.password);
    check('الطالب دخل بحسابه', !/\/login/.test(studentUrl), studentUrl);

    await page.goto(`${BASE}/account/password`, { waitUntil: 'networkidle2' });
    await s(700);
    const pageText = await bodyText(page);
    check('صفحة كلمة السر بتفتح للطالب', /كلمة سر جديدة/.test(pageText), pageText.slice(0, 200));
    check('الصفحة بتعرض بيانات الحساب', pageText.includes(student.name));

    const header = await page.evaluate(() => ({
      links: [...document.querySelectorAll('.head-actions a, .site-nav a')].map((node) => `${node.innerText.trim()}→${node.getAttribute('href')}`),
      body: document.body.innerText,
    }));
    check('هيدر الطالب فيه «كلمة السر»', header.links.some((link) => link.includes('كلمة السر')), header.links.join(' | '));
    check('هيدر الطالب مفيهوش روابط إدارة', !header.links.some((link) => /\/admin/.test(link)), header.links.join(' | '));
    await page.screenshot({ path: '/downloads/account-password.png', fullPage: true });

    let text = await submitPasswordForm(page, { current: 'wrong-pass-1', password: newPass, confirm: newPass });
    check('كلمة السر الحالية الغلط بترفض', /كلمة السر الحالية مش صح/.test(text), text.slice(0, 200));

    text = await submitPasswordForm(page, { current: student.password, password: 'short', confirm: 'short' });
    check('كلمة سر قصيرة بترفض من السيرفر', /8 حروف أو أكتر/.test(text), text.slice(0, 200));

    text = await submitPasswordForm(page, { current: student.password, password: newPass, confirm: `${newPass}x` });
    check('التأكيد اللي مش متطابق بترفض', /مش متطابقين/.test(text), text.slice(0, 200));

    text = await submitPasswordForm(page, { current: student.password, password: student.password, confirm: student.password });
    check('نفس كلمة السر الحالية بترفض', /مختلفة عن الحالية/.test(text), text.slice(0, 200));

    text = await submitPasswordForm(page, { current: student.password, password: newPass, confirm: newPass });
    check('التغيير بينجح', /كلمة السر اتغيرت/.test(text), text.slice(0, 200));

    const stored = await prisma.user.findUnique({ where: { id: student.id }, select: { passwordHash: true } });
    check('الجديد اتحفظ في القاعدة', bcrypt.compareSync(newPass, stored.passwordHash));
    check('القديم مابقاش شغال في القاعدة', !bcrypt.compareSync(student.password, stored.passwordHash));

    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(700);
    check('الجهاز اللي غيّر بيفضل داخل', !/\/login/.test(page.url()), page.url());

    await otherPage.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(700);
    check('الجلسة التانية خرجت لوحدها', /\/login/.test(otherPage.url()), otherPage.url());
    await otherContext.close();

    const freshContext = await browser.createBrowserContext();
    const freshPage = await freshContext.newPage();
    await freshPage.setViewport({ width: 1280, height: 950 });
    const oldLogin = await login(freshPage, student.phone, student.password);
    check('الدخول بكلمة السر القديمة بقى مرفوض', /\/login/.test(oldLogin), oldLogin);
    const newLogin = await login(freshPage, student.phone, newPass);
    check('الدخول بكلمة السر الجديدة شغال', !/\/login/.test(newLogin), newLogin);

    const auditRow = await prisma.auditLog.findFirst({
      where: { action: 'auth.password_changed', targetId: student.id },
      orderBy: { createdAt: 'desc' },
    });
    check('التغيير مسجل في سجل التدقيق', Boolean(auditRow));
    await freshContext.close();

    // الأستاذ بيعيّن كلمة سر جديدة من صفحة الطلاب
    const adminContext = await browser.createBrowserContext();
    const adminPage = await adminContext.newPage();
    await adminPage.setViewport({ width: 1280, height: 1000 });
    const adminUrl = await login(adminPage, adminPhone, adminPass);
    check('الأدمن دخل', /\/admin/.test(adminUrl), adminUrl);
    await adminPage.goto(`${BASE}/admin/students?q=${student.phone}`, { waitUntil: 'networkidle2' });
    await s(900);
    const reset = await adminPage.evaluate(({ id, password }) => {
      const form = [...document.querySelectorAll('form')]
        .find((node) => node.querySelector(`input[name="id"][value="${id}"]`) && node.querySelector('input[name="password"]'));
      if (!form) return false;
      form.querySelector('input[name="password"]').value = password;
      form.querySelector('button[type="submit"]').click();
      return true;
    }, { id: student.id, password: resetPass });
    check('فورم تعيين كلمة السر موجود في صفحة الطالب', reset);
    // الرسالة بتظهر كـ toast وبعدين بتختفي، فبنستناها لحد 5 ثواني
    let adminText = '';
    for (let i = 0; i < 16; i += 1) {
      await s(300);
      adminText = await bodyText(adminPage);
      if (/تم تغيير كلمة السر/.test(adminText)) break;
    }
    check('التعيين بيرجّع رسالة نجاح', /تم تغيير كلمة السر/.test(adminText), adminText.replace(/\s+/g, ' ').slice(0, 200));

    const resetStored = await prisma.user.findUnique({ where: { id: student.id }, select: { passwordHash: true } });
    check('كلمة السر الجديدة من الأستاذ اتحفظت', bcrypt.compareSync(resetPass, resetStored.passwordHash));

    const lastContext = await browser.createBrowserContext();
    const lastPage = await lastContext.newPage();
    await lastPage.setViewport({ width: 1280, height: 950 });
    const resetLogin = await login(lastPage, student.phone, resetPass);
    check('الطالب دخل بكلمة السر اللي الأستاذ عيّنها', !/\/login/.test(resetLogin), resetLogin);
    await lastContext.close();
    await adminContext.close();

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    await prisma.$disconnect();
  }
})();
