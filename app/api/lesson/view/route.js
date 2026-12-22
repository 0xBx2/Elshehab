import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { lessonAccess } from '@/lib/access';
import { emailGate } from '@/lib/verify-gate';
import { rateLimit } from '@/lib/ratelimit';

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

  const limit = rateLimit(`lesson-view:${user.id}`, 240, 60 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ ok: false }, { status: 429 });

  const clampInt = (value) => {
    const number = Math.floor(Number(value));
    if (!Number.isFinite(number) || number < 0) return 0;
    return Math.min(60 * 60 * 12, number);
  };
  const lessonId = String(body?.lessonId || '');
  const position = clampInt(body?.position);
  const watched = clampInt(body?.watched);
  const duration = clampInt(body?.duration);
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

  // وقت المشاهدة تراكمي: القيمة الجديدة بتتحسب على الأعلى، مش بتستبدله
  const previous = await prisma.lessonView.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    select: { watchSeconds: true, finished: true },
  });
  const watchedTotal = Math.max(previous?.watchSeconds || 0, watched);
  // «خلصت الحصة» بيتقبل بس لو اتشاف جزء معقول منها (أو كانت خلصت قبل كده)
  const claimFinished = Boolean(previous?.finished) || (finished && watchedTotal >= 30);

  await prisma.lessonView.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    create: {
      userId: user.id,
      lessonId,
      opens: 0,
      lastPosition: position,
      watchSeconds: watchedTotal,
      durationSeconds: duration,
      finished: claimFinished,
    },
    update: {
      lastPosition: position,
      watchSeconds: watchedTotal,
      lastAt: new Date(),
      ...(duration ? { durationSeconds: duration } : {}),
      ...(claimFinished ? { finished: true } : {}),
    },
  });

  return NextResponse.json({ ok: true });
}
