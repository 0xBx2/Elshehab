'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات الصف الدراسي: الصف مطلوب في التسجيل، والطالب بيشوف دروس صفه بس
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

async function login(page, phone, password) {
  // جلسة جديدة: بنمسح الكوكيز الأول عشان الدخول بحساب تاني
  const client = await page.createCDPSession();
  await client.send('Network.clearBrowserCookies');
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await page.type('input[name="identifier"]', phone);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20000 }),
    page.click('.auth-card form button[type="submit"]'),
  ]);
}

(async () => {
  const course = await prisma.course.findFirst({ where: { isPublished: true, grade: { not: null } }, select: { id: true, title: true, grade: true } });
  if (!course) throw new Error('مفيش درس منشور بصف — شغّل seed --demo');

  const otherGrade = course.grade === '1' ? '3' : '1';
  const stamp = String(Date.now()).slice(-7);
  const phoneSame = `0109${stamp}`;
  const phoneOther = `0119${stamp}`;
  const hash = await bcrypt.hash('student12345', 10);
  const mk = (phone, grade) =>
    prisma.user.create({
      data: { name: `طالب صف ${grade}`, phone, passwordHash: hash, role: 'student', grade, parentCode: `PG${phone.slice(-6)}${grade}` },
    });

  const same = await mk(phoneSame, course.grade);
  const other = await mk(phoneOther, otherGrade);

  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await login(page, phoneSame, 'student12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const sameBody = await page.evaluate(() => document.body.innerText);
    check('طالب الصف بيلاقي دروس صفه', sameBody.includes(course.title));
    const sameChips = await page.evaluate(() => document.body.innerText.includes('كل الدروس'));
    check('طالب الصف مش عنده اختيار «كل الدروس»', !sameChips);
    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    check('طالب الصف بيفتح صفحة الدرس', page.url().includes(`/courses/${course.id}`), page.url());

    await login(page, phoneOther, 'student12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const otherBody = await page.evaluate(() => document.body.innerText);
    check('طالب صف تاني ميشوفش الدرس في القايمة', !otherBody.includes(course.title));
    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    const blockedBody = await page.evaluate(() => document.body.innerText);
    const blocked = /404|مش موجود|مش لاقي/.test(blockedBody) || !blockedBody.includes(course.title);
    check('طالب صف تاني ميقدرش يفتح الدرس', blocked, page.url());

    // الأدمن بيشوف كل الصفوف
    await login(page, process.env.E2E_ADMIN_PHONE || '01000000001', process.env.E2E_ADMIN_PASSWORD || 'admin12345');
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const adminBody = await page.evaluate(() => document.body.innerText);
    check(
      'الأستاذ بيشوف كل الدروس',
      adminBody.includes(course.title) && adminBody.includes('كل الدروس'),
      `url=${page.url()} | ${adminBody.slice(0, 80).replace(/\n/g, ' ')}`
    );
  } finally {
    await browser.close();
    await prisma.user.deleteMany({ where: { id: { in: [same.id, other.id] } } });
    await prisma.$disconnect();
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
