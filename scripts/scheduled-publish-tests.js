'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/** اختبار النشر المجدول للحصص والواجبات: مش ظاهر قبل الوقت، وبيظهر بعده. */

const puppeteer = require('puppeteer-core');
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

(async () => {
  let student = null;
  let lesson = null;
  let assignment = null;
  let browser = null;
  try {
    const course = await prisma.course.findFirst({ where: { isPublished: true }, select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');

    lesson = await prisma.lesson.create({
      data: {
        courseId: course.id,
        title: `حصة مجدولة ${STAMP}`,
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        isFree: true,
        sortOrder: 96,
        publishAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      select: { id: true, title: true },
    });
    assignment = await prisma.assignment.create({
      data: {
        courseId: course.id,
        title: `واجب مجدول ${STAMP}`,
        isPublished: true,
        publishAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      select: { id: true, title: true },
    });

    student = await createTestStudent(prisma, { enrollIn: course.id });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 950 });
    await login(page, student.phone, student.password);

    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await s(800);
    let text = await bodyText(page);
    check('الحصة المجدولة مش ظاهرة في الكورس', !text.includes(lesson.title), text.slice(0, 200));

    await page.goto(`${BASE}/courses/${course.id}/lessons/${lesson.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    text = await bodyText(page);
    check('صفحة الحصة المجدولة مش بتفتح للطالب', !text.includes(lesson.title), text.slice(0, 200));

    await page.goto(`${BASE}/homework`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await bodyText(page);
    check('الواجب المجدول مش ظاهر في الواجبات', !text.includes(assignment.title), text.slice(0, 200));

    // بعد الوقت
    await prisma.lesson.update({ where: { id: lesson.id }, data: { publishAt: new Date(Date.now() - 60 * 1000) } });
    await prisma.assignment.update({ where: { id: assignment.id }, data: { publishAt: new Date(Date.now() - 60 * 1000) } });

    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await bodyText(page);
    check('الحصة ظهرت بعد وقت النشر', text.includes(lesson.title), text.slice(0, 300));

    await page.goto(`${BASE}/courses/${course.id}/lessons/${lesson.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    text = await bodyText(page);
    check('صفحة الحصة بقت تفتح', text.includes(lesson.title), text.slice(0, 200));

    await page.goto(`${BASE}/homework`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await bodyText(page);
    check('الواجب ظهر بعد وقت النشر', text.includes(assignment.title), text.slice(0, 300));

    // من غير جدولة: ظاهر على طول
    await prisma.lesson.update({ where: { id: lesson.id }, data: { publishAt: null } });
    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    check('حصة من غير جدولة ظاهرة', (await bodyText(page)).includes(lesson.title));

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (assignment) await prisma.assignment.deleteMany({ where: { id: assignment.id } }).catch(() => {});
    if (lesson) await prisma.lesson.deleteMany({ where: { id: lesson.id } }).catch(() => {});
    if (student) {
      await prisma.enrollment.deleteMany({ where: { userId: student.id } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: student.id } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
})();
