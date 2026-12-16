/**
 * منطق المحفظة الأساسي — من غير أي كود واجهة.
 * مستخدم من الأكشنز ومن اختبارات الفلوس، عشان اللي بيتختبر هو نفس اللي بيشتغل.
 */

/**
 * قفل داخل العملية الواحدة: بيرتب الضغطتين ورا بعض، وده تحسين أداء بس.
 * الضمان الحقيقي في قاعدة البيانات:
 *   - تريجر wallet_entry_no_negative بيرفض أي حركة تخلي الرصيد أقل من صفر
 *   - فهرس WalletEntry_ref_unique بيمنع إيداع شحن أو استرجاع مكرر لنفس المرجع
 *   - updateMany بشرط الحالة هو اللي بيحجز الطلب/الكود مرة واحدة
 * لو الموقع اشتغل بأكتر من عملية على نفس قاعدة البيانات، القفل ده مش هيحمي،
 * والقاعدة هي اللي هتحمي.
 */
const locks = new Map();

function withUserLock(key, task) {
  const previous = locks.get(key) || Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.then(
    () => {},
    () => {}
  );
  locks.set(key, tail);
  // بنشيل المفتاح بعد آخر واحد، وبس لو لسه هو نفس القفل (مش قفل حد تاني)
  tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key);
  });
  return run;
}

/** للاختبارات بس: عدد المفاتيح المعلّقة في القفل. */
export function lockKeysForTests() {
  return locks.size;
}

export async function balanceOf(client, userId) {
  const result = await client.walletEntry.aggregate({ where: { userId }, _sum: { amount: true } });
  return result._sum.amount || 0;
}

/**
 * شراء حصة من الرصيد: الخصم + الملكية في معاملة واحدة.
 * بيرجع { ok: true } أو { ok: false, code }
 */
export async function purchaseLessonTx(client, { userId, lessonId }) {
  try {
    await withUserLock(`purchase:${userId}`, () => client.$transaction(async (tx) => {
      const lesson = await tx.lesson.findUnique({
        where: { id: lessonId },
        select: { id: true, title: true, price: true, courseId: true, isFree: true },
      });
      if (!lesson) throw new Error('NOT_FOUND');
      if (lesson.isFree) throw new Error('FREE');
      if (!lesson.price || lesson.price <= 0) throw new Error('NOT_FOR_SALE');

      const enrollment = await tx.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId: lesson.courseId } },
      });
      if (enrollment && (!enrollment.expiresAt || enrollment.expiresAt.getTime() > Date.now())) {
        throw new Error('ENROLLED');
      }

      const owned = await tx.lessonPurchase.findUnique({ where: { userId_lessonId: { userId, lessonId } } });
      if (owned) throw new Error('OWNED');

      const before = await tx.walletEntry.aggregate({ where: { userId }, _sum: { amount: true } });
      if ((before._sum.amount || 0) < lesson.price) throw new Error('INSUFFICIENT');

      await tx.lessonPurchase.create({ data: { userId, lessonId, amount: lesson.price } });
      await tx.walletEntry.create({
        data: {
          userId,
          amount: -lesson.price,
          kind: 'purchase',
          reason: `شراء حصة: ${lesson.title}`,
          refType: 'lesson',
          refId: lesson.id,
        },
      });

      const after = await tx.walletEntry.aggregate({ where: { userId }, _sum: { amount: true } });
      if ((after._sum.amount || 0) < 0) throw new Error('INSUFFICIENT');
    }));

    return { ok: true };
  } catch (error) {
    return { ok: false, code: error.message };
  }
}

/**
 * موافقة على طلب شحن: بتتغير حالته من pending لـ approved مرة واحدة،
 * والإيداع بيتعمل بس لو التغيير ده حصل. الموافقة مرتين = إيداع واحد.
 */
export async function approveTopupTx(client, { requestId, actorId }) {
  // قفل لكل طلب: ضغطتين على «موافقة» ما يعملوش معاملتين متزامنتين على SQLite
  return withUserLock(`topup:${requestId}`, () => client.$transaction(async (tx) => {
    const request = await tx.topupRequest.findUnique({ where: { id: requestId } });
    if (!request) return { ok: false, code: 'NOT_FOUND' };
    if (request.status !== 'pending') return { ok: false, code: 'ALREADY_REVIEWED', status: request.status };

    const claimed = await tx.topupRequest.updateMany({
      where: { id: requestId, status: 'pending' },
      data: { status: 'approved', reviewedBy: actorId, reviewedAt: new Date() },
    });

    if (claimed.count === 0) return { ok: false, code: 'ALREADY_REVIEWED' };

    await tx.walletEntry.create({
      data: {
        userId: request.userId,
        amount: request.amount,
        kind: 'topup',
        reason: `شحن رصيد — ${request.reference}`,
        refType: 'topup_request',
        refId: request.id,
        actorId,
      },
    });

    return { ok: true, amount: request.amount, userId: request.userId };
  }));
}
