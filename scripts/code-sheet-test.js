'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// يولّد أكواد من الواجهة (وضع PDF)، يلتقط الورقة كصورة و PDF، ويتأكد إن الكروت مقروءة
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = '/downloads/code-sheet';
const COUNT = Number(process.env.SHEET_COUNT || 12);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const course = await prisma.course.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true, title: true } });
  if (!course) throw new Error('مفيش درس — شغّل seed --demo');

  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await page.type('input[name="identifier"]', process.env.E2E_ADMIN_PHONE || '01000000001');
  await page.type('input[name="password"]', process.env.E2E_ADMIN_PASSWORD || 'admin12345');
  await Promise.all([
    page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20000 }),
    page.click('.auth-card form button[type="submit"]'),
  ]);

  await page.goto(`${BASE}/admin/codes`, { waitUntil: 'networkidle2' });
  await page.select('select[name="year"]', String(course.grade || '2'));
  await page.$eval('input[name="count"]', (el, count) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(count));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, COUNT);
  await page.evaluate(() => {
    const radio = document.querySelector('input[name="output"][value="pdf"]');
    if (radio) radio.click();
    const countInput = document.querySelector('input[name="count"]');
    const form = countInput?.closest('form');
    form?.requestSubmit();
  });
  await new Promise((r) => setTimeout(r, 3000));
  if (!page.url().includes('/admin/codes/sheet')) {
    const body = await page.evaluate(() => document.body.innerText.slice(0, 400));
    console.log('still on:', page.url());
    console.log(body.replace(/\n+/g, ' | '));
    throw new Error('الصفحة مروحتش للورقة');
  }
  const batch = new URL(page.url()).searchParams.get('batch');
  console.log('batch:', batch);

  // من غير auto print عشان نصور الشاشة بهدوء
  await page.goto(`${BASE}/admin/codes/sheet?batch=${batch}`, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(OUT, 'sheet-screen.png'), fullPage: false });

  await page.emulateMediaType('print');
  await page.pdf({ path: path.join(OUT, 'codes-sheet.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });

  const codes = await prisma.code.findMany({ where: { batch }, select: { code: true } });
  console.log('codes in batch:', codes.length);
  console.log('sample codes:', codes.slice(0, 3).map((c) => c.code).join(', '));

  await browser.close();
  // تنظيف: نشيل الأكواد اللي اتولدت في الاختبار
  await prisma.code.deleteMany({ where: { batch } });
  await prisma.$disconnect();
  console.log('DONE', OUT);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
