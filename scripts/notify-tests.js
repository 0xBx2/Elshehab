'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/**
 * اختبار إشعارات المحتوى الجديد: حصة جديدة، امتحان جديد، وامتحان مخفي بيتنشر بعدين.
 * بيتأكد إن الإشعار بيوصل للطالب المشترك بس، ومش بيتبعت لنفس الامتحان مرتين.
 */

const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const ADMIN = { phone: '01000000001', password: 'admin12345' };
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');
const STAMP = Date.now();
const LESSON = `حصة إشعار ${STAMP}`;
const EXAM = `امتحان إشعار ${STAMP}`;
const DRAFT = `امتحان مخفي ${STAMP}`;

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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function login(browser, who) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 950 });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await sleep(800);
  await page.type('input[name="identifier"]', who.phone);
  await page.type('input[name="password"]', who.password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);
  return page;
}

/** بيملا الفورم اللي فيه input بالـplaceholder المطلوب ويسلّمه. */
async function submitForm(page, placeholder, values) {
  await page.evaluate(
    ({ placeholder, values }) => {
      const form = [...document.querySelectorAll('form')].find((f) => f.querySelector(`input[placeholder*="${placeholder}"]`));
      if (!form) throw new Error('form not found: ' + placeholder);
      for (const [name, value] of Object.entries(values)) {
        const field = form.querySelector(`[name="${name}"]`);
        if (!field) throw new Error('field not found: ' + name);
        if (field.type === 'checkbox') field.checked = Boolean(value);
        else field.value = String(value);
      }
      form.requestSubmit();
    },
    { placeholder, values },
  ).catch(() => {});
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}), Promise.resolve()]);
  await page.waitForFunction(() => document.querySelector('.form-ok') || document.querySelector('.form-err'), { timeout: 8000 }).catch(() => {});
  await sleep(400);
  return page.evaluate(() => ({
    ok: document.querySelector('.form-ok')?.textContent || '',
    err: document.querySelector('.form-err')?.textContent || '',
  }));
}

(async () => {
  const course = await prisma.course.findFirst({ where: { title: { contains: 'تانية ثانوي' } }, select: { id: true, title: true, isPublished: true } });
  if (!course) throw new Error('مفيش كورس اختبار');
  const fixture = await createTestStudent(prisma, { enrollIn: course.id });
  const STUDENT = { phone: fixture.phone, password: fixture.password };
  const student = { id: fixture.id };

  const before = await prisma.notification.count({ where: { userId: student.id } });

  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const admin = await login(browser, ADMIN);
    await admin.goto(`${BASE}/admin/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await sleep(1200);

    /* ------------------------------- حصة جديدة ------------------------------- */
    const lessonRes = await submitForm(admin, 'الحصة الأول', { title: LESSON, summary: 'شرح مبسط للتفاعلات' });
    const lessonRow = await prisma.lesson.findFirst({ where: { title: LESSON }, select: { id: true } });
    check('الحصة اتضافت', Boolean(lessonRow), JSON.stringify({ lessonRes, lessonRow }));
    const lessonNote = await prisma.notification.findFirst({ where: { userId: student.id, type: 'lesson', title: { contains: LESSON } } });
    check('إشعار الحصة الجديدة وصل للطالب المشترك', Boolean(lessonNote), JSON.stringify(lessonNote));
    check('إشعار الحصة بيفتح صفحة الحصة نفسها', lessonNote?.href === `/courses/${course.id}/lessons/${lessonRow?.id}`, lessonNote?.href || '');
    check('إشعار الحصة نوعه صح وعنوانه واضح', lessonNote?.type === 'lesson' && lessonNote?.title.includes('حصة جديدة'), lessonNote?.title || '');

    /* ------------------------------ امتحان منشور ------------------------------ */
    await admin.goto(`${BASE}/admin/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await sleep(1200);
    const examRes = await submitForm(admin, 'امتحان الحصة الأول', { title: EXAM, isPublished: true });
    const examRow = await prisma.exam.findFirst({ where: { title: EXAM }, select: { id: true, isPublished: true } });
    check('الامتحان اتعمل', Boolean(examRow) && examRow.isPublished, JSON.stringify({ examRow, examRes }));
    const examNote = await prisma.notification.findFirst({ where: { userId: student.id, type: 'exam', title: { contains: EXAM } } });
    check('إشعار الامتحان المنشور وصل', Boolean(examNote), JSON.stringify(examNote));
    check('إشعار الامتحان بيفتح صفحة الامتحان', examNote?.href === `/exams/${examRow?.id}`, examNote?.href || '');

    /* ------------------------------ امتحان مخفي ------------------------------ */
    await admin.goto(`${BASE}/admin/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await sleep(1200);
    const draftRes = await submitForm(admin, 'امتحان الحصة الأول', { title: DRAFT, isPublished: false });
    const draftRow = await prisma.exam.findFirst({ where: { title: DRAFT }, select: { id: true, isPublished: true } });
    check('الامتحان المخفي اتعمل', Boolean(draftRow), JSON.stringify({ draftRow, draftRes }));
    check('الامتحان المخفي مش منشور فعلاً', draftRow?.isPublished === false, String(draftRow?.isPublished));
    const draftNote = await prisma.notification.findFirst({ where: { userId: student.id, title: { contains: DRAFT } } });
    check('الامتحان المخفي مبعتش إشعار', draftNote === null, JSON.stringify(draftNote));

    /* --------------------------- نشره بعدين = إشعار واحد --------------------------- */
    await admin.goto(`${BASE}/admin/exams/${draftRow.id}`, { waitUntil: 'networkidle2' });
    await sleep(1200);
    await admin.evaluate(() => {
      const box = document.querySelector('input[name="isPublished"]');
      box.checked = true;
      box.form.requestSubmit();
    });
    await sleep(1500);
    const publishNotes = await prisma.notification.count({ where: { userId: student.id, title: { contains: DRAFT } } });
    check('النشر بعد الإخفاء بعت إشعار واحد', publishNotes === 1, String(publishNotes));

    // حفظ تاني من غير تغيير النشر: مفيش إشعار تاني
    await admin.evaluate(() => document.querySelector('input[name="isPublished"]').form.requestSubmit());
    await sleep(1500);
    const publishNotes2 = await prisma.notification.count({ where: { userId: student.id, title: { contains: DRAFT } } });
    check('حفظ من غير تغيير النشر مبعتش إشعار تاني', publishNotes2 === 1, String(publishNotes2));

    /* --------------------------- الطالب بيشوفها في المتصفح --------------------------- */
    const studentPage = await login(browser, STUDENT);
    await studentPage.goto(`${BASE}/notifications`, { waitUntil: 'networkidle2' });
    await sleep(1200);
    const pageText = await studentPage.evaluate(() => document.body.innerText);
    check('الطالب بيشوف إشعار الحصة في صفحة الإشعارات', pageText.includes(LESSON));
    check('الطالب بيشوف إشعار الامتحان في صفحة الإشعارات', pageText.includes(EXAM));
    const total = await prisma.notification.count({ where: { userId: student.id } });
    check('العدد زاد بـ3 إشعارات بالظبط', total === before + 3, `${before} → ${total}`);

    /* ---------------------------------- تنظيف ---------------------------------- */
    await prisma.notification.deleteMany({ where: { title: { contains: String(STAMP) } } });
    await prisma.exam.deleteMany({ where: { title: { in: [EXAM, DRAFT] } } });
    await prisma.lesson.deleteMany({ where: { title: LESSON } });
    const leftovers = await prisma.notification.count({ where: { title: { contains: String(STAMP) } } });
    check('مفيش بيانات اختبار سايبة', leftovers === 0, String(leftovers));
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    await browser.close();
    const removed = await removeTestStudent(prisma, student.id);
    check('حساب الاختبار اتشال من القاعدة', removed === 1, String(removed));
    await prisma.$disconnect();
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
