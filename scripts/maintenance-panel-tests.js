'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار لوحة الصيانة داخل /admin/health:
 * الأدمن بيشوف الفحص والجرد، مفيش زرار مسح في الصفحة، والطالب مش بيوصلها.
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
  await s(700);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(800);
  return page.url();
}

(async () => {
  let admin = null;
  let student = null;
  let browser = null;
  try {
    const adminPhone = `0155${STAMP}3`.slice(0, 11);
    const adminPass = `panel-admin-${STAMP}`;
    admin = await prisma.user.create({
      data: {
        name: `أدمن صيانة ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    student = await createTestStudent(prisma, {});

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

    const actx = await browser.createBrowserContext();
    const apage = await actx.newPage();
    await apage.setViewport({ width: 1280, height: 1100 });
    await login(apage, adminPhone, adminPass);
    const res = await apage.goto(`${BASE}/admin/health`, { waitUntil: 'networkidle2' });
    await s(900);
    const text = await bodyText(apage);
    check('صفحة الصحة بتفتح للأدمن', res.status() === 200, `status=${res.status()}`);
    check('قسم صيانة الملفات ظاهر', text.includes('صيانة الملفات'));
    check('الفحص بيعرض عدد الملفات', text.includes('ملفات مرفوعة'));
    check('الجرد مكتوب في الصفحة', text.includes('Lesson.videoFile') && text.includes('TopupRequest.screenshot'));
    const deleteButtons = await apage.evaluate(() => {
      const panel = [...document.querySelectorAll('section')].find((sec) => sec.innerText.includes('صيانة الملفات'));
      if (!panel) return -1;
      return [...panel.querySelectorAll('button, form')].length;
    });
    check('مفيش زرار أو فورم مسح في القسم', deleteButtons === 0, `عدد=${deleteButtons}`);

    const sctx = await browser.createBrowserContext();
    const spage = await sctx.newPage();
    await spage.setViewport({ width: 1280, height: 950 });
    await login(spage, student.phone, student.password);
    await spage.goto(`${BASE}/admin/health`, { waitUntil: 'networkidle2' });
    await s(500);
    check('الطالب مش بيوصل صفحة الصحة', !spage.url().includes('/admin/health'), spage.url());
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    if (admin) {
      await prisma.session.deleteMany({ where: { userId: admin.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    }
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
