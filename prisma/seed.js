'use strict';

/**
 * تهيئة أول مرة:
 *   node prisma/seed.js           → بينشئ حساب الأستاذ (أدمن) ويظبط الإعدادات الابتدائية
 *   node prisma/seed.js --demo    → وكمان محتوى تجريبي (كورس + درس + امتحان) للمعاينة
 *
 * الباسورد: من ADMIN_PASSWORD، أو بيتولّد عشوائيًا ويُطبع مرة واحدة هنا.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();

const prisma = new PrismaClient();
const DEMO = process.argv.includes('--demo');
// --reset-password: يعيد ضبط باسورد الأدمن الموجود من ADMIN_PASSWORD (افتراضيًا مش بيلمسه)
const RESET_PASSWORD = process.argv.includes('--reset-password');

function normalizePhone(value) {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) d = `0${d.slice(2)}`;
  return d;
}

async function main() {
  // مجلد قاعدة البيانات ومجلد الرفع
  const url = String(process.env.DATABASE_URL || '');
  const match = url.match(/^file:(.+)$/);
  if (match) {
    const dbPath = path.resolve(__dirname, match[1]);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  fs.mkdirSync(path.resolve(process.env.UPLOAD_DIR || path.join('..', 'elshehab-data', 'uploads')), {
    recursive: true,
    mode: 0o700,
  });

  const phone = normalizePhone(process.env.ADMIN_PHONE || '');
  if (!phone) {
    console.error('[seed] ADMIN_PHONE is not set. Set it to the teacher phone number to create the admin account.');
    process.exit(1);
  }

  const password = String(process.env.ADMIN_PASSWORD || '').trim() || crypto.randomBytes(6).toString('base64url');
  const generated = !String(process.env.ADMIN_PASSWORD || '').trim();

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(process.env.ADMIN_EMAIL ? [{ email: process.env.ADMIN_EMAIL }] : [])] },
  });

  // آمن على كل تشغيل: لو الحساب موجود وأدمن بالفعل، مش بنلمس الباسورد
  // إلا لو اتبعت --reset-password صريح.
  const changePassword = !existing || RESET_PASSWORD || existing.role !== 'admin';

  const admin = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: 'admin',
          isActive: true,
          name: process.env.ADMIN_NAME || existing.name,
          ...(changePassword ? { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } : {}),
        },
      })
    : await prisma.user.create({
        data: {
          name: process.env.ADMIN_NAME || 'محمد سامي شهاب',
          phone,
          email: process.env.ADMIN_EMAIL || null,
          role: 'admin',
          passwordHash: await bcrypt.hash(password, 10),
          mustChangePassword: true,
        },
      });

  // إعدادات ابتدائية من .env (لو مش متظبطة في القاعدة)
  const initial = {
    whatsapp: normalizePhone(process.env.SUPPORT_WHATSAPP || ''),
    vodafoneCash: normalizePhone(process.env.VODAFONE_CASH_NUMBER || ''),
    instapay: String(process.env.INSTAPAY_HANDLE || '').trim(),
  };

  for (const [key, value] of Object.entries(initial)) {
    if (!value) continue;
    const found = await prisma.setting.findUnique({ where: { key } });
    if (!found) await prisma.setting.create({ data: { key, value } });
  }

  console.log('');
  console.log(`  [seed] admin account: ${admin.phone} (${existing ? 'existing user promoted/updated' : 'created now'})`);
  if (changePassword) {
    console.log('  [seed] ده باسورد مؤقت: أول دخول للوحة هيطلب منه يختار باسورد خاص بيه، وبعدها الباسورد ده مابيبقاش شغال.');
  }
  if (generated && changePassword) {
    console.log(`  [seed] generated password: ${password}`);
    console.log('  [seed] shown once - save it now, or set ADMIN_PASSWORD and rerun with --reset-password');
  } else if (changePassword) {
    console.log('  [seed] password: taken from ADMIN_PASSWORD');
  } else {
    console.log('  [seed] password: unchanged (account already an admin; use --reset-password to force)');
  }

  if (DEMO) {
    const count = await prisma.course.count();
    if (count > 0) {
      console.log('  [seed] demo skipped: courses already exist');
    } else {
      const course = await prisma.course.create({
        data: {
          title: 'كيمياء تانية ثانوي — الترم الأول',
          grade: '2',
          track: 'مسار الهندسة وعلوم الحاسبات',
          subtitle: 'منهج الترم الأول كامل: شرح، مذكرات، وامتحانات.',
          description: 'كورس تجريبي بيتغطي أساسيات الكيمياء العضوية بأسلوب مبني على الفهم.',
          price: 300,
          isPublished: true,
          sortOrder: 0,
        },
      });

      const lesson = await prisma.lesson.create({
        data: {
          courseId: course.id,
          title: 'مقدمة: روابط الكربون',
          summary: 'ليه الكربون هو أساس الكيمياء العضوية.',
          videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          duration: 22,
          isFree: true,
          sortOrder: 0,
        },
      });

      const exam = await prisma.exam.create({
        data: {
          courseId: course.id,
          title: 'امتحان الدرس الأول',
          description: 'امتحان تجريبي على مقدمة الكيمياء العضوية.',
          durationMinutes: 15,
          passScore: 50,
          maxAttempts: 3,
          isPublished: true,
        },
      });

      const questions = [
        {
          text: 'عدد روابط الكربون في المركبات العضوية؟',
          options: ['رابطة واحدة', 'رابطتان', 'ثلاث روابط', 'أربع روابط'],
          correctIndex: 3,
          explanation: 'الكربون رباعي التكافؤ، بيكوّن 4 روابط.',
        },
        {
          text: 'أي المركبات دي هيدروكربون مشبع؟',
          options: ['الإيثين', 'الإيثان', 'الأسيتيلين', 'البنزين'],
          correctIndex: 1,
          explanation: 'الإيثان فيه روابط أحادية بس، يعني مشبع.',
        },
        {
          text: 'الصيغة العامة للألكانات؟',
          options: ['CnH2n', 'CnH2n+2', 'CnH2n-2', 'CnHn'],
          correctIndex: 1,
          explanation: 'الألكانات CnH2n+2.',
        },
      ];

      for (const [index, question] of questions.entries()) {
        await prisma.question.create({
          data: {
            examId: exam.id,
            text: question.text,
            options: JSON.stringify(question.options),
            correctIndex: question.correctIndex,
            explanation: question.explanation,
            points: 1,
            sortOrder: index,
          },
        });
      }

      await prisma.material.create({
        data: {
          courseId: course.id,
          lessonId: lesson.id,
          title: 'مذكرة الدرس الأول',
          externalUrl: 'https://example.com/notes.pdf',
        },
      });

      console.log('  [seed] demo created: 1 course, 1 lesson, 1 exam (3 questions)');
    }
  }

  console.log('');
}

main()
  .catch((error) => {
    console.error('[seed] failed:', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
