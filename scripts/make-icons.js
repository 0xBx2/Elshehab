'use strict';

// بيولّد أيقونات التطبيق (PNG) من علامة MS المرسومة في المتصفح
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
require('dotenv').config();

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = path.join(__dirname, '..', 'public', 'icons');

const svg = (size, pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0d1730"/><stop offset="1" stop-color="#05070d"/>
    </linearGradient>
  </defs>
  <rect width="48" height="48" rx="${pad}" fill="url(#bg)"/>
  <g transform="translate(${pad ? 7 : 4} ${pad ? 7 : 4}) scale(${pad ? 0.7 : 0.83})">
    <rect x="1" y="1" width="46" height="46" rx="13" fill="none" stroke="#f5c85c" stroke-opacity="0.5" stroke-width="1.6"/>
    <path d="M9 33V15l7.5 10.5L24 15v18" fill="none" stroke="#f5c85c" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M38.5 18.5c-1.4-2.4-4.1-3.6-6.8-3-2.6.6-4.4 2.9-4.4 5.6 0 2.7 1.9 5 4.5 5.5 2.7.6 5.3-.7 6.7-3" fill="none" stroke="#f5c85c" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const jobs = [
    ['icon-192.png', 192, 10],
    ['icon-512.png', 512, 26],
    ['maskable-512.png', 512, 0],
    ['apple-touch-icon.png', 180, 0],
  ];
  for (const [name, size, radius] of jobs) {
    await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;background:transparent">${svg(size, radius)}</body>`);
    await page.screenshot({ path: path.join(OUT, name), omitBackground: true });
    console.log('✔', name);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
