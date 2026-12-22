'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { emailGate } from '@/lib/verify-gate';
import { audit } from '@/lib/audit';
import { normalizeCodeInput } from '@/lib/format';
import { clientIpFrom } from '@/lib/ip';
import { redeemLessonWithCode } from '@/lib/codes-redeem';

/**
 * الخطوة الأولى: الطالب بيكتب الكود، فبنوريه الكود بيخص أنهي سنة
 * والحصص اللي يقدر يفتحها بيها، ويأكد قبل ما يتصرف الكود.
 */
export async function checkCode(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fredeem');

  const blocked = await emailGate(user);
  if (blocked) return { error: blocked };

  const raw = normalizeCodeInput(formData.get('code'));
  if (!raw) return { error: 'اكتب الكود الأول.' };

  const limit = rateLimit(`redeem:${user.id}`, 8, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير. استنى شوية وجرّب تاني.' };

  // حد لكل IP كمان: الحساب الواحد مش الطريق الوحيد للتخمين
  const h = await headers();
  const ip = clientIpFrom((name) => h.get(name));
  if (ip) {
    const ipLimit = rateLimit(`redeem-ip:${ip}`, 100, 60 * 60 * 1000);
    if (!ipLimit.ok) return { error: 'محاولات كتير من الشبكة دي. استنى شوية.' };
  }

  // بحث مباشر، ولو مفيش بنقارن من غير شرطات (الأكواد القديمة كانت فيها شرطات)
  // بحث مباشر على الفهرس الفريد. الأكواد القديمة كانت متخزنة بشرطات،
  // فبنجرّب الصيغ المعتادة بدل ما نسحب آلاف الصفوف ونقارنهم في الذاكرة.
  const variants = new Set([raw]);
  const groups = raw.match(/.{1,4}/g) || [];
  if (groups.length > 1) variants.add(groups.join('-'));
  variants.add(raw.toLowerCase());
  let code = null;
  for (const candidate of variants) {
    code = await prisma.code.findUnique({ where: { code: candidate } });
    if (code) break;
  }
  if (!code) {
    // الأكواد القديمة متخزنة بشرطات أو حروف صغيرة. المقارنة بتحصل جوّه القاعدة
    // على القيمة المنضّفة وترجّع صف واحد، مش سحب آلاف الصفوف للذاكرة.
    const rows = await prisma.$queryRaw`
      SELECT id FROM Code
      WHERE UPPER(REPLACE(REPLACE(code, '-', ''), ' ', '')) = ${raw}
      LIMIT 1
    `;
    if (rows.length) code = await prisma.code.findUnique({ where: { id: rows[0].id } });
  }

  if (!code) {
    await audit({ actor: user, action: 'code.redeem_failed', targetType: 'code', targetId: raw, meta: 'كود مش موجود' });
    return { error: 'الكود ده مش موجود. راجع الكود اللي وصلك من الأستاذ.' };
  }
  if (!code.isActive) return { error: 'الكود ده متوقف. كلّم الأستاذ.' };
  if (code.expiresAt && code.expiresAt.getTime() < Date.now()) return { error: 'الكود ده انتهت صلاحيته.' };

  // دور الطالب بيتحقق قبل أي نوع كود، وإلا حساب ولي أمر أو أدمن يوصل لمسار الكود القديم
  if (user.role !== 'student') return { error: 'الأكواد دي للطلاب بس.' };

  // الأكواد القديمة (على درس كامل) بتتفعّل على طول زي ما كانت
  if (code.scope !== 'year' && code.scope !== 'quota') {
    return redeemLegacyCourse(user, code);
  }

  // كود كوتة: بيتستخدم أكتر من مرة، بس لنفس الطالب ولحد عدد الحصص
  const quota = code.scope === 'quota' ? Number(code.lessonQuota || 0) : 0;
  if (code.scope === 'quota') {
    if (!quota) return { error: 'الكود ده ناقص بيانات. كلّم الأستاذ.' };
    if (code.usedByUserId && code.usedByUserId !== user.id) {
      return { error: 'الكود ده بيتصرف على حساب واحد بس.' };
    }
    if (code.quotaUsed >= quota) {
      return { error: `الكود ده خلص — كل حصصه (${quota}) اتفعلت على حسابك.` };
    }
  } else if (code.usedAt || code.uses >= code.maxUses) {
    return { error: 'الكود ده اتستخدم خلاص.' };
  }
  if (!user.grade || user.grade !== code.year) {
    await audit({
      actor: user,
      action: 'code.redeem_failed',
      targetType: 'code',
      targetId: code.id,
      meta: `سنة مختلفة: ${user.grade || 'بدون'} مقابل ${code.year}`,
    });
    return { error: 'الكود ده لسنة دراسية تانية، مش بتاعت صفك.' };
  }

  const owned = await prisma.lessonPurchase.findMany({ where: { userId: user.id }, select: { lessonId: true } });
  const ownedIds = new Set(owned.map((row) => row.lessonId));

  const lessons = await prisma.lesson.findMany({
    where: {
      course: { isPublished: true, grade: code.year },
      isFree: false,
      price: { gt: 0 },
    },
    orderBy: [{ course: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    select: { id: true, title: true, price: true, course: { select: { id: true, title: true } } },
  });

  const available = lessons.filter((lesson) => !ownedIds.has(lesson.id));
  if (!available.length) return { error: 'مفيش حصص متاحة تفتحها بالكود في صفك دلوقتي.' };

  const remaining = code.scope === 'quota' ? Math.max(0, quota - code.quotaUsed) : 1;

  return {
    ok:
      code.scope === 'quota'
        ? `الكود سليم — بيفتح ${quota} حصص، فاضل لك ${remaining}. اختار الحصة اللي تحب تفتحها.`
        : 'الكود سليم. اختار الحصة اللي تحب تفتحها — الكود بيتصرف مرة واحدة بس.',
    codeId: code.id,
    codeYear: code.year,
    remaining,
    quota: code.scope === 'quota' ? quota : null,
    lessons: available.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      price: lesson.price,
      courseTitle: lesson.course.title,
    })),
  };
}

/** الخطوة التانية: الطالب اختار الحصة، بنصرف الكود ونفتح الحصة في معاملة واحدة. */
export async function redeemForLesson(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fredeem');

  if (user.role !== 'student') return { error: 'الأكواد دي للطلاب بس.' };

  const blocked = await emailGate(user);
  if (blocked) return { error: blocked };

  const limit = rateLimit(`redeem-use:${user.id}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير. استنى شوية وجرب تاني.' };

  const codeId = String(formData.get('codeId') || '');
  const lessonId = String(formData.get('lessonId') || '');
  if (!codeId || !lessonId) return { error: 'اختار الحصة الأول.' };

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, title: true, price: true, courseId: true, course: { select: { grade: true, title: true } } },
  });
  if (!lesson) return { error: 'الحصة مش موجودة.' };

  try {
    await prisma.$transaction(async (tx) => {
      await redeemLessonWithCode(tx, { codeId, user, lessonId });
    });
  } catch (error) {
    const map = {
      USED: 'الكود ده اتصرف خلاص. لو حصل غلط كلّم الأستاذ.',
      YEAR: 'الحصة دي مش من سنة الكود.',
      OWNED: 'الحصة دي مفتوحة عندك بالفعل — مفيش حصة اتصرفت من الكود.',
      QUOTA: 'كوتة الكود خلصت. كلّم الأستاذ تجدد.',
      OTHER: 'الكود ده بيتصرف على حساب واحد بس.',
      INVALID: 'الكود مش صالح.',
    };
    return { error: map[error.message] || 'حصلت مشكلة. جرّب تاني.' };
  }

  await audit({
    actor: user,
    action: 'code.redeem',
    targetType: 'lesson',
    targetId: lesson.id,
    meta: `كود سنة ${user.grade} — ${lesson.title}`,
  });

  revalidatePath('/dashboard');
  revalidatePath('/courses');
  revalidatePath(`/courses/${lesson.courseId}`);
  redirect(`/courses/${lesson.courseId}/lessons/${lesson.id}?activated=1`);
}

/** الأكواد القديمة اللي كانت على درس كامل — لسه بتشتغل بنفس منطقها. */
async function redeemLegacyCourse(user, code) {
  if (code.uses >= code.maxUses) return { error: 'الكود ده اتستخدم خلاص.' };
  if (!code.courseId) return { error: 'الكود ده مش مربوط بحاجة. كلّم الأستاذ.' };

  const course = await prisma.course.findUnique({ where: { id: code.courseId }, select: { id: true, title: true } });
  if (!course) return { error: 'الدرس اللي الكود بيفتحه مش موجود.' };

  const existing = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
  });
  const stillActive = existing && (!existing.expiresAt || existing.expiresAt.getTime() > Date.now());
  if (stillActive) return { error: `أنت مشترك بالفعل في «${course.title}».` };

  const expiresAt = code.durationDays ? new Date(Date.now() + code.durationDays * 24 * 60 * 60 * 1000) : null;

  // حجز الكود + العضوية + سجل الاسترداد في معاملة واحدة:
  // لو أي خطوة فشلت، الكود مايتصرفش والطالب مايخسرش فلوسه
  let claimed = false;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.code.updateMany({
      where: { id: code.id, isActive: true, uses: { lt: code.maxUses } },
      data: { uses: { increment: 1 }, usedAt: new Date(), usedByUserId: user.id },
    });
    if (updated.count === 0) throw new Error('USED');

    await tx.enrollment.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      update: { expiresAt, source: 'code', codeId: code.id, createdAt: new Date() },
      create: { userId: user.id, courseId: course.id, source: 'code', codeId: code.id, expiresAt },
    });
    await tx.redemption.create({ data: { codeId: code.id, userId: user.id, courseId: course.id } });
    claimed = true;
  }).catch((error) => {
    if (error.message === 'USED') return;
    throw error;
  });

  if (!claimed) return { error: 'الكود ده اتستخدم خلاص.' };

  revalidatePath('/dashboard');
  revalidatePath(`/courses/${course.id}`);
  redirect(`/courses/${course.id}?activated=1`);
}

/** القديم: مستخدم في الفورم المختصر في لوحة الطالب. */
export async function redeemCode(prevState, formData) {
  const result = await checkCode(prevState, formData);
  return result;
}
