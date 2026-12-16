import { GRADES } from './format';

/**
 * نطاق الصف: الطالب بيشوف دروس صفه بس.
 * الأدمن (والأستاذ) بيشوف كل حاجة، وولي الأمر بيشوف حساب ابنه زي ما هو.
 */
export function scopeGrade(user) {
  if (!user || user.role !== 'student') return null;
  const grade = String(user.grade || '');
  return GRADES.some((row) => row.value === grade) ? grade : null;
}
