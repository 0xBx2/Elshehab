'use strict';

// لقطات للثيمين (غامق/فاتح) للصفحات الأساسية — للتأكد من التباين
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.E2E_BASE || `http://127.0.0.1:${process.env.PORT || 3000}`;
const OUT = path.join(process.cwd(), 'shots');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const course = await prisma.course.findFirst({ where: { isPublished: true } });
  const exam = await prisma.exam.findFirst({ where: { courseId: course.id, isPublished: true }, include: { questions: true } });

  const phone = `013${Math.floor(10000000 + Math.random() * 89999999)}`;
  const user = await prisma.user.create({
    data: {
      name: 'طالب لقطات',
      phone,
      role: 'student',
      passwordHash: await bcrypt.hash('shots12345', 10),
      parentCode: 'SHOT' + Math.floor(1000 + Math.random() * 8999),
    },
  });
  await prisma.enrollment.create({ data: { userId: user.id, courseId: course.id, source: 'admin' } });
  const answers = {};
  exam.questions.forEach((q, i) => { answers[q.id] = i === 0 ? q.correctIndex : (q.correctIndex + 1) % 4; });
  const attempt = await prisma.attempt.create({
    data: {
      examId: exam.id,
      userId: user.id,
      status: 'submitted',
      score: 67,
      total: exam.questions.length,
      answers: JSON.stringify(answers),
      submittedAt: new Date(),
    },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1440, height: 1000 },
  });

  const pages = [
    { name: 'home', url: '/', auth: false },
    { name: 'courses', url: '/courses', auth: false },
    { name: 'login', url: '/login', auth: false },
    { name: 'dashboard', url: '/dashboard', auth: true },
    { name: 'result', url: `/exams/${exam.id}/result/${attempt.id}`, auth: true },
    { name: 'parent', url: '/parent', auth: false },
  ];

  for (const theme of ['dark', 'light']) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.evaluateOnNewDocument((value) => {
      try { localStorage.setItem('elshehab-theme', value); } catch {}
    }, theme);

    if (pages.some((p) => p.auth)) {
      await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
      await page.type('input[name="identifier"]', phone);
      await page.type('input[name="password"]', 'shots12345');
      await Promise.all([
        page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 }),
        page.click('.auth-card form button[type="submit"]'),
      ]);
    }

    for (const item of pages) {
      if (item.name === 'login' && pages.some((p) => p.auth)) continue;
      await page.goto(`${BASE}${item.url}`, { waitUntil: 'networkidle2' });
      const applied = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      await page.screenshot({ path: path.join(OUT, `${theme}-${item.name}.png`), fullPage: true });
      console.log(`${theme}/${item.name} → data-theme=${applied}`);
    }

    await context.close();
  }

  await browser.close();
  await prisma.attempt.deleteMany({ where: { userId: user.id } });
  await prisma.enrollment.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
