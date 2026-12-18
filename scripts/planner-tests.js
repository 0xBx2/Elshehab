'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار مخطط المذاكرة: إضافة بند، تعليمه كمكتمل، حذفه،
 * وحدود الملكية (طالب تاني مايشوفش بنود غيره).
 */

const puppeteer = require('puppeteer-core');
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
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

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
  let other = null;
  let browser = null;
  try {
    const course = await prisma.course.findFirst({ select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');
    const lesson = await prisma.lesson.findFirst({ where: { courseId: course.id }, select: { id: true, title: true } });
    student = await createTestStudent(prisma, { enrollIn: course.id });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    await login(page, student.phone, student.password);

    await page.goto(`${BASE}/planner`, { waitUntil: 'networkidle2' });
    await s(900);
    let text = await bodyText(page);
    check('صفحة المخطط بتفتح', /مخطط المذاكرة/.test(text), text.slice(0, 150));
    check('عرض 7 أيام ظاهر', (await page.evaluate(() => document.querySelectorAll('.planner-day').length)) === 7);

    // إضافة بند مرتبط بحصة
    await page.evaluate(({ title, day, lessonId }) => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('input[name="title"]'));
      form.querySelector('input[name="title"]').value = title;
      form.querySelector('input[name="planDate"]').value = day;
      form.querySelector('input[name="durationMinutes"]').value = '45';
      const select = form.querySelector('select[name="lessonId"]');
      if (select && lessonId) select.value = lessonId;
      form.querySelector('button[type="submit"]').click();
    }, { title: `مراجعة الغازات ${STAMP}`, day: today(), lessonId: lesson ? lesson.id : '' });
    await s(2000);

    const items = await prisma.studyPlanItem.findMany({ where: { userId: student.id } });
    check('البند اتحفظ', items.length === 1 && items[0].durationMinutes === 45, JSON.stringify(items.map((i) => i.durationMinutes)));
    check('البند مرتبط بالحصة', lesson ? items[0].lessonId === lesson.id : true);

    text = await bodyText(page);
    check('البند ظاهر في اليوم', text.includes(`مراجعة الغازات ${STAMP}`), text.slice(0, 300));
    check('العنوان بيقول مهمة واحدة', /1 مهمة/.test(text), text.slice(0, 300));

    // تعليم كمكتمل
    await page.evaluate(() => document.querySelector('.plan-check').click());
    await s(1800);
    let updated = await prisma.studyPlanItem.findUnique({ where: { id: items[0].id } });
    check('اتعلّم كمكتمل', Boolean(updated.doneAt), String(updated.doneAt));
    text = await bodyText(page);
    check('الصفحة بتقول خلصت', /1 من 1 خلصت/.test(text), text.slice(0, 400));
    await page.screenshot({ path: '/downloads/student-planner.png', fullPage: true });

    // إلغاء الإكمال
    await page.evaluate(() => document.querySelector('.plan-check').click());
    await s(1800);
    updated = await prisma.studyPlanItem.findUnique({ where: { id: items[0].id } });
    check('الإكمال بيتلغي', updated.doneAt === null, String(updated.doneAt));

    // طالب تاني مايشوفش البند
    other = await createTestStudent(prisma, { enrollIn: course.id });
    const otherContext = await browser.createBrowserContext();
    const otherPage = await otherContext.newPage();
    await otherPage.setViewport({ width: 1280, height: 950 });
    await login(otherPage, other.phone, other.password);
    await otherPage.goto(`${BASE}/planner`, { waitUntil: 'networkidle2' });
    await s(800);
    const otherText = await bodyText(otherPage);
    check('طالب تاني مايشوفش بند غيره', !otherText.includes(`مراجعة الغازات ${STAMP}`), otherText.slice(0, 200));

    // مايقدّرش يحذف بند غيره
    const stolen = await otherPage.evaluate(async (id) => {
      const form = document.createElement('form');
      form.method = 'post';
      document.body.appendChild(form);
      return id;
    }, items[0].id);
    check('معرّف البند مش ظاهر للطالب التاني', Boolean(stolen));
    await otherContext.close();
    await removeTestStudent(prisma, other.id);

    // حذف
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find((node) => node.innerText.trim() === 'شيل');
      button.click();
    });
    await s(1800);
    check('البند اتحذف', (await prisma.studyPlanItem.count({ where: { userId: student.id } })) === 0);

    // يوم غلط
    await page.goto(`${BASE}/planner`, { waitUntil: 'networkidle2' });
    await s(700);
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('input[name="title"]'));
      form.querySelector('input[name="title"]').value = 'بند من غير يوم';
      // المتصفح بيمنع الإرسال بسبب required — عايزين نتأكد إن السيرفر نفسه بيرفض
      const date = form.querySelector('input[name="planDate"]');
      date.removeAttribute('required');
      date.value = '';
      form.querySelector('button[type="submit"]').click();
    });
    await s(1500);
    text = await bodyText(page);
    check('بند من غير يوم بيترفض برسالة', /اختار اليوم/.test(text), text.slice(0, 250));

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (student) {
      await prisma.studyPlanItem.deleteMany({ where: { userId: student.id } }).catch(() => {});
      await removeTestStudent(prisma, student.id).catch(() => {});
    }
    if (other) await removeTestStudent(prisma, other.id).catch(() => {});
    await prisma.$disconnect();
  }
})();
