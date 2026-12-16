// بيقيس لون البكسل الحقيقي ورا العناصر المشكوك فيها (خلفيات متدرجة)
const puppeteer = require('puppeteer-core');
require('dotenv').config();
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const theme of ['dark', 'light']) {
    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 900 });
    await p.evaluateOnNewDocument((t) => localStorage.setItem('elshehab-theme', t), theme);
    await p.goto('http://127.0.0.1:3111/', { waitUntil: 'networkidle0' });
    const boxes = await p.evaluate(() => {
      const pick = ['.eyebrow', '.section-sub', '.cred', '.hero-meta b', '.hero-meta span'];
      return pick.map((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { sel, x: Math.round(r.left), y: Math.round(r.top + window.scrollY) }; }).filter(Boolean);
    });
    const shot = await p.screenshot({ fullPage: true, encoding: 'base64' });
    const px = await p.evaluate(async (data, boxes) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      return boxes.map((bx) => {
        const pts = [[bx.x - 6, bx.y + 4], [bx.x - 6, bx.y + 12], [bx.x + 4, bx.y - 6]];
        return { sel: bx.sel, samples: pts.map(([x, y]) => { const d = ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; }) };
      });
    }, shot, boxes);
    console.log(theme, JSON.stringify(px));
    await p.close();
  }
  await b.close();
})();
