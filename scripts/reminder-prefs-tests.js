'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار التفضيلات المتقدمة والتذكيرات:
 * تذكير الواجب اللي وقته قرب، من غير تكرار، ومش بيوصل لو الطالب كاتم النوع
 * أو موقف الإشعارات مؤقتًا — والإيقاف بيتحفظ من الصفحة.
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

const dueSoon = () => new Date(Date.now() + 30 * 60 * 60 * 1000);
const notificationsFor = (userId) => prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });

(async () => {
  const course = await prisma.course.findFirst({ select: { id: true, title: true } });
  let student = null;
  let browser = null;
  const assignmentIds = [];

  try {
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');
    student = await createTestStudent(prisma, { enrollIn: course.id });

    const makeAssignment = async (title, { submitted = false } = {}) => {
      const row = await prisma.assignment.create({
        data: { courseId: course.id, title, dueAt: dueSoon(), isPublished: true, maxScore: 10 },
      });
      assignmentIds.push(row.id);
      if (submitted) {
        await prisma.submission.create({ data: { assignmentId: row.id, userId: student.id, text: 'حل' } });
      }
      return row;
    };

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    const url = await login(page, student.phone, student.password);
    check('الطالب دخل', !/\/login/.test(url), url);

    // ١) واجب قرب وقته وماتسلّمتش → تذكير واحد
    const first = await makeAssignment(`واجب قريب ${STAMP}`);
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(900);
    let rows = await notificationsFor(student.id);
    const firstNote = rows.filter((row) => row.dedupeKey === `hw-due:${first.id}`);
    check('تذكير الواجب اتعمل', firstNote.length === 1, `count=${firstNote.length}`);
    check('نوع الإشعار واجب', firstNote[0] && firstNote[0].type === 'homework', firstNote[0] && firstNote[0].type);
    check('عنوان الإشعار فيه اسم الواجب', Boolean(firstNote[0] && firstNote[0].title.includes(first.title)), firstNote[0] && firstNote[0].title);
    check('الرابط بيروح لصفحة الواجبات', firstNote[0] && firstNote[0].href === '/homework', firstNote[0] && firstNote[0].href);

    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(700);
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(700);
    rows = await notificationsFor(student.id);
    check('مابيتكررش مع كل فتحة للوحة', rows.filter((row) => row.dedupeKey === `hw-due:${first.id}`).length === 1);

    // ٢) واجب متسلّم → مفيش تذكير
    const submitted = await makeAssignment(`واجب متسلّم ${STAMP}`, { submitted: true });
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(900);
    rows = await notificationsFor(student.id);
    check('الواجب المتسلّم مابيعملش تذكير', rows.filter((row) => row.dedupeKey === `hw-due:${submitted.id}`).length === 0);

    // ٣) واجب وقته بعيد (5 أيام) → مفيش تذكير
    const far = await prisma.assignment.create({
      data: { courseId: course.id, title: `واجب بعيد ${STAMP}`, dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), isPublished: true },
    });
    assignmentIds.push(far.id);
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(900);
    rows = await notificationsFor(student.id);
    check('الواجب البعيد مابيعملش تذكير', rows.filter((row) => row.dedupeKey === `hw-due:${far.id}`).length === 0);

    // ٤) كتم نوع الواجبات من الصفحة
    await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle2' });
    await s(700);
    // التفضيلات جوه <details> مقفول، فلازم نفتحه قبل ما نقرا النص
    await page.evaluate(() => { document.querySelector('details.notif-prefs').open = true; });
    await s(300);
    const prefsText = await bodyText(page);
    check('قسم التفضيلات فيه إيقاف مؤقت', /إيقاف كل الإشعارات مؤقتًا/.test(prefsText), prefsText.slice(0, 200));
    await page.evaluate(() => {
      const box = document.querySelector('input[name="muted"][value="homework"]');
      box.checked = true;
      box.closest('form').querySelector('button[type="submit"]').click();
    });
    await s(1500);
    const mutedPref = await prisma.notificationPref.findUnique({ where: { userId: student.id } });
    check('كتم الواجبات اتحفظ', String(mutedPref.muted || '').split(',').includes('homework'), String(mutedPref.muted));

    const mutedOne = await makeAssignment(`واجب مكتوم ${STAMP}`);
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(900);
    rows = await notificationsFor(student.id);
    check('الواجب المكتوم مابيبعتش تذكير', rows.filter((row) => row.dedupeKey === `hw-due:${mutedOne.id}`).length === 0);

    // ٥) فك الكتم + إيقاف كل الإشعارات 3 أيام
    await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle2' });
    await s(700);
    await page.evaluate(() => {
      document.querySelector('input[name="muted"][value="homework"]').checked = false;
      document.querySelector('select[name="pauseDays"]').value = '3';
      document.querySelector('form.notif-prefs-body button[type="submit"]').click();
    });
    await s(1600);
    const paused = await prisma.notificationPref.findUnique({ where: { userId: student.id } });
    check('الإيقاف المؤقت اتحفظ', Boolean(paused.pausedUntil) && paused.pausedUntil.getTime() > Date.now(), String(paused.pausedUntil));
    const pausedText = await bodyText(page);
    await page.evaluate(() => { document.querySelector('details.notif-prefs').open = true; });
    await s(300);
    const pausedOpenText = await bodyText(page);
    check('الصفحة بتقول إن الإشعارات موقوفة', /موقوفة دلوقتي لحد/.test(pausedOpenText), pausedOpenText.slice(0, 300));
    check('الملخص بيبيّن الإيقاف من غير ما تفتح', /موقوف لحد/.test(pausedText), pausedText.slice(0, 300));

    const pausedOne = await makeAssignment(`واجب وقت الإيقاف ${STAMP}`);
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(900);
    rows = await notificationsFor(student.id);
    check('وقت الإيقاف مفيش أي تذكير', rows.filter((row) => row.dedupeKey === `hw-due:${pausedOne.id}`).length === 0);

    // ٦) إلغاء الإيقاف → التذكير يرجع
    await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle2' });
    await s(700);
    await page.evaluate(() => {
      document.querySelector('select[name="pauseDays"]').value = '0';
      document.querySelector('form.notif-prefs-body button[type="submit"]').click();
    });
    await s(1600);
    const resumed = await prisma.notificationPref.findUnique({ where: { userId: student.id } });
    check('إلغاء الإيقاف اتحفظ', resumed.pausedUntil === null, String(resumed.pausedUntil));

    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(900);
    rows = await notificationsFor(student.id);
    check('بعد إلغاء الإيقاف التذكير رجع', rows.filter((row) => row.dedupeKey === `hw-due:${pausedOne.id}`).length === 1);

    // ٧) الإشعارات ظاهرة في صفحة الإشعارات
    await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle2' });
    await s(700);
    const listText = await bodyText(page);
    check('التذكير ظاهر في قائمة الإشعارات', listText.includes(pausedOne.title), listText.slice(0, 200));
    await page.screenshot({ path: '/downloads/notif-prefs-pause.png', fullPage: true });

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (assignmentIds.length) {
      await prisma.assignment.deleteMany({ where: { id: { in: assignmentIds } } }).catch(() => {});
    }
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    await prisma.$disconnect();
  }
})();
