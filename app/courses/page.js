import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { activeEnrollments } from '@/lib/access';
import { GRADES, gradeLabel } from '@/lib/format';
import { EmptyCoursesArt, GradeMark, MoleculeMark } from '@/components/chem/Illustrations';
import { scopeGrade } from '@/lib/grade-scope';
import { TERMS } from '@/lib/labels';
import CourseCard from '@/components/CourseCard';
import { BookOpen } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: TERMS.course.theMany,
  description: 'دروس الكيمياء للأول والثاني والثالث الثانوي — حصص فيديو، مذكرات PDF، وامتحانات.',
};

export default async function CoursesPage({ searchParams }) {
  const params = await searchParams;
  const requested = String(params?.grade || '');
  const user = await getCurrentUser();
  if (user?.role === 'student' && !user.grade) redirect('/choose-year');
  const forced = scopeGrade(user);
  const activeGrade = forced || (GRADES.some((row) => row.value === requested) ? requested : '');

  const [courses, enrolled] = await Promise.all([
    prisma.course.findMany({
      where: { isPublished: true, ...(activeGrade ? { grade: activeGrade } : {}) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { lessons: true, exams: true } },
        lessons: { select: { duration: true }, orderBy: { sortOrder: 'asc' } },
      },
    }),
    user ? activeEnrollments(user.id) : Promise.resolve([]),
  ]);

  const enrolledIds = new Set(enrolled.map((row) => row.courseId));
  const totalLessons = courses.reduce((sum, course) => sum + (course._count?.lessons || 0), 0);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">{TERMS.course.theMany}</span>
          <h1>{activeGrade ? gradeLabel(activeGrade) : `كل ${TERMS.course.theMany}`}</h1>
          <p>
            كل درس فيه شرح فيديو، مذكرة PDF مع كل حصة، وامتحانات بتصحح نفسها.
          </p>

          <div className="row" style={{ marginTop: 20 }}>
            <a className={`chip${activeGrade ? '' : ' chip-ember'}`} href="/courses">
              <MoleculeMark />
              كل الصفوف
            </a>
            {GRADES.map((row) => (
              <a
                key={row.value}
                className={`chip${activeGrade === row.value ? ' chip-ember' : ''}`}
                href={`/courses?grade=${row.value}`}
              >
                <GradeMark grade={row.value} />
                {row.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      <section className="section">
        <div className="wrap">
          {courses.length ? (
            <div className="course-grid">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} enrolled={enrolledIds.has(course.id)} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <EmptyCoursesArt />
              <p>{activeGrade ? 'مفيش دروس منشورة للصف ده لحد الآن.' : 'مفيش دروس منشورة لحد الآن.'}</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
