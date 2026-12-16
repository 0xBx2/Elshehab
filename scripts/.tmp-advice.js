const p = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const B = 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const parent = await prisma.user.findFirst({ where: { role: 'parent' }, select: { id: true, phone: true, passwordHash: true } });
  const student = await prisma.user.findUnique({ where: { phone: '01069923678' }, select: { id: true } });
  const PASS = 'parenttest12345';
  const old = parent.passwordHash;
  await prisma.user.update({ where: { id: parent.id }, data: { passwordHash: await bcrypt.hash(PASS, 10) } });
  const link = await prisma.parentLink.create({ data: { parentId: parent.id, studentId: student.id } });
  try {
    const b = await p.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const c = await b.createBrowserContext(); const pg = await c.newPage();
    await pg.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
    await pg.goto(B + '/login', { waitUntil: 'networkidle2' }); await s(900);
    await pg.type('input[name="identifier"]', parent.phone); await pg.type('input[name="password"]', PASS);
    await Promise.all([pg.waitForNavigation({ waitUntil: 'networkidle2' }), pg.click('button[type=submit]')]); await s(700);
    await pg.goto(B + '/parent/reports', { waitUntil: 'networkidle2' }); await s(1000);
    const texts = await pg.evaluate(() => [...document.querySelectorAll('.report-advice')].map((e) => e.textContent.trim()));
    console.log(JSON.stringify(texts, null, 1));
    const boxes = await pg.$$('.report-advice');
    if (boxes[1]) await boxes[1].screenshot({ path: '/downloads/advice-zoom.png' });
    await b.close();
  } finally {
    await prisma.parentLink.delete({ where: { id: link.id } });
    await prisma.user.update({ where: { id: parent.id }, data: { passwordHash: old } });
  }
  await prisma.$disconnect();
})().catch(async (e) => { console.error('ERR', e.message); await prisma.$disconnect(); process.exit(1); });
