/** هل الحصة/الواجب ظاهر للطلاب دلوقتي؟ (منشور ووقت النشر المجدول عدّى) */
export function isLive(row, now = new Date()) {
  if (!row) return false;
  if (row.isPublished === false) return false;
  if (!row.publishAt) return true;
  return new Date(row.publishAt).getTime() <= now.getTime();
}

/** نفس الشرط كفلتر Prisma للحصص. */
export function liveLessonWhere(now = new Date()) {
  return { OR: [{ publishAt: null }, { publishAt: { lte: now } }] };
}

/** نفس الشرط كفلتر Prisma للواجبات. */
export function liveAssignmentWhere(now = new Date()) {
  return { isPublished: true, OR: [{ publishAt: null }, { publishAt: { lte: now } }] };
}
