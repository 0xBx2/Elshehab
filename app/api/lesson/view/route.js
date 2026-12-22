import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { lessonAccess } from '@/lib/access';
import { emailGate } from '@/lib/verify-gate';

export const dynamic = 'force-dynamic';

/** تسجيل موضع الوقوف ووقت المشاهدة — للطالب صاحب الوصول بس. */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });

  let body = null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const lessonId = String(body?.lessonId || '');
  const position = Math.max(0, Math.min(60 * 60 * 12, Number(body?.position) || 0));
  const watched = Math.max(0, Math.min(60 * 60 * 12, Number(body?.watched) || 0));
  const duration = Math.max(0, Math.min(60 * 60 * 12, Number(body?.duration) || 0));
  const finished = Boolean(body?.finished);
  if (!lessonId) return NextResponse.json({ ok: false }, { status: 400 });

  const blocked = await emailGate(user);
  if (blocked) return NextResponse.json({ ok: false, error: blocked }, { status: 403 });

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, courseId: true, isFree: true, publishAt: true, course: { select: { isPublished: true } } },
  });
  if (!lesson) return NextResponse.json({ ok: false }, { status: 404 });

  // نفس قاعدة الوصول الموحّدة: اشتراك أو حصة مجانية أو شراء فردي
  const access = await lessonAccess(user, lesson);
  if (!access.allowed) return NextResponse.json({ ok: false }, { status: 403 });

  await prisma.lessonView.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    create: {
      userId: user.id,
      lessonId,
      opens: 0,
      lastPosition: position,
      watchSeconds: watched,
      durationSeconds: duration,
      finished,
    },
    update: {
      lastPosition: position,
      watchSeconds: watched,
      lastAt: new Date(),
      ...(duration ? { durationSeconds: duration } : {}),
      ...(finished ? { finished: true } : {}),
    },
  });

  return NextResponse.json({ ok: true });
}
