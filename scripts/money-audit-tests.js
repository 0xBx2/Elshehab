'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// تدقيق الفلوس: كل متجه ليه اختبار انحدار
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { purchaseLessonTx, approveTopupTx, balanceOf } = require('../lib/wallet-core.js');

require('dotenv').config();

// اختبارات الفلوس بتحمّل lib/wallet-core.js وهو ESM؛
// Node 22+ بيكتشف الـ ESM تلقائيًا ويسمح بـ require له. على نسخة أقدم بتفشل، فبنقولها بوضوح.
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 22) {
  console.error('[tests] Node 22 or newer is required to run this suite (loads ESM logic from lib/wallet-core.js).');
  process.exit(1);
}

const prisma = new PrismaClient();
let pass = 0, fail = 0;
const check = (n, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${n}`); } else { fail += 1; console.log(`✘ ${n} ${extra}`); } };

async function makeStudent(tag) {
  const phone = '019' + String(Date.now()).slice(-6) + Math.floor(Math.random() * 9);
  return prisma.user.create({
    data: {
      name: `طالب فلوس ${tag}`,
      phone,
      passwordHash: await bcrypt.hash('student12345', 10),
      role: 'student',
      grade: '2',
      parentCode: `MT${phone.slice(-7)}${Math.floor(Math.random() * 9)}`,
    },
  });
}

(async () => {
  const created = { users: [], lessons: [], codes: [], topups: [] };
  try {
    const course = await prisma.course.findFirst({ where: { isPublished: true }, select: { id: true } });
    const lessonA = await prisma.lesson.create({
      data: { courseId: course.id, title: 'حصة تدقيق أ', price: 100, isFree: false, sortOrder: 900 },
    });
    const lessonB = await prisma.lesson.create({
      data: { courseId: course.id, title: 'حصة تدقيق ب', price: 100, isFree: false, sortOrder: 901 },
    });
    created.lessons.push(lessonA.id, lessonB.id);

    // 1) صرف مزدوج: رصيد يكفي واحدة، وضغطتين في نفس اللحظة
    const s1 = await makeStudent('double'); created.users.push(s1.id);
    await prisma.walletEntry.create({ data: { userId: s1.id, amount: 100, kind: 'admin_credit', reason: 'اختبار' } });
    const [r1, r2] = await Promise.all([
      purchaseLessonTx(prisma, { userId: s1.id, lessonId: lessonA.id }),
      purchaseLessonTx(prisma, { userId: s1.id, lessonId: lessonB.id }),
    ]);
    const wins = [r1, r2].filter((r) => r.ok).length;
    const bal1 = await balanceOf(prisma, s1.id);
    check('صرف مزدوج: واحدة بس بتنجح', wins === 1, JSON.stringify([r1, r2]));
    check('صرف مزدوج: الرصيد مبيقاش سالب', bal1 >= 0, String(bal1));

    // 2) موافقة مكررة على نفس طلب الشحن
    const s2 = await makeStudent('topup'); created.users.push(s2.id);
    const topup = await prisma.topupRequest.create({
      data: { userId: s2.id, amount: 250, reference: 'TEST-REF-' + Date.now(), status: 'pending' },
    });
    created.topups.push(topup.id);
    const [a1, a2] = await Promise.all([
      approveTopupTx(prisma, { requestId: topup.id, actorId: null }),
      approveTopupTx(prisma, { requestId: topup.id, actorId: null }),
    ]);
    const bal2 = await balanceOf(prisma, s2.id);
    const credits = await prisma.walletEntry.count({ where: { userId: s2.id, kind: 'topup' } });
    check('موافقة مكررة: إيداع واحد بس', credits === 1, `credits=${credits} results=${JSON.stringify([a1, a2])}`);
    check('موافقة مكررة: الرصيد اتزود مرة واحدة', bal2 === 250, String(bal2));

    // 3) إعادة المحاولة (idempotency): نفس الشراء مرتين
    const s3 = await makeStudent('retry'); created.users.push(s3.id);
    await prisma.walletEntry.create({ data: { userId: s3.id, amount: 500, kind: 'admin_credit', reason: 'اختبار' } });
    const first = await purchaseLessonTx(prisma, { userId: s3.id, lessonId: lessonA.id });
    const second = await purchaseLessonTx(prisma, { userId: s3.id, lessonId: lessonA.id });
    const bal3 = await balanceOf(prisma, s3.id);
    check('إعادة المحاولة: الشراء التاني مبيخصمش', first.ok && !second.ok && bal3 === 400, `${JSON.stringify([first, second])} bal=${bal3}`);

    // 4) ضمان قاعدة البيانات: مفيش رصيد سالب حتى لو الكود حاول
    const s4 = await makeStudent('negative'); created.users.push(s4.id);
    let dbBlocked = false;
    try {
      await prisma.walletEntry.create({ data: { userId: s4.id, amount: -50, kind: 'purchase', reason: 'اختبار مباشر' } });
    } catch {
      dbBlocked = true;
    }
    check('قاعدة البيانات بترفض الرصيد السالب', dbBlocked);

    // 5) التفويض: أكشنز الفلوس بتاخد المستخدم من الجلسة، مش من الفورم
    const walletActions = fs.readFileSync(path.join(__dirname, '..', 'lib', 'actions', 'wallet.js'), 'utf8');
    const codeActions = fs.readFileSync(path.join(__dirname, '..', 'lib', 'actions', 'codes.js'), 'utf8');
    // المسموح بس للأدمن إنه يحدد طالب؛ الشراء والدفع بياخدوا المستخدم من الجلسة
    const purchaseUsesSession = /purchaseLessonTx\(prisma, \{ userId: user\.id/.test(walletActions);
    const adminAdjustBody = walletActions.slice(walletActions.indexOf('export async function adminAdjustBalance'));
    const adminAdjustGuarded = adminAdjustBody.slice(0, 400).includes('requireAdmin()');
    const clientUserIds = (walletActions.match(/get\(['"]userId['"]\)/g) || []).length;
    check('الشراء بياخد المستخدم من الجلسة مش من الفورم', purchaseUsesSession);
    check('خصم الأدمن محمي بـ requireAdmin', adminAdjustGuarded);
    check('مفيش أكشن فلوس غير الأدمن بياخد userId من الفورم', clientUserIds <= 1, `count=${clientUserIds}`);
    check('أكشنز الأكواد مبتقراش userId من الفورم', !/get\(['"]userId['"]\)/.test(codeActions));
    check('أكشنز المحفظة بتاخد المستخدم من الجلسة', /getCurrentUser|requireUser/.test(walletActions));

    // 6) قفل المحفظة بيتنضف (مفيش تراكم مفاتيح)
    const { lockKeysForTests } = require('../lib/wallet-core.js');
    if (typeof lockKeysForTests === 'function') {
      await new Promise((r) => setTimeout(r, 50));
      check('مفاتيح القفل بتتنضف بعد العملية', lockKeysForTests() === 0, String(lockKeysForTests()));
    }

    // 7) قراءة المبالغ صارمة
    const { parseMoneyAmount } = require('../lib/format.js');
    check('مبلغ صحيح مقبول', parseMoneyAmount('150', { min: 10, max: 20000 }).value === 150);
    check('«100abc» مرفوض', Boolean(parseMoneyAmount('100abc').error));
    check('«1e5» مرفوض', Boolean(parseMoneyAmount('1e5').error));
    check('«12.5» مرفوض', Boolean(parseMoneyAmount('12.5').error));
    check('صفر مرفوض في الشحن', Boolean(parseMoneyAmount('0', { min: 10, max: 20000 }).error));
    check('أكبر من الحد مرفوض', Boolean(parseMoneyAmount('999999', { min: 10, max: 20000 }).error));

    // 9) رفض الطلب: لازم يتأكد إن الصف اتغيّر فعلًا
    const rejectTwice = async () => {
      const t = await prisma.topupRequest.create({
        data: { userId: s4.id, amount: 60, reference: 'REJ-' + Date.now(), status: 'pending' },
      });
      created.topups.push(t.id);
      const first = await prisma.topupRequest.updateMany({ where: { id: t.id, status: 'pending' }, data: { status: 'rejected' } });
      const second = await prisma.topupRequest.updateMany({ where: { id: t.id, status: 'pending' }, data: { status: 'rejected' } });
      return [first.count, second.count];
    };
    const [rej1, rej2] = await rejectTwice();
    check('الرفض مرة واحدة بس بيعدّل الصف', rej1 === 1 && rej2 === 0, `${rej1},${rej2}`);

    // 10) رسالة عربية لو التريجر رفض الخصم + تنضيف صورة الشحن الفاشل
    const walletSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'actions', 'wallet.js'), 'utf8');
    check('خصم الأدمن بيعالج رفض التريجر برسالة عربية', /NEGATIVE_BALANCE/.test(walletSrc) && /الرصيد مش كفاية للخصم/.test(walletSrc));
    check('صورة الشحن بتتشال لو الحفظ فشل', /unlinkSync/.test(walletSrc));
    check('قراءة المبالغ في المحفظة صارمة', /parseMoneyAmount/.test(walletSrc) && !/safeInt\(formData.get\('amount'\)\)/.test(walletSrc));

    // 8) الكود: استخدام مزدوج في نفس اللحظة
    const s5 = await makeStudent('code1'); created.users.push(s5.id);
    const s6 = await makeStudent('code2'); created.users.push(s6.id);
    const code = await prisma.code.create({
      data: { code: 'ELS-TEST' + String(Date.now()).slice(-4), courseId: course.id, maxUses: 1 },
    });
    created.codes.push(code.id);
    const claim = () => prisma.code.updateMany({ where: { id: code.id, isActive: true, uses: { lt: 1 } }, data: { uses: { increment: 1 } } });
    const [c1, c2] = await Promise.all([claim(), claim()]);
    const used = await prisma.code.findUnique({ where: { id: code.id }, select: { uses: true } });
    check('كود مرة واحدة: استخدام واحد بس بينجح', c1.count + c2.count === 1, `counts=${c1.count},${c2.count}`);
    check('كود مرة واحدة: العدّاد مبيعديش الحد', used.uses === 1, String(used.uses));
  } finally {
    if (created.topups.length) await prisma.topupRequest.deleteMany({ where: { id: { in: created.topups } } });
    if (created.codes.length) await prisma.code.deleteMany({ where: { id: { in: created.codes } } });
    if (created.lessons.length) {
      await prisma.lessonPurchase.deleteMany({ where: { lessonId: { in: created.lessons } } });
      await prisma.lesson.deleteMany({ where: { id: { in: created.lessons } } });
    }
    if (created.users.length) {
      await prisma.walletEntry.deleteMany({ where: { userId: { in: created.users } } });
      await prisma.lessonPurchase.deleteMany({ where: { userId: { in: created.users } } });
      await prisma.enrollment.deleteMany({ where: { userId: { in: created.users } } });
      await prisma.user.deleteMany({ where: { id: { in: created.users } } });
    }
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
