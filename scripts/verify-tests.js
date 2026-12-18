'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات تأكيد الحساب: التأكيد اليدوي من الأدمن + سجل التغييرات
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();
const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const ADMIN_PHONE = process.env.E2E_ADMIN_PHONE || '01000000001';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'admin12345';

let pass = 0;
let fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
}

(async () => {
  const phone = '010' + String(Date.now()).slice(-8);
  const admin = await prisma.user.findUnique({ where: { phone: ADMIN_PHONE } });
  if (!admin) throw new Error('مفيش حساب أدمن للاختبار');

  const student = await prisma.user.create({
    data: {
      name: 'طالب اختبار التأكيد',
      phone,
      passwordHash: await bcrypt.hash('student12345', 10),
      role: 'student',
      email: `${phone}@example.com`,
      emailVerified: false,
      parentCode: 'PC' + String(Date.now()).slice(-8),
      grade: 'g1',
    },
  });

  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 950 });
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await page.type('input[name="identifier"]', ADMIN_PHONE);
    await page.type('input[name="password"]', ADMIN_PASSWORD);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('form button[type="submit"]')]);

    await page.goto(`${BASE}/admin/students?q=${phone}`, { waitUntil: 'networkidle0' });
    const before = await prisma.user.findUnique({ where: { id: student.id } });
    check('الطالب الجديد مش متأكد', before.emailVerified === false && !before.verifyMethod);

    const stateChip = await page.evaluate(() => document.body.innerText.includes('مش متأكد'));
    check('صفحة الطلاب بتوري حالة «مش متأكد»', stateChip);

    await page.evaluate(() => { const d = document.querySelector('details'); if (d) d.open = true; });
    const clicked = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('أكّد الحساب يدويًا'));
      if (!btn) return false;
      btn.click();
      return true;
    });
    check('زرار التأكيد اليدوي موجود', clicked);
    await new Promise((r) => setTimeout(r, 2500));

    const after = await prisma.user.findUnique({ where: { id: student.id } });
    check('الحساب اتأكد يدويًا', after.emailVerified === true && after.verifyMethod === 'admin');
    check('الأدمن اللي أكّد متسجل', after.verifiedBy === admin.id && Boolean(after.verifiedAt));

    const log = await prisma.auditLog.findFirst({
      where: { action: 'student.verify_admin', targetId: student.id },
      orderBy: { createdAt: 'desc' },
    });
    check('التأكيد اليدوي في سجل التغييرات', Boolean(log) && log.actorId === admin.id, JSON.stringify(log || {}));

    const shown = await page.goto(`${BASE}/admin/students?q=${phone}`, { waitUntil: 'networkidle0' }).then(() =>
      page.evaluate(() => document.body.innerText.includes('متأكد بواسطة الأدمن'))
    );
    check('صفحة الطلاب بتوري «متأكد بواسطة الأدمن»', shown);

    // إلغاء التأكيد
    await page.evaluate(() => { const d = document.querySelector('details'); if (d) d.open = true; });
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('إلغاء التأكيد'));
      if (btn) btn.click();
    });
    await new Promise((r) => setTimeout(r, 2500));
    const cleared = await prisma.user.findUnique({ where: { id: student.id } });
    check('إلغاء التأكيد بيرجع الحساب «مش متأكد»', cleared.emailVerified === false && !cleared.verifyMethod);
  } finally {
    await browser.close();
    await prisma.auditLog.deleteMany({ where: { targetId: student.id } });
    await prisma.user.delete({ where: { id: student.id } }).catch(() => {});
    await prisma.$disconnect();
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
