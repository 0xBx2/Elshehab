'use strict';

// لقطات التصميم: الرئيسية + صفحة كورس (فيها الدروس والمذكرات) على الموبايل والديسكتوب في الثيمين
const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = '/downloads/visual';

(async () => {
  const course = await prisma.course.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const jobs = [
    ['/', 'home'],
    [`/courses/${course.id}`, 'course'],
    ['/courses', 'courses'],
  ];

  for (const theme of ['dark', 'light']) {
    for (const [width, tag] of [[1440, 'desktop'], [390, 'phone']]) {
      await page.setViewport({ width, height: 1000, isMobile: width <= 430, hasTouch: width <= 430 });
      await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('elshehab-theme', t); } catch {} }, theme);
      for (const [url, name] of jobs) {
        await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2' });
        await new Promise((r) => setTimeout(r, 900));
        const file = path.join(OUT, `${name}-${tag}-${theme}.png`);
        await page.screenshot({ path: file, fullPage: tag === 'phone' });
        console.log('✔', path.basename(file));
      }
    }
  }

  await browser.close();
  await prisma.$disconnect();
  console.log('DONE', OUT);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
