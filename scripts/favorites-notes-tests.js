'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار المفضلة وملاحظات الطالب:
 * إضافة/شيل المفضلة من صفحة الحصة، ظهورها في /favorites،
 * وحفظ الملاحظة وتعديلها ومسحها.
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
  let browser = null;
  try {
    const course = await prisma.course.findFirst({ select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');
    const lesson = await prisma.lesson.findFirst({ where: { courseId: course.id }, select: { id: true, title: true } });
    if (!lesson) throw new Error('مفيش حصة في قاعدة الاختبار');

    student = await createTestStudent(prisma, { enrollIn: course.id });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    const url = await login(page, student.phone, student.password);
    check('الطالب دخل', !/\/login/.test(url), url);

    const lessonUrl = `${BASE}/courses/${course.id}/lessons/${lesson.id}`;
    await page.goto(lessonUrl, { waitUntil: 'networkidle2' });
    await s(900);
    let text = await bodyText(page);
    check('زرار المفضلة موجود في صفحة الحصة', /ضيفها للمفضلة/.test(text), text.slice(0, 200));

    // إضافة للمفضلة
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.innerText.includes('ضيفها للمفضلة'));
      form.querySelector('button[type="submit"]').click();
    });
    await s(2000);
    check('المفضلة اتحفظت في القاعدة', (await prisma.lessonBookmark.count({ where: { userId: student.id, lessonId: lesson.id } })) === 1);
    text = await bodyText(page);
    check('الزرار بقى «شيلها من المفضلة»', /شيلها من المفضلة/.test(text), text.slice(0, 200));

    // بتظهر في /favorites
    await page.goto(`${BASE}/favorites`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await bodyText(page);
    check('الحصة ظاهرة في صفحة المفضلة', text.includes(lesson.title), text.slice(0, 300));

    // ملاحظة
    await page.goto(lessonUrl, { waitUntil: 'networkidle2' });
    await s(800);
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('textarea[name="body"]'));
      form.querySelector('textarea[name="body"]').value = 'ملاحظة أولى';
      form.querySelector('button[type="submit"]').click();
    });
    await s(2000);
    let note = await prisma.lessonNote.findUnique({ where: { userId_lessonId: { userId: student.id, lessonId: lesson.id } } });
    check('الملاحظة اتحفظت', note && note.body === 'ملاحظة أولى', note ? note.body : 'مفيش');

    // تعديل
    await page.goto(lessonUrl, { waitUntil: 'networkidle2' });
    await s(800);
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('textarea[name="body"]'));
      form.querySelector('textarea[name="body"]').value = 'ملاحظة معدّلة';
      form.querySelector('button[type="submit"]').click();
    });
    await s(2000);
    note = await prisma.lessonNote.findUnique({ where: { userId_lessonId: { userId: student.id, lessonId: lesson.id } } });
    check('التعديل اتحفظ في نفس الملاحظة', note && note.body === 'ملاحظة معدّلة', note ? note.body : 'مفيش');
    check('مفيش ملاحظة مكررة', (await prisma.lessonNote.count({ where: { userId: student.id } })) === 1);

    // بتظهر في المفضلة والملاحظات
    await page.goto(`${BASE}/favorites`, { waitUntil: 'networkidle2' });
    await s(800);
    text = await bodyText(page);
    check('الملاحظة ظاهرة في الصفحة', text.includes('ملاحظة معدّلة'), text.slice(0, 400));
    await page.screenshot({ path: '/downloads/student-favorites.png', fullPage: true });

    // مسح
    await page.goto(lessonUrl, { waitUntil: 'networkidle2' });
    await s(800);
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('textarea[name="body"]'));
      form.querySelector('textarea[name="body"]').value = '';
      form.querySelector('button[type="submit"]').click();
    });
    await s(2000);
    check('الملاحظة اتمسحت', (await prisma.lessonNote.count({ where: { userId: student.id } })) === 0);

    // شيل من المفضلة
    await page.goto(`${BASE}/favorites`, { waitUntil: 'networkidle2' });
    await s(800);
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.innerText.includes('شيلها'));
      form.querySelector('button[type="submit"]').click();
    });
    await s(2000);
    check('اتشالت من المفضلة', (await prisma.lessonBookmark.count({ where: { userId: student.id } })) === 0);

    // طالب تاني مابيشوفش ملاحظات غيره
    const other = await createTestStudent(prisma, { enrollIn: course.id });
    const otherContext = await browser.createBrowserContext();
    const otherPage = await otherContext.newPage();
    await otherPage.setViewport({ width: 1280, height: 950 });
    await login(otherPage, other.phone, other.password);
    await otherPage.goto(`${BASE}/favorites`, { waitUntil: 'networkidle2' });
    await s(700);
    const otherText = await bodyText(otherPage);
    check('طالب تاني مابيشوفش مفضلة غيره', !otherText.includes(lesson.title), otherText.slice(0, 200));
    await otherContext.close();
    await removeTestStudent(prisma, other.id);

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    await prisma.$disconnect();
  }
})();
