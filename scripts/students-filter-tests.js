'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/** اختبار فلاتر صفحة الطلاب: الصف، حالة الحساب، وجود اشتراك، الترتيب، والبحث. */

const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const ADMIN = { phone: '01000000001', password: 'admin12345' };
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-5);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

(async () => {
  const course = await prisma.course.findFirst({ select: { id: true } });
  const made = [];
  let browser = null;
  try {
    // A و C أولى ثانوي، B تالتة. A و C عليهم اشتراك، C موقوف، B من غير اشتراك.
    const a = await createTestStudent(prisma, { grade: '1', enrollIn: course.id });
    const b = await createTestStudent(prisma, { grade: '3' });
    const c = await createTestStudent(prisma, { grade: '1', enrollIn: course.id });
    made.push(a, b, c);
    await prisma.user.update({ where: { id: c.id }, data: { isActive: false } });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    await s(900);
    await page.type('input[name="identifier"]', ADMIN.phone);
    await page.type('input[name="password"]', ADMIN.password);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);
    await s(700);

    const names = async (query) => {
      await page.goto(`${BASE}/admin/students${query}`, { waitUntil: 'networkidle2' });
      await s(700);
      return page.evaluate(() => [...document.querySelectorAll('.panel summary b, .panel summary strong')].map((el) => el.textContent.trim()));
    };

    const all = await names('');
    check('كل الطلاب ظاهرين من غير فلتر', all.length === 3, JSON.stringify(all));

    const grade1 = await names('?grade=1');
    check('فلتر الصف بيرجّع طلاب الصف بس', grade1.length === 2 && grade1.every((name) => name.includes(a.name.slice(-4)) || name.includes(c.name.slice(-4))), JSON.stringify(grade1));

    const noEnroll = await names('?enrolled=no');
    check('فلتر «من غير اشتراك ساري» بيرجّع واحد', noEnroll.length === 1 && noEnroll[0].includes(b.name.slice(-4)), JSON.stringify(noEnroll));

    const inactive = await names('?status=inactive');
    check('فلتر الحساب الموقوف بيرجّع واحد', inactive.length === 1 && inactive[0].includes(c.name.slice(-4)), JSON.stringify(inactive));

    const byPhone = await names(`?q=${a.phone}`);
    check('البحث بالرقم بيرجّع صاحبه', byPhone.length === 1 && byPhone[0].includes(a.name.slice(-4)), JSON.stringify(byPhone));

    const combined = await names('?grade=1&enrolled=yes&status=active');
    check('الفلاتر بتتجمع مع بعض', combined.length === 1 && combined[0].includes(a.name.slice(-4)), JSON.stringify(combined));

    const sorted = await names('?sort=name');
    const sortedOk = sorted.length === 3 && [...sorted].sort((x, y) => x.localeCompare(y, 'ar')) .join('|') === sorted.join('|');
    check('الترتيب بالاسم شغال', sortedOk, JSON.stringify(sorted));

    await page.goto(`${BASE}/admin/students?grade=1`, { waitUntil: 'networkidle2' });
    await s(600);
    const ui = await page.evaluate(() => ({
      selects: [...document.querySelectorAll('.students-filter select')].map((el) => el.options[el.selectedIndex].text),
      clearLink: Boolean([...document.querySelectorAll('.students-filter a')].find((el) => el.textContent.includes('مسح'))),
      countLine: document.querySelector('.admin-head p')?.textContent.trim() || '',
    }));
    check('الفلاتر ظاهرة في الصفحة وقيمها متحددة', ui.selects.length === 4 && ui.selects[0] === 'أولى ثانوي', JSON.stringify(ui.selects));
    check('فيه زر مسح الفلاتر لما فيه فلتر', ui.clearLink === true);
    check('سطر العدد بيوصف الفلتر', /(أولى ثانوي|الصف الأول الثانوي)/.test(ui.countLine), ui.countLine);
    await page.screenshot({ path: '/downloads/students-filters.png' });
  } catch (error) {
    fail += 1;
    console.log(`✘ الاختبار وقع: ${error.message}`);
  } finally {
    if (browser) await browser.close();
    for (const student of made) await removeTestStudent(prisma, student.id);
    check('مفيش حسابات اختبار سايبة', (await prisma.user.count()) === 1, String(await prisma.user.count()));
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})();
