'use strict';

// لقطات التسليم: صفحات أساسية في الوضع الغامق + الرئيسية بالفاتح
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.E2E_BASE || `http://127.0.0.1:${process.env.PORT || 3000}`;
const OUT = process.env.SHOTS_DIR || '/downloads/handover';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const course = await prisma.course.findFirst({ where: { isPublished: true } });
  const lesson = await prisma.lesson.findFirst({ where: { courseId: course.id }, orderBy: { sortOrder: 'asc' } });
  const exam = await prisma.exam.findFirst({ where: { courseId: course.id } });

  const stamp = Date.now();
  const studentPhone = `010${String(stamp).slice(-8)}`;
  const parentPhone = `015${String(stamp).slice(-8)}`;
  const student = await prisma.user.create({
    data: {
      name: 'أحمد محمود',
      phone: studentPhone,
      guardianPhone: '01098765432',
      role: 'student',
      grade: '2',
      parentCode: 'DEMO' + String(stamp).slice(-4),
      emailVerified: true,
      phoneVerified: true,
      passwordHash: await bcrypt.hash('demo12345', 10),
    },
  });
  await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id, source: 'admin' } });
  await prisma.lessonProgress.create({ data: { userId: student.id, lessonId: lesson.id, courseId: course.id } });
  await prisma.walletEntry.create({ data: { userId: student.id, amount: 300, kind: 'topup', reason: 'شحن رصيد — 998211' } });
  await prisma.walletEntry.create({ data: { userId: student.id, amount: -100, kind: 'purchase', reason: 'شراء درس: مقدمة' } });

  const parent = await prisma.user.create({
    data: { name: 'محمود عبد الله', phone: parentPhone, role: 'parent', passwordHash: await bcrypt.hash('demo12345', 10) },
  });
  await prisma.parentLink.create({ data: { parentId: parent.id, studentId: student.id } });

  const topup = await prisma.topupRequest.create({
    data: { userId: student.id, amount: 200, reference: 'TF-77120453' },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1440, height: 980 },
  });

  async function session(phone, password, theme) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.evaluateOnNewDocument((value) => {
      try { localStorage.setItem('elshehab-theme', value); } catch {}
    }, theme);
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    await page.type('input[name="identifier"]', phone);
    await page.type('input[name="password"]', password);
    await Promise.all([
      page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 25000 }),
      page.click('.auth-card form button[type="submit"]'),
    ]);
    return { context, page };
  }

  async function shot(page, url, name) {
    await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2' });
    await page.screenshot({ path: path.join(OUT, name), fullPage: true });
    console.log('✔', name);
  }

  const anon = await browser.createBrowserContext();
  const anonPage = await anon.newPage();
  await anonPage.evaluateOnNewDocument(() => { try { localStorage.setItem('elshehab-theme', 'dark'); } catch {} });
  await shot(anonPage, '/', '01-home-dark.png');
  await shot(anonPage, '/courses', '02-courses-dark.png');

  const light = await browser.createBrowserContext();
  const lightPage = await light.newPage();
  await lightPage.evaluateOnNewDocument(() => { try { localStorage.setItem('elshehab-theme', 'light'); } catch {} });
  await shot(lightPage, '/', '07-home-light.png');

  const studentSession = await session(studentPhone, 'demo12345', 'dark');
  await shot(studentSession.page, `/courses/${course.id}/lessons/${lesson.id}`, '03-lesson-dark.png');
  await shot(studentSession.page, '/wallet', '04-wallet-dark.png');

  const adminSession = await session(process.env.E2E_ADMIN_PHONE || process.env.ADMIN_PHONE, process.env.E2E_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD, 'dark');
  await shot(adminSession.page, '/admin/wallet', '05-admin-wallet-dark.png');

  const parentSession = await session(parentPhone, 'demo12345', 'dark');
  await shot(parentSession.page, '/parent', '06-parent-dark.png');

  await browser.close();

  await prisma.parentLink.deleteMany({ where: { parentId: parent.id } });
  await prisma.topupRequest.deleteMany({ where: { userId: student.id } });
  await prisma.walletEntry.deleteMany({ where: { userId: student.id } });
  await prisma.lessonProgress.deleteMany({ where: { userId: student.id } });
  await prisma.enrollment.deleteMany({ where: { userId: student.id } });
  await prisma.user.deleteMany({ where: { id: { in: [student.id, parent.id] } } });
  await prisma.$disconnect();
  console.log('DONE', OUT);
}

main().catch((error) => { console.error(error); process.exit(1); });
