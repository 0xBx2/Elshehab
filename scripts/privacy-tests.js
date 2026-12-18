'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات: الزائر ميشوفش أعداد + الطالب القديم من غير صف بيتوقف على خطوة اختيار الصف
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); } };

// أعداد بتخص الأستاذ: رقم متبوع بكلمة حصة/امتحان/طالب/درس
const COUNT_RE = /\d+\s*(حصة|حصص|امتحان|امتحانات|طالب|طلاب|درس|دروس)/;

async function text(page, url) {
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2' });
  return page.evaluate(() => document.body.innerText);
}

(async () => {
  const stamp = String(Date.now()).slice(-7);
  const phone = `0129${stamp}`;
  const student = await prisma.user.create({
    data: {
      name: 'طالب قديم بدون صف',
      phone,
      passwordHash: await bcrypt.hash('student12345', 10),
      role: 'student',
      grade: null,
      parentCode: `LG${phone.slice(-6)}`,
    },
  });

  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    // 1) الزائر
    const home = await text(page, '/');
    check('الرئيسية: مفيش شريط أعداد', !/طالب مسجل|كورس منشور|امتحان جاهز/.test(home));
    check('الرئيسية: مفيش «عدد حصص» للزائر', !COUNT_RE.test(home), (home.match(COUNT_RE) || [])[0] || '');

    const courses = await text(page, '/courses');
    check('صفحة الدروس: مفيش «X درس · Y حصة»', !COUNT_RE.test(courses), (courses.match(COUNT_RE) || [])[0] || '');

    // كارت درس للزائر من غير أعداد
    const cardMeta = await page.evaluate(() => document.querySelector('.course-meta') !== null);
    check('كارت الدرس للزائر من غير أعداد', cardMeta === false);

    // 2) طالب قديم من غير صف
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    await page.type('input[name="identifier"]', phone);
    await page.type('input[name="password"]', 'student12345');
    await Promise.all([
      page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20000 }),
      page.click('.auth-card form button[type="submit"]'),
    ]);
    await page.waitForFunction(() => location.pathname === '/choose-year', { timeout: 20000 }).catch(() => {});
    check('الطالب القديم بيتوقف على اختيار الصف', new URL(page.url()).pathname === '/choose-year', page.url());

    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    check('مش هيقدر يعدي الخطوة للوحة', new URL(page.url()).pathname === '/choose-year', page.url());

    await new Promise((r) => setTimeout(r, 1200)); // نستنى الهايدريشن
    await page.evaluate(() => {
      const radio = document.querySelector('input[name="grade"][value="2"]');
      if (radio) radio.click();
    });
    await new Promise((r) => setTimeout(r, 200));
    const submitState = await page.evaluate(() => {
      const radio = document.querySelector('input[name="grade"][value="2"]');
      const form = radio?.closest('form');
      if (!form) return 'no-form';
      form.requestSubmit();
      return `checked=${radio.checked}`;
    });
    console.log('submit:', submitState);
    await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }).catch(() => {});
    check('بعد اختيار الصف بيدخل لوحته', new URL(page.url()).pathname === '/dashboard', page.url());

    const saved = await prisma.user.findUnique({ where: { id: student.id }, select: { grade: true } });
    check('الصف اتسجل', saved.grade === '2', saved.grade || 'فاضي');

    const log = await prisma.auditLog.findFirst({
      where: { action: 'student.grade_set', targetId: student.id },
      orderBy: { createdAt: 'desc' },
    });
    check('الاختيار متسجل في سجل التغييرات', Boolean(log) && log.actorId === student.id, JSON.stringify(log?.meta || {}));
  } finally {
    await browser.close();
    await prisma.auditLog.deleteMany({ where: { targetId: student.id } });
    await prisma.user.deleteMany({ where: { id: student.id } });
    await prisma.$disconnect();
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
