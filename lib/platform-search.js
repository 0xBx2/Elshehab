/**
 * بحث شامل في المنصة: الكورسات والحصص والامتحانات (المتاح للطالب) + أدوات المعمل.
 * بيرجّع نتائج مجمّعة بالنوع، وكل نتيجة ليها رابطها.
 */

import { prisma } from '@/lib/db';
import { searchLab } from '@/lib/lab/search';

const COURSE_LIMIT = 6;
const LESSON_LIMIT = 8;
const EXAM_LIMIT = 6;
const LAB_LIMIT = 6;

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u0652]/g, '')
    .trim();
}

function score(haystack, words, titleBoost = 0) {
  const text = normalize(haystack);
  let total = 0;
  for (const word of words) {
    if (!text.includes(word)) continue;
    total += word.length > 2 ? 2 : 1;
  }
  if (total && titleBoost) total += titleBoost;
  return total;
}

export async function searchPlatform(rawQuery) {
  const query = normalize(rawQuery);
  const words = query.split(/\s+/).filter((word) => word.length > 1 || /[0-9]/.test(word));
  if (!words.length) {
    return { query: String(rawQuery || '').trim(), empty: true, groups: [], total: 0 };
  }

  const [courses, lessons, exams, assignments] = await Promise.all([
    prisma.course.findMany({
      where: { isPublished: true },
      select: { id: true, title: true, subtitle: true, description: true, grade: true },
      take: 200,
    }),
    prisma.lesson.findMany({
      where: { course: { isPublished: true } },
      select: { id: true, title: true, summary: true, courseId: true, course: { select: { title: true } } },
      take: 400,
    }),
    prisma.exam.findMany({
      where: { isPublished: true, course: { isPublished: true } },
      select: { id: true, title: true, description: true, courseId: true, course: { select: { title: true } } },
      take: 200,
    }),
    prisma.assignment.findMany({
      where: { isPublished: true, course: { isPublished: true } },
      select: { id: true, title: true, description: true, dueAt: true, course: { select: { title: true } } },
      take: 200,
    }),
  ]);

  const courseHits = courses
    .map((course) => ({
      course,
      points: score(`${course.title} ${course.subtitle || ''} ${course.description || ''}`, words) + score(course.title, words, 3),
    }))
    .filter((hit) => hit.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, COURSE_LIMIT)
    .map(({ course }) => ({
      id: `course-${course.id}`,
      title: course.title,
      subtitle: course.subtitle || (course.grade ? `الصف ${course.grade}` : ''),
      href: `/courses/${course.id}`,
    }));

  const lessonHits = lessons
    .map((lesson) => ({
      lesson,
      points: score(`${lesson.title} ${lesson.summary || ''}`, words) + score(lesson.title, words, 3),
    }))
    .filter((hit) => hit.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, LESSON_LIMIT)
    .map(({ lesson }) => ({
      id: `lesson-${lesson.id}`,
      title: lesson.title,
      subtitle: lesson.course?.title || '',
      href: `/courses/${lesson.courseId}/lessons/${lesson.id}`,
    }));

  const examHits = exams
    .map((exam) => ({
      exam,
      points: score(`${exam.title} ${exam.description || ''}`, words) + score(exam.title, words, 3),
    }))
    .filter((hit) => hit.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, EXAM_LIMIT)
    .map(({ exam }) => ({
      id: `exam-${exam.id}`,
      title: exam.title,
      subtitle: exam.course?.title || '',
      href: `/exams/${exam.id}`,
    }));

  const assignmentHits = assignments
    .map((assignment) => ({
      assignment,
      points: score(`${assignment.title} ${assignment.description || ''}`, words) + score(assignment.title, words, 3),
    }))
    .filter((hit) => hit.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 6)
    .map(({ assignment }) => ({
      id: `assignment-${assignment.id}`,
      title: assignment.title,
      subtitle: assignment.course?.title || '',
      href: '/homework',
    }));

  // روابط حساب الطالب: كلمات زي «رصيد» أو «شحن» بتوصل لصفحة المحفظة على طول
  const ACCOUNT_LINKS = [
    { id: 'account-wallet', title: 'محفظتي ورصيدي', subtitle: 'شحن، سحب، وكشف الحركات', href: '/wallet', keys: ['محفظه', 'رصيد', 'شحن', 'فلوس', 'دفع', 'wallet'] },
    { id: 'account-planner', title: 'مخطط المذاكرة', subtitle: 'خطط أسبوعك وعلّم على اللي خلصته', href: '/planner', keys: ['مخطط', 'مذاكره', 'خطه', 'جدول', 'planner'] },
    { id: 'account-favorites', title: 'المفضلة وملاحظاتي', subtitle: 'الحصص المحفوظة وملاحظاتك', href: '/favorites', keys: ['مفضله', 'ملاحظات', 'ملاحظه', 'favorites'] },
    { id: 'account-homework', title: 'واجباتي', subtitle: 'كل الواجبات وتسليماتك', href: '/homework', keys: ['واجب', 'واجبات', 'homework'] },
  ];
  const accountHits = ACCOUNT_LINKS
    .filter((link) => link.keys.some((key) => words.some((word) => key.includes(word) || word.includes(key))))
    .map((link) => ({ id: link.id, title: link.title, subtitle: link.subtitle, href: link.href }));

  const labHits = searchLab(rawQuery, LAB_LIMIT).map((item) => ({
    id: `lab-${item.id}`,
    title: item.title,
    subtitle: item.subtitle,
    href: item.href,
  }));

  const groups = [
    { key: 'course', label: 'الكورسات', items: courseHits },
    { key: 'lesson', label: 'الحصص', items: lessonHits },
    { key: 'exam', label: 'الامتحانات', items: examHits },
    { key: 'homework', label: 'الواجبات', items: assignmentHits },
    { key: 'lab', label: 'المعمل', items: labHits },
    { key: 'account', label: 'صفحاتك', items: accountHits },
  ].filter((group) => group.items.length);

  return {
    query: String(rawQuery || '').trim(),
    empty: false,
    groups,
    total: groups.reduce((sum, group) => sum + group.items.length, 0),
  };
}

export default searchPlatform;
