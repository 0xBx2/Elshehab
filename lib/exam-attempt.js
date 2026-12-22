/**
 * منطق المحاولات الامتحانية بدون أي حاجة خاصة بـNext، عشان يتختبر مباشرة:
 * - startAttemptTx: الحد الأقصى للمحاولات + محاولة مفتوحة واحدة، في معاملة واحدة.
 * - claimSubmission: حجز التسليم ذريًا + فرض وقت الامتحان من السيرفر.
 */

const GRACE_MS = 60 * 1000; // دقيقة سماح لفرق الساعة/الشبكة

export async function startAttemptTx(prisma, { examId, userId, maxAttempts, durationMinutes }) {
  return prisma.$transaction(async (tx) => {
    const open = await tx.attempt.findFirst({
      where: { examId, userId, status: 'open' },
      orderBy: { startedAt: 'desc' },
    });
    if (open) {
      const endsAt = open.startedAt.getTime() + durationMinutes * 60 * 1000;
      if (Date.now() < endsAt + GRACE_MS) return { attempt: open, reused: true };
      await tx.attempt.update({
        where: { id: open.id },
        data: { status: 'submitted', submittedAt: new Date(), score: 0, answers: '{}' },
      });
    }

    const submitted = await tx.attempt.count({ where: { examId, userId, status: 'submitted' } });
    if (submitted >= maxAttempts) {
      const error = new Error('LIMIT');
      error.code = 'LIMIT';
      throw error;
    }

    const attempt = await tx.attempt.create({ data: { examId, userId, status: 'open', total: 0 } });
    return { attempt, reused: false };
  });
}

/**
 * حجز التسليم: أول استدعاء بس هو اللي بيغيّر الحالة.
 * بيرجع { status: 'ok' | 'late' | 'already' }.
 */
export async function claimSubmission(prisma, { attemptId, userId, now = Date.now() }) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: { id: true, userId: true, status: true, startedAt: true, exam: { select: { durationMinutes: true } } },
  });
  if (!attempt || attempt.userId !== userId) return { status: 'missing' };
  if (attempt.status !== 'open') return { status: 'already' };

  const endsAt = attempt.startedAt.getTime() + attempt.exam.durationMinutes * 60 * 1000;
  const late = now > endsAt + GRACE_MS;

  const claimed = await prisma.attempt.updateMany({
    where: { id: attempt.id, userId, status: 'open' },
    data: { status: 'submitted', submittedAt: new Date(now) },
  });
  if (claimed.count === 0) return { status: 'already' };

  if (late) {
    await prisma.attempt.update({ where: { id: attempt.id }, data: { answers: '{}', score: 0, total: 0 } });
    return { status: 'late' };
  }
  return { status: 'ok' };
}
