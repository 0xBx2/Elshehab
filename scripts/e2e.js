'use strict';

/**
 * اختبار شامل بيشتغل على المتصفح الحقيقي (Chrome headless):
 * تسجيل حساب → تفعيل كود → فتح درس → حل امتحان → نتيجة → لوحة التحكم.
 *
 * التشغيل:
 *   node scripts/e2e.js
 * لازم السيرفر يبقى شغال على BASE_URL (افتراضي http://127.0.0.1:3000).
 */

const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.E2E_BASE || `http://127.0.0.1:${process.env.PORT || 3000}`;
const SHOTS = process.env.E2E_SHOTS || path.join(process.cwd(), 'shots');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  console.log(`${ok ? '✔' : '✘'} ${name}${extra ? ` — ${extra}` : ''}`);
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });

  const course = await prisma.course.findFirst({ where: { isPublished: true }, orderBy: { createdAt: 'asc' } });
  if (!course) throw new Error('مفيش كورس منشور — شغّل npm run seed -- --demo الأول');

  const exam = await prisma.exam.findFirst({ where: { courseId: course.id, isPublished: true }, include: { questions: true } });
  if (!exam) throw new Error('مفيش امتحان على الكورس');

  const phone = `010${Math.floor(10000000 + Math.random() * 89999999)}`;
  const code = `E2E-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  await prisma.code.create({ data: { code, courseId: course.id, maxUses: 1 } });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    defaultViewport: { width: 1440, height: 1000 },
  });

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  try {
    // 1) الصفحة الرئيسية
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
    const heroText = await page.$eval('h1', (el) => el.textContent.trim());
    check('الصفحة الرئيسية بتفتح', heroText.length > 0, heroText.slice(0, 40));
    await page.screenshot({ path: path.join(SHOTS, '01-home.png'), fullPage: true });

    // 2) الكورسات
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const cards = await page.$$('.course-card');
    check('صفحة الكورسات فيها كروت', cards.length > 0, `${cards.length} كورس`);
    await page.screenshot({ path: path.join(SHOTS, '02-courses.png'), fullPage: true });

    // 3) تسجيل حساب جديد
    await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle2' });
    await page.type('input[name="name"]', 'طالب تجريبي');
    await page.type('input[name="phone"]', phone);
    await page.type('input[name="password"]', 'student12345');
    await Promise.all([
      page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }),
      page.click('form button[type="submit"]'),
    ]);
    check('تسجيل حساب جديد ودخول', page.url().endsWith('/dashboard'));

    // 4) تفعيل الكود
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', code);
    await Promise.all([
      page.waitForFunction((id) => location.pathname.includes(id), { timeout: 20000 }, `/courses/${course.id}`),
      page.click('.panel-body form button[type="submit"]'),
    ]);
    check('تفعيل كود الاشتراك', page.url().includes(`/courses/${course.id}`), page.url());
    await page.screenshot({ path: path.join(SHOTS, '03-course-unlocked.png'), fullPage: true });

    // 5) لوحة الطالب
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    const body = await page.$eval('body', (el) => el.textContent);
    check('لوحة الطالب بتوري الكورس', body.includes(course.title));
    await page.screenshot({ path: path.join(SHOTS, '04-dashboard.png'), fullPage: true });

    // 6) صفحة الدرس
    const lesson = await prisma.lesson.findFirst({ where: { courseId: course.id }, orderBy: { sortOrder: 'asc' } });
    await page.goto(`${BASE}/courses/${course.id}/lessons/${lesson.id}`, { waitUntil: 'networkidle2' });
    const hasPlayer = await page.$('.player');
    check('صفحة الدرس بتفتح والفيديو موجود', Boolean(hasPlayer));
    await page.screenshot({ path: path.join(SHOTS, '05-lesson.png'), fullPage: true });

    // 7) حل الامتحان
    await page.goto(`${BASE}/exams/${exam.id}`, { waitUntil: 'networkidle2' });
    await Promise.all([
      page.waitForFunction(() => location.pathname.endsWith('/take'), { timeout: 20000 }),
      page.click('.card form button[type="submit"]'),
    ]);
    check('بدء الامتحان', new URL(page.url()).pathname.endsWith('/take'));

    const radios = await page.$$('.q-block');
    for (const block of radios) {
      const first = await block.$('input[type="radio"]');
      if (first) await first.click();
    }

    await Promise.all([
      page.waitForFunction(() => location.pathname.includes('/result/'), { timeout: 20000 }),
      page.click('.exam-submit button[type="submit"]'),
    ]);
    const scoreText = await page.$eval('.score-ring-inner b', (el) => el.textContent.trim());
    const student = await prisma.user.findFirst({ where: { phone } });
    const attempt = await prisma.attempt.findFirst({
      where: { userId: student.id, examId: exam.id },
      orderBy: { startedAt: 'desc' },
    });
    const answerCount = Object.keys(JSON.parse(attempt.answers || '{}')).length;
    check(
      'تسليم الامتحان وحساب الدرجة',
      page.url().includes('/result/') && attempt.status === 'submitted' && answerCount === exam.questions.length,
      `الدرجة ${scoreText} · ${answerCount} إجابة محفوظة`
    );
    await page.screenshot({ path: path.join(SHOTS, '06-result.png'), fullPage: true });

    // 8) لوحة التحكم: أدمن (في جلسة منفصلة عشان الطالب لسه داخل)
    const adminContext = await browser.createBrowserContext();
    const adminPage = await adminContext.newPage();
    await adminPage.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    await adminPage.type('input[name="identifier"]', process.env.E2E_ADMIN_PHONE || process.env.ADMIN_PHONE || '');
    await adminPage.type('input[name="password"]', process.env.E2E_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '');
    await Promise.all([
      adminPage.waitForFunction(() => location.pathname === '/admin', { timeout: 20000 }),
      adminPage.click('.auth-card form button[type="submit"]'),
    ]);
    check('دخول لوحة التحكم', adminPage.url().endsWith('/admin'));
    await adminPage.screenshot({ path: path.join(SHOTS, '07-admin.png'), fullPage: true });

    await adminPage.goto(`${BASE}/admin/courses`, { waitUntil: 'networkidle2' });
    await adminPage.screenshot({ path: path.join(SHOTS, '08-admin-courses.png'), fullPage: true });
    await adminPage.goto(`${BASE}/admin/codes`, { waitUntil: 'networkidle2' });
    await adminPage.screenshot({ path: path.join(SHOTS, '09-admin-codes.png'), fullPage: true });
    await adminPage.goto(`${BASE}/admin/settings`, { waitUntil: 'networkidle2' });
    await adminPage.screenshot({ path: path.join(SHOTS, '10-admin-settings.png'), fullPage: true });

    check('مفيش أخطاء جافاسكريبت في المتصفح', errors.length === 0, errors.slice(0, 2).join(' | '));
  } finally {
    await browser.close();
    await prisma.code.deleteMany({ where: { code } });
    await prisma.$disconnect();
  }

  const failed = results.filter((row) => !row.ok);
  console.log(`\n${results.length - failed.length}/${results.length} نجحوا`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error('فشل الاختبار:', error.message);
  process.exit(1);
});
