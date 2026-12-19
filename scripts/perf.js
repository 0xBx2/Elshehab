'use strict';

/**
 * قياس أداء محلي: بيقوم سيرفر production على قاعدة مؤقتة، ويفتح الصفحات
 * بموبايل مقلّد (Moto G4) وشبكة 4G مبطّأة، ويجمع:
 *   LCP · CLS · أطول مهمة (long task) · DOMContentLoaded · عدد الطلبات · الحجم المنقول
 *
 *   node scripts/perf.js
 *
 * الأرقام دي على الجهاز ده مش على موبايل حقيقي؛ docs/performance.md بيقول الفرق.
 */

const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');

// ميزانية مقترحة: الصفحة تفتح في أقل من 2.5 ثانية على 4G مبطّأة، وCLS أقل من 0.1
const BUDGET = { lcp: 2500, cls: 0.1, transferKb: 900, requests: 60 };

const PAGES = [
  { path: '/', name: 'الرئيسية' },
  { path: '/courses', name: 'الدروس' },
  { path: '/lab', name: 'المعمل' },
  { path: '/login', name: 'الدخول' },
];

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return true;
    } catch {
      /* لسه بيقوم */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

function run(command, args, env, label) {
  const result = spawnSync(command, args, { cwd: ROOT, env, encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(`✘ ${label} فشل:\n${(result.stdout || '').slice(-1500)}\n${(result.stderr || '').slice(-1500)}`);
    process.exit(1);
  }
}

async function measure(page, url) {
  await page.goto(url, { waitUntil: 'networkidle2' });
  await new Promise((resolve) => setTimeout(resolve, 1200));
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const lcpEntry = window.__lcp || null;
    const resources = performance.getEntriesByType('resource');
    const transfer = resources.reduce((sum, r) => sum + (r.transferSize || 0), 0);
    return {
      lcp: lcpEntry ? Math.round(lcpEntry) : null,
      lcpElement: window.__lcpElement || null,
      lcpUrl: window.__lcpUrl || null,
      cls: Math.round((window.__cls || 0) * 1000) / 1000,
      longestTask: window.__longestTask ? Math.round(window.__longestTask) : null,
      domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
      load: Math.round(nav.loadEventEnd || 0),
      requests: resources.length + 1,
      heaviest: resources
        .map((r) => ({ name: r.name.split('/').pop().slice(0, 40), kb: Math.round((r.transferSize || 0) / 1024), type: r.initiatorType }))
        .sort((a, b) => b.kb - a.kb)
        .slice(0, 5),
      transferKb: Math.round(transfer / 1024),
    };
  });
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elshehab-perf-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    DATABASE_URL: `file:${path.join(dir, 'perf.db')}`,
    UPLOAD_DIR: path.join(dir, 'uploads'),
    PORT: String(port),
    ADMIN_PHONE: '01000000001',
    ADMIN_PASSWORD: 'admin12345',
    ADMIN_NAME: 'محمد سامي',
    ELSHABAB_TEST_ENV: '1',
  };

  let server = null;
  let browser = null;
  try {
    fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
    run(process.execPath, [path.join(ROOT, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], env, 'تهيئة القاعدة');
    run(process.execPath, [path.join(ROOT, 'prisma/seed.js'), '--demo'], env, 'بيانات تجريبية');

    server = spawn(process.execPath, [path.join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: ROOT,
      env: { ...env, NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout.on('data', () => {});
    server.stderr.on('data', () => {});
    if (!(await waitForServer(`${base}/login`))) {
      console.error('✘ السيرفر ماقامش');
      process.exit(1);
    }

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 412, height: 823, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 11; Moto G4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36');

    const cdp = await page.target().createCDPSession();
    await cdp.send('Network.enable');
    // 4G مبطّأة: 1.6 ميجابت تنزيل، 750 كيلوبت رفع، 150 مللي تأخير
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // كل صفحة تتقاس من غير كاش، وإلا الصفحة التانية بتبان سريعة غلط
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

    await page.evaluateOnNewDocument(() => {
      window.__cls = 0;
      window.__lcp = null;
      window.__longestTask = 0;
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.__cls += entry.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) {
            window.__lcp = last.startTime;
            const el = last.element;
            window.__lcpElement = el ? `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''}` : null;
            window.__lcpUrl = last.url || null;
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration > window.__longestTask) window.__longestTask = entry.duration;
          }
        }).observe({ type: 'longtask', buffered: true });
      } catch {
        /* المتصفح مش داعم */
      }
    });

    const rows = [];
    for (const item of PAGES) {
      const result = await measure(page, `${base}${item.path}`);
      rows.push({ page: item.name, path: item.path, ...result });
      if (result.lcpElement) console.log(`  ${item.name}: أكبر عنصر ظاهر = ${result.lcpElement}${result.lcpUrl ? ` (${result.lcpUrl.split('/').pop()})` : ''}`);
      console.log(`    الأثقل: ${result.heaviest.map((r) => `${r.name} ${r.kb}ك.ب`).join(' · ')}`);
    }

    const pad = (value, width) => String(value ?? '—').padStart(width);
    console.log('\nالصفحة'.padEnd(12) + 'LCP ms · CLS · أطول مهمة ms · DCL ms · طلبات · حجم ك.ب');
    let over = 0;
    for (const row of rows) {
      const bad = (row.lcp || 0) > BUDGET.lcp || row.cls > BUDGET.cls || row.transferKb > BUDGET.transferKb || row.requests > BUDGET.requests;
      if (bad) over += 1;
      console.log(
        `${row.page.padEnd(12)}${pad(row.lcp, 6)} · ${pad(row.cls, 5)} · ${pad(row.longestTask, 12)} · ${pad(row.domContentLoaded, 6)} · ${pad(row.requests, 5)} · ${pad(row.transferKb, 6)}${bad ? '  ← فوق الميزانية' : ''}`,
      );
    }
    console.log(`\nالميزانية: LCP ≤ ${BUDGET.lcp}ms · CLS ≤ ${BUDGET.cls} · حجم ≤ ${BUDGET.transferKb} ك.ب · طلبات ≤ ${BUDGET.requests}`);
    console.log(over ? `\n${over} صفحة فوق الميزانية` : '\nكل الصفحات جوه الميزانية');

    const outFile = path.join(ROOT, 'perf-latest.json');
    fs.writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), budget: BUDGET, rows }, null, 2));
    console.log(`النتايج اتحفظت في ${outFile}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
