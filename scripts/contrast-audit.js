/* تدقيق التباين: يمشي على الصفحات الأساسية في الثيمين ويقيس كل نص/كنترول مقابل خلفيته. */
const puppeteer = require('puppeteer-core');
require('dotenv').config();
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const PAGES = [
  ['/', 'الرئيسية'],
  ['/courses', 'الكورسات'],
  ['/login', 'الدخول'],
  ['/signup', 'التسجيل'],
  ['/dashboard', 'لوحة الطالب'],
  ['/dashboard/wallet', 'المحفظة'],
  ['/admin', 'لوحة الأدمن'],
  ['/admin/wallet', 'محفظة الأدمن'],
  ['/parent', 'ولي الأمر'],
];

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const findings = [];
  for (const theme of ['dark', 'light']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument((t) => localStorage.setItem('elshehab-theme', t), theme);
    // تسجيل الدخول للأدمن عشان صفحات اللوحات
    for (const [path, label] of PAGES) {
      await page.goto(BASE + path, { waitUntil: 'networkidle0' });
      if (page.url().includes('/login')) {
        await page.goto(BASE + '/login', { waitUntil: 'networkidle0' });
        await page.type('input[name="identifier"]', process.env.E2E_ADMIN_PHONE || '01000000001');
        await page.type('input[name="password"]', process.env.E2E_ADMIN_PASSWORD || 'admin12345');
        await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('form button[type="submit"]')]);
        await page.goto(BASE + path, { waitUntil: 'networkidle0' });
      }
      const rows = await page.evaluate(() => {
        const parse = (c) => {
          const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null;
          const p = m[1].split(',').map((x) => parseFloat(x));
          return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] };
        };
        const lum = ({ r, g, b }) => {
          const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
        const bgOf = (el) => {
          let n = el, acc = null;
          while (n && n.nodeType === 1) {
            const c = parse(getComputedStyle(n).backgroundColor);
            if (c && c.a > 0) acc = acc ? blend(acc, c) : c;
            if (acc && acc.a >= 0.999) return acc;
            n = n.parentElement;
          }
          const c = parse(getComputedStyle(document.documentElement).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
          return acc ? blend(acc, c) : c;
        };
        const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
        const out = [];
        document.querySelectorAll('body *').forEach((el) => {
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) return;
          const rect = el.getBoundingClientRect();
          if (rect.width < 4 || rect.height < 4) return;
          const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
          const isControl = /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.getAttribute('role') === 'button';
          if (!ownText && !isControl) return;
          if (el.tagName === 'INPUT' && !/^(submit|button|file)$/.test(el.type)) return;
          const fgRaw = parse(cs.color); if (!fgRaw) return;
          const bg = bgOf(el);
          const fg = fgRaw.a < 1 ? blend(fgRaw, bg) : fgRaw;
          const r = ratio(fg, bg);
          const size = parseFloat(cs.fontSize);
          const bold = parseInt(cs.fontWeight, 10) >= 700;
          const large = size >= 24 || (size >= 18.66 && bold);
          const need = large ? 3 : 4.5;
          if (r < need) {
            out.push({
              tag: el.tagName.toLowerCase(),
              cls: (el.className && typeof el.className === 'string' ? el.className : '').slice(0, 60),
              text: (el.textContent || el.value || '').trim().slice(0, 40),
              ratio: Math.round(r * 100) / 100,
              need,
              color: cs.color,
              bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
            });
          }
        });
        return out;
      });
      rows.forEach((r) => findings.push({ theme, path, label, ...r }));
      console.log(`${theme} ${path} ${rows.length} مشكلة`);
    }
    await page.close();
  }
  await browser.close();
  const uniq = new Map();
  findings.forEach((f) => { const k = `${f.theme}|${f.path}|${f.cls}|${f.color}|${f.bg}`; if (!uniq.has(k)) uniq.set(k, f); });
  const list = [...uniq.values()];
  console.log(`\nإجمالي: ${list.length}`);
  list.forEach((f) => console.log(`${f.theme} ${f.path} | ${f.tag}.${f.cls} | ${f.ratio} < ${f.need} | ${f.color} على ${f.bg} | "${f.text}"`));
})().catch((e) => { console.error(e); process.exit(1); });
