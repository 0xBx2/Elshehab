'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار أول دخول للأدمن: الباسورد المؤقت بيفتح صفحة تغيير الباسورد بس،
 * وبعد التغيير المؤقت مابيبقاش شغال، والطالب مابيشوفش الصفحة دي أصلًا.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);
const TEMP = 'temp-pass-' + STAMP;
const NEW = 'new-pass-' + STAMP;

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
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}), page.click('button[type=submit]')]);
  await s(900);
  return page.url();
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  let admin = null;
  let student = null;
  let browser = null;
  try {
    admin = await prisma.user.create({
      data: {
        name: `أدمن مؤقت ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(TEMP, 4),
        mustChangePassword: true,
        isActive: true,
      },
    });
    const course = await prisma.course.findFirst({ select: { id: true } });
    student = await createTestStudent(prisma, { enrollIn: course.id });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    const afterLogin = await login(page, adminPhone, TEMP);
    check('الدخول بالباسورد المؤقت بيوّدي لصفحة تغيير الباسورد', /\/account\/change-password/.test(afterLogin), afterLogin);

    const pageText = await page.evaluate(() => document.body.innerText);
    check('الصفحة عربية وفيها شرح ليه', /كلمة سر/.test(pageText) && /مؤقتة/.test(pageText));
    check('الصفحة بتطلب الباسورد الحالي', await page.evaluate(() => Boolean(document.querySelector('input[name="current"]'))));
    await page.screenshot({ path: '/downloads/admin-first-password.png' });

    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    await s(700);
    check('أي صفحة إدارية بترجّعه لصفحة التغيير', /\/account\/change-password/.test(page.url()), page.url());

    // باسورد حالي غلط
    await page.goto(`${BASE}/account/change-password?first=1`, { waitUntil: 'networkidle2' });
    await s(600);
    await page.type('input[name="current"]', 'wrong-current');
    await page.type('input[name="password"]', NEW);
    await page.type('input[name="confirm"]', NEW);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}), page.click('form.stack-12 button[type=submit]')]);
    await s(800);
    const wrongText = await page.evaluate(() => document.body.innerText);
    check('الباسورد الحالي الغلط بيترفض', /مش صح/.test(wrongText), page.url());
    check('الباسورد ماتغيرش بعد المحاولة الغلط', (await prisma.user.findUnique({ where: { id: admin.id } })).mustChangePassword === true);

    // تغيير صحيح
    await page.goto(`${BASE}/account/change-password?first=1`, { waitUntil: 'networkidle2' });
    await s(600);
    await page.type('input[name="current"]', TEMP);
    await page.type('input[name="password"]', NEW);
    await page.type('input[name="confirm"]', NEW);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}), page.click('form.stack-12 button[type=submit]')]);
    await s(1200);
    const afterChange = await page.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 300) }));
    check('التغيير بيوّدي للوحة', /\/admin/.test(afterChange.url) && !/change-password/.test(afterChange.url), afterChange.url);
    const row = await prisma.user.findUnique({ where: { id: admin.id } });
    check('العلامة اتشالت من قاعدة البيانات', row.mustChangePassword === false);
    check('الباسورد الجديد بقى هو الشغال', bcrypt.compareSync(NEW, row.passwordHash) === true);
    check('الباسورد المؤقت مابقاش شغال', bcrypt.compareSync(TEMP, row.passwordHash) === false);

    const auditRow = await prisma.auditLog.findFirst({ where: { action: 'auth.initial_password_changed', targetId: admin.id } });
    check('التغيير متسجل في سجل التدقيق', Boolean(auditRow));

    // الدخول بالباسورد المؤقت القديم مرفوض
    const anonContext = await browser.createBrowserContext();
    const anonPage = await anonContext.newPage();
    await anonPage.setViewport({ width: 1280, height: 950 });
    await login(anonPage, adminPhone, TEMP);
    const oldLoginText = await anonPage.evaluate(() => document.body.innerText);
    check('الدخول بالباسورد المؤقت بعد التغيير مرفوض', /مش مطابقة/.test(oldLoginText), anonPage.url());

    // الدخول بالباسورد الجديد شغال
    const newContext = await browser.createBrowserContext();
    const newPage = await newContext.newPage();
    await newPage.setViewport({ width: 1280, height: 950 });
    const newUrl = await login(newPage, adminPhone, NEW);
    check('الدخول بالباسورد الجديد شغال وبيوصل للوحة', /\/admin/.test(newUrl) && !/change-password/.test(newUrl), newUrl);

    // الطالب مابيشوفش الصفحة
    const studentContext = await browser.createBrowserContext();
    const studentPage = await studentContext.newPage();
    await studentPage.setViewport({ width: 1280, height: 950 });
    const studentUrl = await login(studentPage, student.phone, student.password);
    check('الطالب بيدخل عادي من غير صفحة التغيير', /\/dashboard/.test(studentUrl), studentUrl);
    await studentPage.goto(`${BASE}/account/change-password`, { waitUntil: 'networkidle2' });
    await s(600);
    check('الطالب لو فتح الصفحة بيتحوّل برّه', !/change-password/.test(studentPage.url()), studentPage.url());
    check('الطالب مش متعلّم عليه تغيير باسورد', (await prisma.user.findUnique({ where: { id: student.id } })).mustChangePassword === false);
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    if (browser) await browser.close();
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } });
    if (student) await removeTestStudent(prisma, student.id);
    check('مفيش حسابات اختبار سايبة', (await prisma.user.count()) === 1, String(await prisma.user.count()));
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})();
