'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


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
const bcrypt = require('bcryptjs');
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
  let otherPhone = '';
  let parentPhone = '';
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
    await page.type('input[name="guardianPhone"]', '01098765432');
    await page.type('input[name="password"]', 'student12345');
    await page.select('select[name="grade"]', String(course.grade || '2'));
    await Promise.all([
      page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }),
      page.click('form button[type="submit"]'),
    ]);
    check('تسجيل حساب جديد ودخول', page.url().endsWith('/dashboard'));

    const createdStudent = await prisma.user.findUnique({ where: { phone } });
    check('رقم ولي الأمر محفوظ', createdStudent?.guardianPhone === '01098765432', createdStudent?.guardianPhone || 'فاضي');

    check('الصف الدراسي اتسجل من التسجيل', createdStudent?.grade === String(course.grade || '2'), createdStudent?.grade || 'فاضي');

    // الطالب بيشوف دروس صفه بس
    const otherGrade = String(course.grade) === '1' ? '3' : '1';
    await page.goto(`${BASE}/courses`, { waitUntil: 'networkidle2' });
    const listingBody = await page.evaluate(() => document.body.innerText);
    check('صفحة الدروس فيها درس صفه', listingBody.includes(course.title));
    await page.goto(`${BASE}/courses/${course.id}`, { waitUntil: 'networkidle2' });
    check('الطالب بيفتح درس صفه', page.url().includes(`/courses/${course.id}`), page.url());

    // الطالب مش مسموح له يدخل لوحة التحكم
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    check('الطالب ممنوع من لوحة التحكم', new URL(page.url()).pathname === '/dashboard', page.url());

    // 4) البوابة: حساب جديد لسه ما أكّدش بريده مابيفعّلش كود
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', code);
    await new Promise((resolve) => setTimeout(resolve, 800));
    await page.evaluate(() => document.querySelector('input[name="code"]')?.closest('form')?.requestSubmit());
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const gateText = await page.evaluate(() => document.body.innerText);
    check('حساب مش متأكد مابيفعّلش كود', gateText.includes('لازم تأكد بريدك'), gateText.slice(0, 160));

    // بنأكد البريد زي ما الطالب بيعمل من اللينك، وبعدها التفعيل المفروض يشتغل
    await prisma.user.updateMany({ where: { phone }, data: { emailVerified: true, verifyMethod: 'email', verifiedAt: new Date() } });

    // 4ب) تفعيل الكود
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', code);
    // بنساب الصفحة تخلص هايدريشن، وبعدها نرسل الفورم (الضغط قبل الهايدريشن مش موثوق في الاختبار)
    await new Promise((resolve) => setTimeout(resolve, 800));
    await page.evaluate(() => document.querySelector('input[name="code"]')?.closest('form')?.requestSubmit());
    await page
      .waitForFunction((id) => location.pathname.includes(id), { timeout: 20000 }, `/courses/${course.id}`)
      .catch(async (error) => {
        const body = await page.evaluate(() => document.body.innerText.slice(0, 300));
        throw new Error(`${error.message} | url=${page.url()} | ${body.replace(/\n+/g, ' | ')}`);
      });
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
    const chipCount = await page.$$eval('.exam-nav-chip', (els) => els.length);
    check('شريط التنقل بين الأسئلة ظاهر', chipCount === exam.questions.length, `${chipCount} زرار`);

    const radios = await page.$$('.q-block');
    for (const block of radios) {
      const first = await block.$('input[type="radio"]');
      if (first) await first.click();
    }

    // التسليم بقى بديالوج تأكيد مش confirm() بتاع المتصفح
    await page.click('.exam-submit button[type="submit"]');
    await page.waitForSelector('.confirm-card', { timeout: 10000 });
    const confirmText = await page.$eval('.confirm-card', (el) => el.innerText);
    check('دايلوج تأكيد التسليم بيظهر', /سلّم الامتحان/.test(confirmText), confirmText.split('\n')[0]);
    await Promise.all([
      page.waitForFunction(() => location.pathname.includes('/result/'), { timeout: 20000 }),
      page.evaluate(() => {
        const button = [...document.querySelectorAll('.confirm-card button')].find((el) => /سلّم الامتحان/.test(el.textContent));
        if (button) button.click();
      }),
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

    // ===== سيناريوهات أمان =====
    otherPhone = `012${Math.floor(10000000 + Math.random() * 89999999)}`;
    const otherStudent = await prisma.user.create({
      data: {
        name: 'طالب تاني',
        phone: otherPhone,
        role: 'student',
        grade: String(course.grade || '2'),
        passwordHash: await bcrypt.hash('other12345', 10),
        emailVerified: true, // بوابة البريد: الحساب ده بيتختبر على إعادة استخدام الكود مش على البوابة
        parentCode: 'E2E' + Math.floor(1000 + Math.random() * 8999),
      },
    });
    const otherAttempt = await prisma.attempt.create({
      data: {
        examId: exam.id,
        userId: otherStudent.id,
        status: 'submitted',
        score: 50,
        total: 3,
        answers: '{}',
        submittedAt: new Date(),
      },
    });

    // طالب مش بيشوف نتيجة طالب تاني
    const foreign = await page.goto(`${BASE}/exams/${exam.id}/result/${otherAttempt.id}`, { waitUntil: 'networkidle2' });
    check('طالب مش بيشوف نتيجة طالب تاني', foreign.status() === 404, `HTTP ${foreign.status()}`);

    // ملف مدفوع من غير جلسة
    const paidLesson = await prisma.lesson.create({
      data: { courseId: course.id, title: 'درس مدفوع للاختبار', videoFile: 'not-real.mp4', isFree: false, sortOrder: 99 },
    });
    const anonContext = await browser.createBrowserContext();
    const anonPage = await anonContext.newPage();
    const mediaResponse = await anonPage.goto(`${BASE}/api/media/video/${paidLesson.id}`, { waitUntil: 'domcontentloaded' });
    check('ملف مدفوع مرفوض من غير اشتراك', mediaResponse.status() === 403, `HTTP ${mediaResponse.status()}`);
    await anonContext.close();
    await prisma.lesson.delete({ where: { id: paidLesson.id } });

    // كود مستخدم ميتفعّلش تاني
    const reuseContext = await browser.createBrowserContext();
    const reusePage = await reuseContext.newPage();
    await reusePage.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    await reusePage.type('input[name="identifier"]', otherPhone);
    await reusePage.type('input[name="password"]', 'other12345');
    await Promise.all([
      reusePage.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }),
      reusePage.click('.auth-card form button[type="submit"]'),
    ]);
    await reusePage.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await reusePage.type('input[name="code"]', code);
    await reusePage.click('.panel-body form button[type="submit"]');
    await reusePage.waitForFunction(() => document.body.innerText.includes('اتستخدم'), { timeout: 15000 });
    const reuseText = await reusePage.$eval('body', (el) => el.innerText);
    check('الكود مايتفعّلش مرتين', reuseText.includes('اتستخدم'));
    await reuseContext.close();

    // ولي أمر: كود غلط ميربطش، وكود صح بيربط ويشوف ابنه بس
    const parentContext = await browser.createBrowserContext();
    const parentPage = await parentContext.newPage();
    parentPage.on('response', async (response) => {
      if (response.request().method() !== 'POST') return;
      let body = '';
      try { body = (await response.text()).slice(0, 400); } catch {}
      if (body.includes('error') || response.status() >= 400) {
        console.log('   [parent POST]', response.status(), decodeURIComponent(body).replace(/\s+/g, ' ').slice(0, 300));
      }
    });
    parentPhone = `015${Math.floor(10000000 + Math.random() * 89999999)}`;
    await parentPage.goto(`${BASE}/signup/parent`, { waitUntil: 'networkidle2' });
    await parentPage.type('input[name="name"]', 'ولي أمر تجريبي');
    await parentPage.type('input[name="phone"]', parentPhone);
    await parentPage.type('input[name="password"]', 'parent12345');
    await parentPage.type('input[name="studentPhone"]', phone);
    await parentPage.type('input[name="parentCode"]', 'WRONGCODE');
    await parentPage.$eval('form button[type="submit"]', (el) => el.scrollIntoView({ block: 'center' }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    await parentPage.click('form button[type="submit"]');
    await parentPage.waitForFunction(() => document.body.innerText.includes('الكود مش مطابق'), { timeout: 15000 });
    check('كود ولي أمر غلط ميربطش', new URL(parentPage.url()).pathname === '/signup/parent');

    await parentPage.$eval('input[name="parentCode"]', (el) => { el.value = ''; });
    // نكتب الكود الصح بطريقة React بيشوفها (setter الأصلي + حدث input)
    await parentPage.$eval(
      'input[name="parentCode"]',
      (el, value) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      },
      createdStudent.parentCode
    );
    // كلمة السر مش بترجع في الفورم (صح) — بنكتبها تاني زي أي مستخدم حقيقي
    await parentPage.type('input[name="password"]', 'parent12345');

    const codeValue = await parentPage.$eval('input[name="parentCode"]', (el) => el.value);
    check('كود ولي الأمر اتكتب صح في الفورم', codeValue === createdStudent.parentCode, codeValue);
    await parentPage.$eval('form button[type="submit"]', (el) => el.scrollIntoView({ block: 'center' }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    await Promise.all([
      parentPage.waitForFunction(() => location.pathname === '/parent', { timeout: 20000 }),
      parentPage.click('form button[type="submit"]'),
    ]);
    const parentText = await parentPage.$eval('body', (el) => el.innerText);
    check('ولي الأمر اتاربط وشاف ابنه', parentText.includes('طالب تجريبي'));
    check('ولي الأمر مش شايف طالب تاني', !parentText.includes(otherPhone) && !parentText.includes('ZZZZ'));

    const parentAdmin = await parentPage.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    check('ولي الأمر ممنوع من لوحة التحكم', new URL(parentPage.url()).pathname === '/dashboard', parentPage.url());
    await parentPage.screenshot({ path: path.join(SHOTS, '13-parent.png'), fullPage: true });
    await parentContext.close();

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

    // الأدمن بيشوف بيانات الطالب (منها رقم ولي الأمر)
    await adminPage.goto(`${BASE}/admin/students?q=${phone}`, { waitUntil: 'networkidle2' });
    const studentsHtml = await adminPage.$eval('body', (el) => el.textContent);
    check('الأدمن بيشوف رقم ولي الأمر', studentsHtml.includes('01098765432'));

    // إنشاء حساب إداري تاني
    const adminPhone = `011${Math.floor(10000000 + Math.random() * 89999999)}`;
    await adminPage.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle2' });
    await adminPage.type('input[name="name"]', 'مشرف تجريبي');
    await adminPage.type('input[name="phone"]', adminPhone);
    await adminPage.type('input[name="password"]', 'admin12345');
    await Promise.all([
      adminPage.waitForFunction(() => document.body.innerText.includes('تم إنشاء حساب'), { timeout: 20000 }),
      adminPage.click('.form-card form button[type="submit"]'),
    ]);
    const secondAdmin = await prisma.user.findUnique({ where: { phone: adminPhone } });
    check('إنشاء حساب إداري جديد', secondAdmin?.role === 'admin', secondAdmin?.role || 'مش موجود');
    await adminPage.screenshot({ path: path.join(SHOTS, '11-admin-admins.png'), fullPage: true });

    // حصة فيها امتحان: بنشوف لوحة امتحان الحصة في محرر الحصة
    await adminPage.goto(`${BASE}/admin/courses/${course.id}/lessons/${lesson.id}`, { waitUntil: 'networkidle2' });
    const lessonHtml = await adminPage.$eval('body', (el) => el.textContent);
    check('محرر الحصة فيه امتحان الحصة', lessonHtml.includes('امتحان الحصة'));
    await adminPage.screenshot({ path: path.join(SHOTS, '12-admin-lesson.png'), fullPage: true });
    await prisma.user.deleteMany({ where: { phone: adminPhone } });

    check('مفيش أخطاء جافاسكريبت في المتصفح', errors.length === 0, errors.slice(0, 2).join(' | '));
  } finally {
    await browser.close();
    await prisma.code.deleteMany({ where: { code } });
    if (otherPhone) await prisma.user.deleteMany({ where: { phone: otherPhone } });
    if (parentPhone) await prisma.user.deleteMany({ where: { phone: parentPhone } });
    await prisma.user.deleteMany({ where: { name: 'ولي أمر تجريبي' } });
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
