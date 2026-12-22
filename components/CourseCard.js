import { prisma } from '@/lib/db';
import { fmtMinutes, gradeShort, money, num } from '@/lib/format';
import { BookOpen, Clipboard, Clock, Lock, Play, Unlock } from './icons';
import { GradeMark } from '@/components/chem/Illustrations';

const ACCENTS = ['blue', 'cyan', 'gold', 'violet'];

export function accentOf(course) {
  if (course.accent && ACCENTS.includes(course.accent)) return course.accent;
  return ACCENTS[Math.abs(course.sortOrder || 0) % ACCENTS.length];
}

export default function CourseCard({ course, enrolled = false, href }) {
  const lessons = course._count?.lessons ?? course.lessons?.length ?? 0;
  const exams = course._count?.exams ?? course.exams?.length ?? 0;
  const minutes = (course.lessons || []).reduce((sum, lesson) => sum + (lesson.duration || 0), 0);
  const accent = accentOf(course);
  const target = href || `/courses/${course.id}`;

  return (
    <article className="course-card">
      <div className={`course-accent accent-${accent}`} />
      <div className="course-body">
        <div className="course-topline">
          {course.grade ? (
            <span className="chip chip-grade">
              <GradeMark grade={course.grade} />
              {gradeShort(course.grade)}
            </span>
          ) : null}
          {course.track ? <span className="chip">{course.track}</span> : null}
          {enrolled ? (
            <span className="chip chip-teal">
              <Unlock /> مشترك
            </span>
          ) : lessons ? (
            <span className="chip">
              <Lock /> مقفول
            </span>
          ) : null}
        </div>

        <h2 className="course-title">
          <a href={target}>{course.title}</a>
        </h2>
        <p className="course-desc">{course.subtitle || course.description || 'درس كامل بشرح ومذكرات وامتحانات.'}</p>

        {/* الأعداد تظهر للطالب المشترك بس — الزائر مش بيشوف بيانات الأستاذ */}
        {enrolled ? (
          <div className="course-meta">
            <span>
              <BookOpen /> {num(lessons)} حصة
            </span>
            {minutes ? (
              <span>
                <Clock /> {fmtMinutes(minutes)}
              </span>
            ) : null}
            {exams ? (
              <span>
                <Clipboard /> {num(exams)} امتحان
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="course-foot">
        <div className="course-price">
          {money(course.price)}
          <small>{course.price ? 'دفعة واحدة' : 'مفتوح للجميع'}</small>
        </div>
        <a className="btn btn-ghost btn-sm" href={target}>
          {enrolled ? 'كمّل' : 'التفاصيل'}
          <Play width={14} height={14} />
        </a>
      </div>
    </article>
  );
}

/** دروس القسم العام: بيرجّع دروس منشورة بس. */
export async function publishedCourses(take) {
  return prisma.course.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    take,
    include: {
      _count: { select: { lessons: true, exams: true } },
      lessons: { select: { duration: true }, orderBy: { sortOrder: 'asc' } },
    },
  });
}
