'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار محتوى المعمل من القاعدة:
 * ١) الترحيل بينقل كل عنصر من الكود للقاعدة — عدد وبصمة لكل قسم.
 * ٢) الصفحات بتطلع زي ما هي بالحرف قبل وبعد الترحيل (نفس النص ونفس الصورة).
 * ٣) تعديل عنصر من اللوحة بيظهر في المعمل، والإخفاء بيشيله.
 */

const crypto = require('node:crypto');
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

const LAB_PAGES = [
  ['/lab', 'الرئيسية'],
  ['/lab/periodic-table', 'الجدول الدوري'],
  ['/lab/reactions', 'التفاعلات'],
  ['/lab/flashcards', 'الكروت'],
  ['/lab/dictionary', 'القاموس'],
  ['/lab/structures', 'البنية'],
  ['/lab/diagrams', 'الرسومات'],
  ['/lab/properties', 'الخواص'],
  ['/lab/laws?year=all', 'القوانين'],
];

const sha = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 16);

async function snapshot(page) {
  const shots = {};
  for (const [url, label] of LAB_PAGES) {
    await page.goto(BASE + url, { waitUntil: 'networkidle2' });
    await s(600);
    const text = await page.evaluate(() => document.body.innerText);
    const image = await page.screenshot({ fullPage: true });
    shots[label] = { text, hash: sha(image), bytes: image.length };
  }
  return shots;
}

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(800);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(900);
  return page.url();
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  let admin = null;
  let browser = null;

  try {
    admin = await prisma.user.create({
      data: {
        name: `أدمن محتوى ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

    // كل لقطة في جلسة نظيفة من غير تسجيل دخول، عشان الهيدر يبقى زي بعضه في المقارنة
    const visitorContext = await browser.createBrowserContext();
    const visitorPage = await visitorContext.newPage();
    await visitorPage.setViewport({ width: 1280, height: 950 });

    // ── ١) قبل الترحيل: الصفحات بتقرا من الكود
    const before = await snapshot(visitorPage);
    await visitorContext.close();
    check('القاعدة فاضية قبل الترحيل', (await prisma.labItem.count()) === 0);

    // ── ٢) الترحيل من اللوحة (نفس الزرار اللي الأستاذ هيضغطه)
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });
    await login(page, adminPhone, adminPass);
    await page.goto(`${BASE}/admin/lab`, { waitUntil: 'networkidle2' });
    await s(800);
    await page.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => /رحّل|حدّث من الكود/.test(node.innerText));
      form.querySelector('button[type="submit"]').click();
    });
    await s(4500);
    const adminText = await page.evaluate(() => document.body.innerText);
    check('الترحيل رجّع رسالة نجاح', /اتنقل|مفيش جديد/.test(adminText), `url=${page.url()} text=${adminText.replace(/\s+/g, ' ').slice(-300)}`);

    // بنقرا الكود مباشرة من ملفات البيانات (مش من lib/lab/content) عشان المقارنة تبقى مستقلة
    const [elements, reactions, flashcards, dictionary, molecules, diagrams, properties] = await Promise.all([
      import('../lib/lab/elements.js'),
      import('../lib/lab/reactions.js'),
      import('../lib/lab/flashcards.js'),
      import('../lib/lab/dictionary.js'),
      import('../lib/lab/molecules.js'),
      import('../lib/lab/diagrams.js'),
      import('../lib/lab/properties.js'),
    ]);
    const CODE = {
      elements: { label: 'الجدول الدوري', items: elements.ELEMENTS },
      reactions: { label: 'مكتبة التفاعلات', items: reactions.REACTIONS },
      flashcards: { label: 'الكروت التعليمية', items: flashcards.FLASHCARDS },
      dictionary: { label: 'قاموس الكيمياء', items: dictionary.DICTIONARY },
      structures: { label: 'بنية الجزيئات', items: molecules.MOLECULES },
      diagrams: { label: 'الرسومات التوضيحية', items: diagrams.DIAGRAMS },
      properties: { label: 'مستكشف الخواص', items: properties.SUBSTANCES },
    };
    let sectionsOk = 0;
    for (const [section, def] of Object.entries(CODE)) {
      const code = def.items;
      const rows = await prisma.labItem.findMany({ where: { section }, orderBy: { sortOrder: 'asc' } });
      const codeHash = sha(Buffer.from(code.map((item) => JSON.stringify(item)).sort().join('\n')));
      const dbHash = sha(Buffer.from(rows.map((row) => JSON.stringify(JSON.parse(row.data))).sort().join('\n')));
      const ok = code.length === rows.length && codeHash === dbHash;
      if (ok) sectionsOk += 1;
      check(`قسم ${def.label}: ${code.length} في الكود = ${rows.length} في القاعدة بنفس المحتوى`, ok, `${codeHash} ≠ ${dbHash}`);
    }
    check(`كل الأقسام السبعة مطابقة (${sectionsOk}/7)`, sectionsOk === 7, String(sectionsOk));

    // ── ٣) بعد الترحيل: نفس الصفحات بالحرف، من جلسة زائر تانية
    const afterContext = await browser.createBrowserContext();
    const afterPage = await afterContext.newPage();
    await afterPage.setViewport({ width: 1280, height: 950 });
    const after = await snapshot(afterPage);
    await afterContext.close();
    for (const [, label] of LAB_PAGES) {
      check(`صفحة ${label}: نفس النص قبل وبعد الترحيل`, before[label].text === after[label].text, 'النص اتغير');
      check(`صفحة ${label}: نفس الصورة قبل وبعد الترحيل`, before[label].hash === after[label].hash, `${before[label].hash} ≠ ${after[label].hash}`);
    }

    // ── ٤) تعديل عنصر من اللوحة بيظهر في المعمل
    const element = await prisma.labItem.findUnique({ where: { section_itemId: { section: 'elements', itemId: '1' } } });
    check('عنصر الهيدروجين ات رحّل', Boolean(element));
    const edited = JSON.parse(element.data);
    edited.use = `استخدام معدّل ${STAMP}`;
    await prisma.labItem.update({ where: { section_itemId: { section: 'elements', itemId: '1' } }, data: { data: JSON.stringify(edited) } });

    await page.goto(`${BASE}/lab/periodic-table`, { waitUntil: 'networkidle2' });
    await s(700);
    const tableText = await page.evaluate(() => document.body.innerText);
    check('تعديل القاعدة بان في صفحة الجدول', tableText.includes(`استخدام معدّل ${STAMP}`), tableText.slice(0, 200));

    // ── ٥) الإخفاء بيشيل العنصر من المعمل
    await prisma.labItem.update({ where: { section_itemId: { section: 'elements', itemId: '1' } }, data: { isHidden: true } });
    await page.goto(`${BASE}/lab/periodic-table`, { waitUntil: 'networkidle2' });
    await s(700);
    const hiddenCount = await page.evaluate(() => document.querySelectorAll('.pt-grid button').length);
    check('العنصر المخفي اختفى من الجدول', hiddenCount === 117, String(hiddenCount));

    await prisma.labItem.update({ where: { section_itemId: { section: 'elements', itemId: '1' } }, data: { isHidden: false, data: element.data } });
    await page.goto(`${BASE}/lab/periodic-table`, { waitUntil: 'networkidle2' });
    await s(700);
    const backCount = await page.evaluate(() => document.querySelectorAll('.pt-grid button').length);
    check('رجع تاني بعد إظهاره', backCount === 118, String(backCount));

    // ── ٦) لوحة المحتوى بتعرض الأقسام بعد الترحيل
    await page.goto(`${BASE}/admin/lab`, { waitUntil: 'networkidle2' });
    await s(800);
    const labAdminText = await page.evaluate(() => document.body.innerText);
    check('لوحة المحتوى بتقول مطابق', /مطابق/.test(labAdminText), labAdminText.replace(/\s+/g, ' ').slice(0, 200));
    await page.screenshot({ path: '/downloads/admin-lab-content.png', fullPage: true });

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await prisma.labItem.deleteMany({}).catch(() => {});
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
