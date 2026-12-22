'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireAdmin, hashPassword } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { logError } from '@/lib/error-log';
import { parseStudentCsv } from '@/lib/students-import';
import { generateCode } from '@/lib/codes';

/** الحد الأقصى في المرة الواحدة — أكبر من كده الملف بيتقسم. */
const MAX_ROWS = 1000;

/**
 * كلمة سر مؤقتة للطالب — بتظهر مرة واحدة في نتيجة الاستيراد.
 * من نفس مولّد الأكواد التشفيري بتاع المنصة: 10 حروف من أبجدية
 * من غير 0/O/1/I/L عشان تتنقل على واتساب من غير لبس.
 */
function tempPassword() {
  return generateCode(10);
}

async function readCsv(formData) {
  const file = formData.get('file');
  if (file && typeof file === 'object' && typeof file.text === 'function' && file.size > 0) {
    if (file.size > 512 * 1024) return { error: 'الملف كبير — الحد نصف ميجا.' };
    return { text: await file.text() };
  }
  const pasted = String(formData.get('csv') || '');
  if (!pasted.trim()) return { error: 'ارفع ملف CSV أو الصق المحتوى.' };
  // نفس حد الملف على النص الملصوق، وإلا اللصق بيبقى باب تجاوز
  if (pasted.length > 512 * 1024) return { error: 'النص الملصوق كبير — الحد نصف ميجا.' };
  return { text: pasted };
}

/** المراجعة: بتحوّل الملف لصفوف وتقول السليم والغلط والمكرر قبل أي كتابة. */
export async function previewStudentsImport(prevState, formData) {
  await requireAdmin();
  const { text, error } = await readCsv(formData);
  if (error) return { error };

  const parsed = parseStudentCsv(text);
  if (parsed.error) return { error: parsed.error };

  const valid = parsed.rows.filter((row) => row.ok);
  const phones = valid.map((row) => row.phone);
  const emails = valid.map((row) => row.email).filter(Boolean);

  const existing = phones.length || emails.length
    ? await prisma.user.findMany({
      where: { OR: [...(phones.length ? [{ phone: { in: phones } }] : []), ...(emails.length ? [{ email: { in: emails } }] : [])] },
      select: { phone: true, email: true },
    })
    : [];
  const takenPhones = new Set(existing.map((row) => row.phone));
  const takenEmails = new Set(existing.map((row) => row.email).filter(Boolean));

  const rows = parsed.rows.map((row) => ({
    ...row,
    duplicatePhone: row.ok && takenPhones.has(row.phone),
    duplicateEmail: row.ok && Boolean(row.email) && takenEmails.has(row.email),
  }));

  return {
    csv: text,
    rows,
    summary: {
      total: rows.length,
      ready: rows.filter((row) => row.ok && !row.duplicatePhone && !row.duplicateEmail).length,
      invalid: rows.filter((row) => !row.ok).length,
      duplicates: rows.filter((row) => row.duplicatePhone || row.duplicateEmail).length,
    },
  };
}

/**
 * التنفيذ: الحسابات كلها بتتعمل في ترنزاكشن واحد.
 * لو أي صف وقع لأي سبب مش متوقع، الترنزاكشن بيرجع لورا ومفيش ولا حساب بيتعمل —
 * عشان مابقاش سايب للأدمن نص دفعة وكلمات سر مش عارف تخص مين.
 */
export async function commitStudentsImport(prevState, formData) {
  const admin = await requireAdmin();
  const text = String(formData.get('csv') || '');
  if (text.length > 512 * 1024) return { error: 'النص كبير — الحد نصف ميجا.' };
  const parsed = parseStudentCsv(text);
  if (parsed.error) return { error: parsed.error };

  const invalid = parsed.rows
    .filter((row) => !row.ok)
    .map((row) => ({ line: row.line, name: row.name, phone: row.phone, problems: row.problems }));
  const valid = parsed.rows.filter((row) => row.ok);

  if (!valid.length) {
    return { error: 'مفيش صف سليم في الملف — صلّح اللي في المراجعة الأول.', invalid, created: [], skipped: [] };
  }
  if (valid.length > MAX_ROWS) {
    return { error: `الحد الأقصى ${MAX_ROWS} طالب في المرة. قسم الملف وجرّب تاني.`, invalid };
  }

  // الهاش بره الترنزاكشن: bcrypt بطيء، ومش عايزين نشغل القاعدة طول الوقت ده.
  // وبنهش الصفوف الجديدة بس: المكرر بيتشال قبل bcrypt مش بعده
  const seenPhones = new Set();
  const seenEmails = new Set();
  const prepared = [];
  const skipped = [];
  for (const row of valid) {
    if (seenPhones.has(row.phone) || (row.email && seenEmails.has(row.email))) {
      skipped.push({ line: row.line, name: row.name, phone: row.phone, reason: 'مكرر جوه الملف' });
      continue;
    }
    seenPhones.add(row.phone);
    if (row.email) seenEmails.add(row.email);
    const password = tempPassword();
    prepared.push({ row, password, passwordHash: await hashPassword(password) });
  }

  let created = [];
  try {
    created = await prisma.$transaction(async (tx) => {
      const phones = prepared.map((item) => item.row.phone);
      const emails = prepared.map((item) => item.row.email).filter(Boolean);
      const existing = await tx.user.findMany({
        where: { OR: [...(phones.length ? [{ phone: { in: phones } }] : []), ...(emails.length ? [{ email: { in: emails } }] : [])] },
        select: { phone: true, email: true },
      });
      const takenPhones = new Set(existing.map((row) => row.phone));
      const takenEmails = new Set(existing.map((row) => row.email).filter(Boolean));

      const out = [];
      for (const item of prepared) {
        const { row } = item;
        if (takenPhones.has(row.phone)) {
          skipped.push({ line: row.line, name: row.name, phone: row.phone, reason: 'الرقم مسجل بالفعل' });
          continue;
        }
        if (row.email && takenEmails.has(row.email)) {
          skipped.push({ line: row.line, name: row.name, phone: row.phone, reason: 'البريد مستخدم لحساب تاني' });
          continue;
        }

        await tx.user.create({
          data: {
            name: row.name,
            phone: row.phone,
            guardianPhone: row.guardian,
            grade: row.grade,
            email: row.email,
            role: 'student',
            passwordHash: item.passwordHash,
            isActive: true,
          },
        });

        takenPhones.add(row.phone);
        if (row.email) takenEmails.add(row.email);
        out.push({ line: row.line, name: row.name, phone: row.phone, password: item.password });
      }
      return out;
    }, { timeout: 120000 });
  } catch (error) {
    skipped.length = 0;
    logError({ scope: 'students.import', message: error.message, detail: error.stack, userId: admin.id });
    return {
      error: 'الاستيراد اتلغى: حصل خطأ وأنا بكتب في قاعدة البيانات، فمفيش ولا حساب اتعمل. جرّب تاني، ولو اتكرر بص على سجل الأخطاء.',
      invalid,
    };
  }

  await audit({
    actor: admin,
    action: 'students.import_csv',
    targetType: 'student_list',
    meta: `اتعمل ${created.length} · اتخطى ${skipped.length} · غلط ${invalid.length}`,
  });

  revalidatePath('/admin/students');
  return { created, skipped, invalid };
}
