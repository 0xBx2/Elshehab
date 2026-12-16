'use strict';

// تدقيق الاستجابة: بيمشي على الصفحات بعروض حقيقية ويطلع أي تجاوز أفقي، نص مقصوص، أو هدف لمس صغير
const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('puppeteer-core');
require('dotenv').config();

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = process.env.SHOT_DIR || '/downloads/responsive';
const WIDTHS = (process.env.WIDTHS || '320,360,390,430,768,1024,1280,1440').split(',').map(Number);
const ADMIN = [process.env.E2E_ADMIN_PHONE || '01000000001', process.env.E2E_ADMIN_PASSWORD || 'admin12345'];

const PUBLIC_PAGES = [['/', 'home'], ['/courses', 'courses'], ['/login', 'login'], ['/signup', 'signup']];
const PRIVATE_PAGES = [['/dashboard', 'dashboard'], ['/wallet', 'wallet'], ['/admin/students', 'admin-students'], ['/parent', 'parent']];

async function login(page, [phone, password]) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await page.type('input[name="identifier"]', phone);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 25000 }),
    page.click('.auth-card form button[type="submit"]'),
  ]);
}

const PROBE = () => {
  const vw = window.innerWidth;
  const problems = { scrollX: document.documentElement.scrollWidth - vw, overflow: [], clipped: [], taps: [] };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0 && r.width > 0 && r.height > 0;
  };
  document.querySelectorAll('body *').forEach((el) => {
    if (!visible(el)) return;
    // الزخارف المقصوصة جوه حاوية overflow:hidden مش بتأثر على الصفحة
    if (el.closest('.chem-scene, .lab-decor, .hero-bg, [data-decor]')) return;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.position === 'sticky') return;
    if (r.right > vw + 1 || r.left < -1) {
      problems.overflow.push({
        tag: el.tagName.toLowerCase(),
        cls: (typeof el.className === 'string' ? el.className : '').slice(0, 50),
        text: (el.textContent || '').trim().slice(0, 30),
        left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width),
      });
    }
    if (el.children.length === 0 && el.textContent.trim() && cs.overflow !== 'visible') {
      if (el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis') {
        problems.clipped.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), text: el.textContent.trim().slice(0, 30) });
      }
    }
    if (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) && vw <= 430) {
      if (r.height < 40 || r.width < 40) {
        problems.taps.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), text: (el.textContent || el.value || '').trim().slice(0, 24), h: Math.round(r.height), w: Math.round(r.width) });
      }
    }
  });
  // تقليل التكرار: نفس العنصر المتكرر بيتسجل مرة واحدة
  const dedupe = (list) => {
    const seen = new Set();
    return list.filter((item) => {
      const key = `${item.tag}|${item.cls}|${item.text}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  problems.overflow = dedupe(problems.overflow).slice(0, 8);
  problems.clipped = dedupe(problems.clipped).slice(0, 8);
  problems.taps = dedupe(problems.taps).slice(0, 8);
  return problems;
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  let issues = 0;
  const rows = [];

  const anon = await browser.createBrowserContext();
  const anonPage = await anon.newPage();

  for (const theme of ['dark', 'light']) {
    for (const width of WIDTHS) {
      await anonPage.setViewport({ width, height: 900, deviceScaleFactor: 1, isMobile: width <= 430, hasTouch: width <= 430 });
      for (const [url, name] of PUBLIC_PAGES) {
        await anonPage.evaluateOnNewDocument((t) => { try { localStorage.setItem('elshehab-theme', t); } catch {} }, theme);
        await anonPage.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' });
        await new Promise((r) => setTimeout(r, 350));
        const p = await anonPage.evaluate(PROBE);
        const bad = p.scrollX > 1 || p.overflow.length || p.clipped.length || p.taps.length;
        if (bad) {
          issues += 1;
          rows.push({ theme, width, page: name, ...p });
        }
        if ((width === 390 || width === 768) && ['home', 'courses'].includes(name)) {
          await anonPage.screenshot({ path: path.join(OUT, `${name}-${width}-${theme}.png`), fullPage: true });
        }
      }
    }
  }

  // الصفحات المحمية بحساب أدمن
  const adminCtx = await browser.createBrowserContext();
  const adminPage = await adminCtx.newPage();
  await adminPage.setViewport({ width: 1280, height: 900 });
  await login(adminPage, ADMIN);
  for (const theme of ['dark', 'light']) {
    for (const width of WIDTHS) {
      await adminPage.setViewport({ width, height: 900, deviceScaleFactor: 1, isMobile: width <= 430, hasTouch: width <= 430 });
      for (const [url, name] of PRIVATE_PAGES) {
        await adminPage.evaluateOnNewDocument((t) => { try { localStorage.setItem('elshehab-theme', t); } catch {} }, theme);
        await adminPage.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' });
        await new Promise((r) => setTimeout(r, 350));
        const p = await adminPage.evaluate(PROBE);
        const bad = p.scrollX > 1 || p.overflow.length || p.clipped.length || p.taps.length;
        if (bad) { issues += 1; rows.push({ theme, width, page: name, ...p }); }
        if ((width === 390 || width === 768) && ['dashboard', 'wallet', 'admin-students'].includes(name)) {
          await adminPage.screenshot({ path: path.join(OUT, `${name}-${width}-${theme}.png`), fullPage: true });
        }
      }
    }
  }

  await browser.close();

  console.log(`\n=== ${issues} حالة فيها ملاحظة ===`);
  rows.forEach((r) => {
    console.log(`\n${r.theme} ${r.width}px ${r.page} scrollX=${r.scrollX}`);
    r.overflow.forEach((o) => console.log(`  overflow ${o.tag}.${o.cls} [${o.left}..${o.right}] "${o.text}"`));
    r.clipped.forEach((c) => console.log(`  clipped ${c.tag}.${c.cls} "${c.text}"`));
    r.taps.forEach((t) => console.log(`  tap ${t.tag}.${t.cls} ${t.w}x${t.h} "${t.text}"`));
  });
  console.log(`\nلقطات: ${OUT}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
