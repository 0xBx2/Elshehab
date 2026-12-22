/**
 * منطق تصريف الكود على حصة، من غير أي حاجة خاصة بـNext، عشان يتختبر مباشرة.
 * بيتنادى من lib/actions/codes.js جوّه معاملة، وبيرمي أكواد أخطاء زي ما هي:
 *   INVALID · USED · YEAR · OTHER · QUOTA · OWNED
 */
export async function redeemLessonWithCode(tx, { codeId, user, lessonId }) {
  const code = await tx.code.findUnique({ where: { id: codeId } });
  if (!code || (code.scope !== 'year' && code.scope !== 'quota')) throw new Error('INVALID');

  const lesson = await tx.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, title: true, courseId: true, course: { select: { grade: true } } },
  });
  if (!lesson) throw new Error('INVALID');

  if (code.scope === 'year' && code.usedAt) throw new Error('USED');
  if (!code.isActive) throw new Error('INVALID');
  if (code.year !== user.grade || lesson.course.grade !== code.year) throw new Error('YEAR');

  if (code.scope === 'quota' && code.usedByUserId && code.usedByUserId !== user.id) throw new Error('OTHER');

  // الحصة المفتوحة بالفعل بتترفض قبل ما نلمس الكوتة، عشان مفيش حصة تتصرف على الفاضي
  const already = await tx.lessonPurchase.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
  });
  if (already) throw new Error('OWNED');

  if (code.scope === 'quota' && (!code.lessonQuota || code.quotaUsed >= code.lessonQuota)) throw new Error('QUOTA');

  if (code.scope === 'quota') {
    // حجز ذرّي: الشرط جوّه التحديث، فمفيش تصريف مزدوج لو الطالب داس مرتين
    const claimed = await tx.code.updateMany({
      where: {
        id: code.id,
        isActive: true,
        quotaUsed: { lt: code.lessonQuota },
        OR: [{ usedByUserId: null }, { usedByUserId: user.id }],
      },
      data: { quotaUsed: { increment: 1 }, usedByUserId: user.id, usedOnLessonId: lesson.id, usedAt: new Date() },
    });
    if (claimed.count === 0) throw new Error('QUOTA');
  } else {
    const claimed = await tx.code.updateMany({
      where: { id: code.id, usedAt: null },
      data: { usedAt: new Date(), usedByUserId: user.id, usedOnLessonId: lesson.id, uses: { increment: 1 } },
    });
    if (claimed.count === 0) throw new Error('USED');
  }

  await tx.lessonPurchase.create({ data: { userId: user.id, lessonId: lesson.id, amount: 0 } });
  await tx.redemption.create({ data: { codeId: code.id, userId: user.id, courseId: lesson.courseId } });

  return { lesson, code };
}
