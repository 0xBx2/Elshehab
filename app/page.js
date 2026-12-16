import { prisma } from '@/lib/db';
import { EmptyCoursesArt } from '@/components/chem/Illustrations';
import { getSettings } from '@/lib/settings';
import { intlPhone } from '@/lib/format';
import Hero from '@/components/landing/Hero';
import { Stats, HowItWorks, ExamShowcase, FeatureGrid } from '@/components/landing/Sections';
import { About, Faq, CtaBand } from '@/components/landing/Story';
import CourseCard, { publishedCourses } from '@/components/CourseCard';
import { BookOpen } from '@/components/icons';
import { TERMS } from '@/lib/labels';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const settings = await getSettings();

  const [courses, lessonCount, examCount, studentCount] = await Promise.all([
    publishedCourses(6),
    prisma.lesson.count({ where: { course: { isPublished: true } } }),
    prisma.exam.count({ where: { isPublished: true, course: { isPublished: true } } }),
    prisma.user.count({ where: { role: 'student' } }),
  ]);

  const stats = {
    courses: courses.length,
    lessons: lessonCount,
    exams: examCount,
    students: studentCount,
  };

  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً أستاذ ${settings.teacherName}، عايز أسأل عن الدروس`)}`
    : '';

  return (
    <>
      {settings.announcement ? (
        <div className="alert alert-info" style={{ borderRadius: 0, borderInline: 0, textAlign: 'center', fontSize: 13.5 }}>
          {settings.announcement}
        </div>
      ) : null}

      <Hero settings={settings} stats={stats} />
      <Stats stats={stats} />
      <FeatureGrid />

      <section className="section section-tight chem-bg" id="courses">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{TERMS.course.theMany}</span>
              <h2 className="section-title">اختار الدرس اللي محتاجه</h2>
              <p className="section-sub">
                كل درس فيه حصص فيديو مرتبة، مذكرة PDF مع كل حصة، وامتحانات على كل جزء.
              </p>
            </div>
            <a className="btn btn-ghost" href="/courses">
              <BookOpen width={17} height={17} />
              كل الدروس
            </a>
          </div>

          {courses.length ? (
            <div className="course-grid">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <EmptyCoursesArt />
              <p>الدروس بتتنزل هنا أول ما الأستاذ ينشرها.</p>
            </div>
          )}
        </div>
      </section>

      <HowItWorks settings={settings} waLink={waLink} />
      <ExamShowcase />
      <About settings={settings} waLink={waLink} />
      <Faq />
      <CtaBand settings={settings} waLink={waLink} />
    </>
  );
}
