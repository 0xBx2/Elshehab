/** امتحان ظاهر للطلاب: منشور، ووقت النشر المجدول (لو موجود) عدّى. */
export function isExamLive(exam, now = new Date()) {
  if (!exam || !exam.isPublished) return false;
  if (!exam.publishAt) return true;
  return new Date(exam.publishAt).getTime() <= now.getTime();
}

/** نفس الشرط كفلتر Prisma، عشان القوايم ماتجيبش امتحان لسه ماتنشرش. */
export function liveExamWhere(now = new Date()) {
  return { isPublished: true, OR: [{ publishAt: null }, { publishAt: { lte: now } }] };
}
