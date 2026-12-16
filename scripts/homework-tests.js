'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/**
 * اختبار الواجبات من الأول للآخر: الأستاذ ينزّل واجب، الطالب يسلّم، الأستاذ يصحح،
 * والطالب يشوف الدرجة والملاحظة.
 */

const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const ADMIN = { phone: '01000000001', password: 'admin12345' };
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');
const TITLE = `واجب اختبار ${Date.now()}`;

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) {
    pass += 1;
    console.log(`✔ ${name}`);
  } else {
    fail += 1;
    console.log(`✘ ${name} ${extra}`);
  }
};

async function login(browser, who) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 950 });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await new Promise((resolve) => setTimeout(resolve, 800));
  await page.type('input[name="identifier"]', who.phone);
  await page.type('input[name="password"]', who.password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);
  return page;
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  let fixture = null;
  try {
    const course = await prisma.course.findFirst({ orderBy: { sortOrder: 'asc' }, select: { id: true } });
    fixture = await createTestStudent(prisma, { enrollIn: course.id });
    const STUDENT = { phone: fixture.phone, password: fixture.password };

    const admin = await login(browser, ADMIN);
    await admin.goto(`${BASE}/admin/homework`, { waitUntil: 'networkidle2' });
    await admin.waitForSelector('select[name="courseId"]', { timeout: 20000 });
    await new Promise((resolve) => setTimeout(resolve, 600));

    const before = await admin.evaluate(() => document.querySelectorAll('.hw-admin').length);
    await admin.select('select[name="courseId"]', course.id);
    await admin.type('input[name="title"]', TITLE);
    await admin.type('textarea[name="description"]', 'اشرح الفرق بين الرابطة الأيونية والتساهمية بمثالين.');
    await admin.click('.hw-create button[type=submit]');
    await admin.waitForFunction(
      (title) => document.body.innerText.includes(title) || document.querySelector('.form-err'),
      { timeout: 15000 },
      TITLE,
    );
    const afterCreate = await admin.evaluate(() => ({
      count: document.querySelectorAll('.hw-admin').length,
      ok: document.querySelector('.form-ok')?.textContent || '',
    }));
    check('الأستاذ نزّل واجب جديد', afterCreate.count === before + 1 && /اتضاف/.test(afterCreate.ok), JSON.stringify(afterCreate));

    const student = await login(browser, STUDENT);
    await student.goto(`${BASE}/homework`, { waitUntil: 'networkidle2' });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const cardText = await student.evaluate(() => document.body.innerText);
    check('الطالب بيشوف الواجب في صفحته', cardText.includes(TITLE));

    const submitted = await student.evaluate((title) => {
      const cards = [...document.querySelectorAll('.hw-card')];
      const card = cards.find((item) => item.innerText.includes(title));
      const form = card?.querySelector('form.hw-form');
      if (!form) return false;
      form.querySelector('textarea').value =
        'الأيونية بتنتقل فيها الإلكترونات بين فلز ولافلز زي NaCl، والتساهمية بتشارك فيها الذرات إلكترونات زي H2O.';
      form.requestSubmit();
      return true;
    }, TITLE);
    check('فورم التسليم موجود', submitted);
    if (submitted) {
      await student.waitForFunction(
        () => document.querySelector('.form-ok') || document.querySelector('.form-err'),
        { timeout: 15000 },
      );
    }
    const afterSubmit = await student.evaluate(() => ({
      ok: document.querySelector('.form-ok')?.textContent || '',
      err: document.querySelector('.form-err')?.textContent || '',
    }));
    check('التسليم وصل', /التسليم وصل|اتحدّث/.test(afterSubmit.ok), JSON.stringify(afterSubmit));

    await admin.goto(`${BASE}/admin/homework`, { waitUntil: 'networkidle2' });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const opened = await admin.evaluate((title) => {
      const rows = [...document.querySelectorAll('.hw-admin')];
      const row = rows.find((item) => item.querySelector('summary')?.innerText.includes(title));
      if (!row) return null;
      row.open = true;
      const gradeForm = row.querySelector('.hw-grade');
      return gradeForm ? true : null;
    }, TITLE);
    check('التسليم ظاهر عند الأستاذ', Boolean(opened));

    const gradeFormHandle = await admin.evaluateHandle((title) => {
      const rows = [...document.querySelectorAll('.hw-admin')];
      const row = rows.find((item) => item.querySelector('summary')?.innerText.includes(title));
      return row ? row.querySelector('.hw-grade') : null;
    }, TITLE);
    const gradeForm = gradeFormHandle.asElement();
    if (gradeForm) {
      await admin.evaluate((title) => {
        const rows = [...document.querySelectorAll('.hw-admin')];
        const row = rows.find((item) => item.querySelector('summary')?.innerText.includes(title));
        const form = row.querySelector('.hw-grade');
        form.querySelector('input[name="score"]').value = '8';
        form.querySelector('input[name="feedback"]').value = 'إجابة مرتبة، ينقصك مثال تالت.';
        form.requestSubmit();
      }, TITLE);
      await admin.waitForFunction(() => document.querySelector('.form-ok') || document.querySelector('.form-err'), { timeout: 15000 });
    }
    const afterGrade = await admin.evaluate(() => document.querySelector('.form-ok')?.textContent || '');
    check('الدرجة اتسجلت', /اتسجلت/.test(afterGrade), afterGrade);

    await student.goto(`${BASE}/homework`, { waitUntil: 'networkidle2' });
    const studentAfter = await student.evaluate(() => document.body.innerText);
    check('الطالب بيشوف درجته', /8 \/ 10/.test(studentAfter), studentAfter.slice(0, 200));
    check('الطالب بيشوف ملاحظة الأستاذ', studentAfter.includes('إجابة مرتبة'));

    const row = await prisma.assignment.findFirst({ where: { title: TITLE }, include: { submissions: true } });
    check('التسليم متسجل في القاعدة بدرجة', row?.submissions?.[0]?.score === 8, JSON.stringify(row?.submissions?.[0]?.score));

    await prisma.assignment.delete({ where: { id: row.id } });
    const gone = await prisma.assignment.findUnique({ where: { id: row.id } });
    check('حذف الواجب بيحذف تسليماته', gone === null);

    // الإشعار اللي اتبعت مع الواجب بيتشال معاه، عشان الاختبار ميسيبش أثر في بيانات حقيقية
    await prisma.notification.deleteMany({ where: { title: { contains: TITLE } } });
    check('مفيش إشعار واجب سايب', (await prisma.notification.count({ where: { title: { contains: TITLE } } })) === 0);
  } catch (error) {
    console.error('FAILED', error);
    fail += 1;
  } finally {
    if (fixture) {
      await prisma.notification.deleteMany({ where: { userId: fixture.id } });
      await prisma.submission.deleteMany({ where: { userId: fixture.id } });
      const removed = await removeTestStudent(prisma, fixture.id);
      check('حساب الاختبار اتشال من القاعدة', removed === 1, String(removed));
    }
    await browser.close();
    await prisma.$disconnect();
    console.log(`\n${pass} ناجح / ${fail} فاشل`);
    process.exit(fail ? 1 : 0);
  }
})();
