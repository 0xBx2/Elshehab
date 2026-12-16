import { requireParent } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { gradeLabel, num } from '@/lib/format';
import { WEEK_MS, loadStudentTimeline, recentWeeks, weekFromTimeline } from '@/lib/reports';
import { EmptyParentArt } from '@/components/chem/Illustrations';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'تقارير الأسبوع',
  robots: { index: false, follow: false },
};

function Stat({ label, value }) {
  return (
    <div className="report-stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export default async function ParentReportsPage() {
  const parent = await requireParent();
  const now = new Date();
  const weeks = recentWeeks(now, 4);

  // نفس قاعدة الصفحة الرئيسية: كل استعلام متقيّد بحساب ولي الأمر نفسه
  const links = await prisma.parentLink.findMany({
    where: { parentId: parent.id },
    orderBy: { createdAt: 'asc' },
    include: { student: { select: { id: true, name: true, grade: true } } },
  });

  const since = new Date(now.getTime() - 4 * WEEK_MS);
  const reports = [];
  for (const link of links) {
    const timeline = await loadStudentTimeline(link.student.id, since);
    reports.push({
      link,
      student: link.student,
      weeks: weeks.map((week) => ({ week, report: weekFromTimeline(timeline, week) })),
    });
  }

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">حساب ولي أمر</span>
          <h1>تقرير الأسبوع</h1>
          <p>
            ملخص مكتوب لكل ابن: الحصص اللي اتفرج عليها، اللي خلّصها، الامتحانات ونتايجها، والواجبات.
            الأرقام من نشاط الطالب على المنصة نفسه، والتقرير بيغطي آخر 4 أسابيع.
          </p>
        </div>
      </div>

      <section className="section-tight">
        <div className="wrap">
          {!reports.length ? (
            <div className="panel">
              <div className="panel-body">
                <div className="empty">
                  <EmptyParentArt />
                  <p>لسه مفيش طالب مربوط بحسابك. اربطه الأول من صفحة المتابعة.</p>
                </div>
              </div>
            </div>
          ) : null}

          {reports.map((row) => {
            const current = row.weeks[0].report;
            return (
              <div className="panel" key={row.link.id} style={{ marginBottom: 20 }}>
                <div className="panel-head">
                  <div>
                    <h2>{row.student.name}</h2>
                    <span className="mono small muted">
                      {row.student.grade ? gradeLabel(row.student.grade) : 'بدون صف'} · تقرير{' '}
                      {row.weeks[0].week.label}
                    </span>
                  </div>
                  <span className={`chip ${current.inactive ? 'chip-danger' : 'chip-teal'}`}>
                    {current.inactive ? 'غير نشط' : 'نشط'}
                  </span>
                </div>

                <div className="panel-body">
                  <div className="report-stats">
                    <Stat label="دقايق مشاهدة" value={num(current.watchMinutes)} />
                    <Stat label="حصص اتفرج عليها" value={num(current.lessonsSeen)} />
                    <Stat label="حصص خلّصها" value={num(current.completed)} />
                    <Stat label="امتحانات" value={num(current.examCount)} />
                    <Stat label="متوسط الدرجات" value={current.avgScore === null ? '—' : `${num(current.avgScore)}٪`} />
                    <Stat label="واجبات مسلّمة" value={num(current.submitted)} />
                  </div>

                  <p className="report-headline">{current.headline}</p>
                  {current.lines.map((line) => (
                    <p className="report-line" key={line}>{line}</p>
                  ))}
                  {current.advice ? <p className="report-advice">{current.advice}</p> : null}

                  <details className="report-more">
                    <summary>الأسابيع اللي فاتت</summary>
                    <div style={{ marginTop: 12 }}>
                      {row.weeks.slice(1).map(({ week, report }) => (
                        <div className="report-past" key={week.label}>
                          <div className="report-past-head">
                            <b>{week.label}</b>
                            <span className={`chip ${report.inactive ? 'chip-danger' : 'chip-teal'}`}>
                              {report.inactive ? 'غير نشط' : 'نشط'}
                            </span>
                          </div>
                          <p className="report-line">{report.headline}</p>
                          {report.lines.map((line) => (
                            <p className="report-line" key={line}>{line}</p>
                          ))}
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
