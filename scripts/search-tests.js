'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/** اختبار البحث الشامل: كورسات وحصص وامتحانات وواجبات ومعمل وصفحات الطالب. */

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

async function search(page, query) {
  await page.goto(`${BASE}/search?q=${encodeURIComponent(query)}`, { waitUntil: 'networkidle2' });
  await s(700);
  return page.evaluate(() => document.body.innerText);
}

(async () => {
  const ids = { exam: null, assignment: null, course: null };
  let browser = null;
  try {
    const course = await prisma.course.findFirst({ where: { isPublished: true }, select: { id: true, title: true } });
    if (!course) throw new Error('مفيش كورس منشور في قاعدة الاختبار');
    ids.course = course.id;

    const exam = await prisma.exam.create({
      data: { courseId: course.id, title: `امتحان بحث ${STAMP}`, isPublished: true, description: 'عن الغازات' },
    });
    ids.exam = exam.id;
    const assignment = await prisma.assignment.create({
      data: { courseId: course.id, title: `واجب بحث ${STAMP}`, description: 'حل مسائل المول', isPublished: true },
    });
    ids.assignment = assignment.id;

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    let text = await search(page, `امتحان بحث ${STAMP}`);
    check('الامتحان ظاهر في البحث', text.includes(`امتحان بحث ${STAMP}`), text.slice(0, 300));

    text = await search(page, `واجب بحث ${STAMP}`);
    check('الواجب ظاهر في البحث', text.includes(`واجب بحث ${STAMP}`), text.slice(0, 300));
    check('الواجب تحت قسم الواجبات', /الواجبات/.test(text), text.slice(0, 400));

    text = await search(page, 'رصيد');
    check('كلمة «رصيد» بتوصل لصفحة المحفظة', /محفظتي ورصيدي/.test(text), text.slice(0, 300));

    text = await search(page, 'مخطط');
    check('كلمة «مخطط» بتوصل لمخطط المذاكرة', /مخطط المذاكرة/.test(text), text.slice(0, 300));

    text = await search(page, 'مفضلة');
    check('كلمة «مفضلة» بتوصل للمفضلة', /المفضلة وملاحظاتي/.test(text), text.slice(0, 300));

    text = await search(page, 'هيدروجين');
    check('البحث في المعمل لسه شغال', /هيدروجين/.test(text), text.slice(0, 300));

    text = await search(page, `zzz-${STAMP}-none`);
    check('بحث مش موجود بيقول مفيش نتايج', /مفيش|مفيش نتايج/.test(text), text.slice(0, 300));

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (ids.exam) await prisma.exam.deleteMany({ where: { id: ids.exam } }).catch(() => {});
    if (ids.assignment) await prisma.assignment.deleteMany({ where: { id: ids.assignment } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
