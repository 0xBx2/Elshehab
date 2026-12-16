'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { rateLimit } from '@/lib/ratelimit';
import { emailGate } from '@/lib/verify-gate';

/** تفعيل كود اشتراك. */
export async function redeemCode(prevState, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fredeem');

  const raw = String(formData.get('code') || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

  const blocked = await emailGate(user);
  if (blocked) return { error: blocked };

  if (!raw) return { error: 'اكتب الكود الأول.' };

  const limit = rateLimit(`redeem:${user.id}`, 12, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير. استنى شوية وجرّب تاني.' };

  const code = await prisma.code.findUnique({ where: { code: raw }, include: { course: true } });

  if (!code) return { error: 'الكود ده مش موجود. راجع الكود اللي وصلك من الأستاذ.' };
  if (!code.isActive) return { error: 'الكود ده متوقف. كلّم الأستاذ.' };
  if (code.expiresAt && code.expiresAt.getTime() < Date.now()) return { error: 'الكود ده انتهت صلاحيته.' };
  if (code.uses >= code.maxUses) return { error: 'الكود ده اتستخدم خلاص.' };

  const existing = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: code.courseId } },
  });

  const stillActive = existing && (!existing.expiresAt || existing.expiresAt.getTime() > Date.now());
  if (stillActive) {
    return { error: `أنت مشترك بالفعل في «${code.course.title}».` };
  }

  const expiresAt = code.durationDays ? new Date(Date.now() + code.durationDays * 24 * 60 * 60 * 1000) : null;

  // بنزوّد العدّاد بشرط إنه لسه فيه استخدامات، عشان كودين يتفعّلوا في نفس اللحظة ما يعدّوش الحد
  const claimed = await prisma.code.updateMany({
    where: { id: code.id, isActive: true, uses: { lt: code.maxUses } },
    data: { uses: { increment: 1 } },
  });

  if (claimed.count === 0) return { error: 'الكود ده اتستخدم خلاص.' };

  await prisma.$transaction([
    prisma.enrollment.upsert({
      where: { userId_courseId: { userId: user.id, courseId: code.courseId } },
      update: { expiresAt, source: 'code', codeId: code.id, createdAt: new Date() },
      create: {
        userId: user.id,
        courseId: code.courseId,
        source: 'code',
        codeId: code.id,
        expiresAt,
      },
    }),
    prisma.redemption.create({
      data: { codeId: code.id, userId: user.id, courseId: code.courseId },
    }),
  ]);

  revalidatePath('/dashboard');
  revalidatePath(`/courses/${code.courseId}`);
  revalidatePath('/courses');

  redirect(`/courses/${code.courseId}?activated=1`);
}
