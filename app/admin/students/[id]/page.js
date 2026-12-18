import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { studentAnalytics } from '@/lib/student-analytics';
import { fmtDate, fmtDateTime, fmtPhone, gradeLabel, num } from '@/lib/format';

export const dynamic = 'force-dynamic';

function when(date) {
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(date));
}

export default async function StudentAnalyticsPage({ params }) {
  await requireAdmin();
  const { id } = await params;
  const data = await studentAnalytics(id);
  if (!data) notFound();

  const { user, kpis, topics, weak, strong, attempts, timeline, hasTopicData } = data;

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>{user.name}</h1>
          <p>
            <span dir="ltr">{fmtPhone(user.phone)}</span>
            {user.grade ? ` · ${gradeLabel(user.grade)}` : ''} ·{' '}
            {user.isActive ? 'حساب نشط' : 'حساب موقوف'} · اتسجل {fmtDate(user.createdAt)}
            {user.lastLoginAt ? ` · آخر دخول ${fmtDateTime(user.lastLoginAt)}` : ''}
          </p>
        </div>
        <a className="btn btn-quiet btn-sm" href="/admin/students">رجوع للطلاب</a>
      </div>

      <div className="stat-cards">
        <div className="stat-card"><span className="k">محاولات مصححة</span><div className="v">{num(kpis.attempts)}</div></div>
        <div className="stat-card"><span className="k">متوسط الدرجات</span><div className="v">{kpis.average === null ? '—' : `${num(kpis.average)}٪`}</div></div>
        <div className="stat-card"><span className="k">أعلى درجة</span><div className="v">{kpis.best === null ? '—' : `${num(kpis.best)}٪`}</div></div>
        <div className="stat-card"><span className="k">حصص مكتملة</span><div className="v">{num(kpis.finishedLessons)}</div></div>
        <div className="stat-card"><span className="k">دقايق مشاهدة</span><div className="v">{num(kpis.watchMinutes)}</div></div>
        <div className="stat-card"><span className="k">واجبات مسلّمة</span><div className="v">{num(kpis.submissions)}</div></div>
      </div>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head">
          <h2>نقاط الضعف</h2>
          <span className="small muted">موضوع بأقل من 60٪ بعد 3 أسئلة على الأقل</span>
        </div>
        <div className="panel-body">
          {!hasTopicData ? (
            <p className="small muted">
              مفيش أسئلة متصنّفة بموضوع في الامتحانات اللي حلّها لسه. حدّد موضوع لكل سؤال من صفحة
              الامتحان (أو ضيفه من بنك الأسئلة) وهنا هيظهر تحليل لكل موضوع.
            </p>
          ) : weak.length ? (
            <div className="stack-10">
              {weak.map((row) => (
                <div className="topic-row" key={row.key}>
                  <span className="topic-name">{row.label}</span>
                  <span className="topic-bar"><i style={{ width: `${row.percent}%` }} /></span>
                  <span className="small muted">{row.correct}/{row.asked} · {row.percent}٪</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">مفيش موضوع تحت 60٪ — المستوى متوازن.</p>
          )}
          {strong.length ? (
            <p className="small muted" style={{ marginTop: 10 }}>
              أقوى المواضيع: {strong.slice(0, 3).map((row) => `${row.label} (${row.percent}٪)`).join(' · ')}
            </p>
          ) : null}
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head"><h2>الدقة في كل موضوع</h2></div>
        <div className="panel-body">
          {topics.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>الموضوع</th><th>أسئلة</th><th>صح</th><th>الدقة</th></tr></thead>
                <tbody>
                  {topics.map((row) => (
                    <tr key={row.key}>
                      <td>{row.label}</td>
                      <td className="num">{row.asked}</td>
                      <td className="num">{row.correct}</td>
                      <td className="num">{row.percent}٪</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="small muted">لسه مفيش امتحانات مصححة.</p>}
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head"><h2>الامتحانات</h2></div>
        <div className="panel-body">
          {attempts.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>الامتحان</th><th>الكورس</th><th>الدرجة</th><th>التاريخ</th><th /></tr></thead>
                <tbody>
                  {attempts.slice(0, 15).map((attempt) => {
                    const percent = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;
                    return (
                      <tr key={attempt.id}>
                        <td>{attempt.exam.title}</td>
                        <td className="small muted">{attempt.exam.course.title}</td>
                        <td className="num">{attempt.score}/{attempt.total} · {percent}٪</td>
                        <td className="small muted">{when(attempt.submittedAt)}</td>
                        <td><a className="btn btn-quiet btn-sm" href={`/exams/${attempt.exam.id}/result/${attempt.id}`}>النتيجة</a></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="small muted">مفيش محاولات لسه.</p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>آخر النشاط</h2></div>
        <div className="panel-body">
          {timeline.length ? (
            <ul className="timeline">
              {timeline.map((row, index) => (
                <li key={`${row.kind}-${index}`}>
                  <span className="chip">{row.kind}</span>
                  <span>{row.text}</span>
                  <span className="small muted">{when(row.at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">مفيش نشاط مسجل.</p>}
        </div>
      </section>
    </>
  );
}
