/**
 * مطابقة المحفظة: مقارنة الأرصدة والحركات بمصادرها الأصلية،
 * عشان أي فرق يبان قبل ما يبقى مشكلة فلوس حقيقية.
 *
 * كل فحص بيرجّع عدد + قائمة الحالات اللي فيها فرق (بحد أقصى للعرض).
 */

const SAMPLE = 20;

/** فحص واحد: بياخد أرقام وصفوف ويرجّع حالة. */
function result(key, label, problems, { checked = null, hint = null } = {}) {
  return {
    key,
    label,
    checked,
    ok: problems.length === 0,
    count: problems.length,
    problems: problems.slice(0, SAMPLE),
    more: Math.max(0, problems.length - SAMPLE),
    hint,
  };
}

export async function reconcileWallet(prisma) {
  const [students, entries, topups, purchases, lessons] = await Promise.all([
    prisma.user.findMany({ where: { role: 'student' }, select: { id: true, name: true, phone: true } }),
    prisma.walletEntry.findMany({
      orderBy: { createdAt: 'asc' },
      select: { id: true, userId: true, amount: true, kind: true, refType: true, refId: true, reason: true, createdAt: true },
    }),
    prisma.topupRequest.findMany({ select: { id: true, userId: true, amount: true, status: true, reference: true } }),
    prisma.lessonPurchase.findMany({ select: { id: true, userId: true, lessonId: true, amount: true } }),
    prisma.lesson.findMany({ select: { id: true, title: true } }),
  ]);

  const lessonTitle = new Map(lessons.map((lesson) => [lesson.id, lesson.title]));
  const byUser = new Map();
  for (const entry of entries) {
    const row = byUser.get(entry.userId) || { balance: 0, count: 0, lowest: 0 };
    row.balance += entry.amount;
    row.count += 1;
    row.lowest = Math.min(row.lowest, row.balance);
    byUser.set(entry.userId, row);
  }

  const checks = [];

  // 1) رصيد سالب: ممنوع بقيد في القاعدة، لكن بنتأكد من الواقع
  const negative = students
    .map((student) => ({ student, row: byUser.get(student.id) }))
    .filter(({ row }) => row && row.lowest < 0)
    .map(({ student, row }) => `${student.name} (${student.phone}) — أقل رصيد ${row.lowest} ج.م`);
  checks.push(result('negative', 'أرصدة سالبة', negative, { checked: students.length, hint: 'الرصيد مينفعش ينزل تحت الصفر في أي لحظة.' }));

  // 2) طلب شحن مقبول من غير حركة إيداع، أو حركة إيداع من غير طلب
  const topupEntries = entries.filter((entry) => entry.kind === 'topup');
  const entryByRef = new Map(topupEntries.filter((entry) => entry.refId).map((entry) => [entry.refId, entry]));
  const approvedWithoutEntry = topups
    .filter((request) => request.status === 'approved' && !entryByRef.has(request.id))
    .map((request) => `طلب ${request.reference} بمبلغ ${request.amount} ج.م مقبول من غير حركة في المحفظة`);
  checks.push(result('topup_missing_entry', 'طلبات شحن مقبولة من غير إيداع', approvedWithoutEntry, { checked: topups.length }));

  const requestIds = new Set(topups.map((request) => request.id));
  const entryWithoutRequest = topupEntries
    .filter((entry) => entry.refType === 'topup_request' && entry.refId && !requestIds.has(entry.refId))
    .map((entry) => `حركة إيداع ${entry.amount} ج.م بمرجع مش موجود في طلبات الشحن`);
  checks.push(result('entry_missing_topup', 'إيداعات بمرجع مش موجود', entryWithoutRequest, { checked: topupEntries.length }));

  // 3) الشحن المقبول لازم يساوي مجموع الإيداعات لنفس الطلبات
  const approvedSum = topups.filter((request) => request.status === 'approved').reduce((sum, request) => sum + request.amount, 0);
  const topupEntrySum = topupEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const topupDiff = approvedSum - topupEntrySum;
  checks.push(result('topup_total', 'مجموع الشحن المقبول = مجموع الإيداعات', topupDiff === 0 ? [] : [`فرق ${topupDiff} ج.م (الطلبات ${approvedSum} · الإيداعات ${topupEntrySum})`], { checked: topups.length }));

  // 4) كل شراء حصة ليه حركة خصم، وكل خصم شراء ليه ملكية أو استرداد
  const purchaseEntries = entries.filter((entry) => entry.kind === 'purchase');
  const refundedRefs = new Set(entries.filter((entry) => entry.refType === 'refund_of').map((entry) => entry.refId));
  const purchaseEntryKeys = new Set(purchaseEntries.map((entry) => `${entry.userId}:${entry.refId}`));

  const purchaseWithoutEntry = purchases
    .filter((purchase) => !purchaseEntryKeys.has(`${purchase.userId}:${purchase.lessonId}`))
    .map((purchase) => `${lessonTitle.get(purchase.lessonId) || purchase.lessonId} — ملكية بلا خصم (${purchase.amount} ج.م)`);
  checks.push(result('purchase_missing_entry', 'حصص مملوكة من غير خصم في المحفظة', purchaseWithoutEntry, { checked: purchases.length }));

  const ownedKeys = new Set(purchases.map((purchase) => `${purchase.userId}:${purchase.lessonId}`));
  const entryWithoutOwnership = purchaseEntries
    .filter((entry) => entry.refType === 'lesson' && entry.refId)
    .filter((entry) => !ownedKeys.has(`${entry.userId}:${entry.refId}`) && !refundedRefs.has(entry.id))
    .map((entry) => `خصم ${-entry.amount} ج.م على «${lessonTitle.get(entry.refId) || entry.refId}» بلا ملكية ولا استرداد`);
  checks.push(result('entry_missing_ownership', 'خصومات بلا ملكية ولا استرداد', entryWithoutOwnership, { checked: purchaseEntries.length }));

  // 5) الاسترداد لازم يشاور على حركة شراء موجودة، ومايتكررش
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  const refunds = entries.filter((entry) => entry.kind === 'refund');
  const badRefunds = [];
  const seen = new Set();
  for (const refund of refunds) {
    const target = entryById.get(refund.refId);
    if (!target || target.kind !== 'purchase') badRefunds.push(`استرداد ${refund.amount} ج.م بيشاور على حركة مش شراء`);
    else if (refund.amount !== -target.amount) badRefunds.push(`استرداد ${refund.amount} ج.م مختلف عن قيمة الشراء ${-target.amount} ج.م`);
    if (seen.has(refund.refId)) badRefunds.push('استرداد مكرر لنفس الحركة');
    seen.add(refund.refId);
  }
  checks.push(result('refunds', 'الاستردادات سليمة', badRefunds, { checked: refunds.length }));

  // 6) إجماليات للمراجعة السريعة
  const totals = {
    students: students.length,
    entries: entries.length,
    balance: entries.reduce((sum, entry) => sum + entry.amount, 0),
    topupApproved: approvedSum,
    topupEntries: topupEntrySum,
    purchases: purchaseEntries.reduce((sum, entry) => sum + entry.amount, 0),
    refunds: refunds.reduce((sum, entry) => sum + entry.amount, 0),
    // الإيداع والخصم اليدوي نوعين منفصلين دلوقتي، والرقم ده بيجمعهم
    adminCredits: entries
      .filter((entry) => entry.kind === 'admin_credit' || entry.kind === 'admin_debit')
      .reduce((sum, entry) => sum + entry.amount, 0),
  };

  return { checks, totals, ok: checks.every((check) => check.ok) };
}
