import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDate, num } from '@/lib/format';
import { planAdd, planDelete, planToggle } from '@/lib/actions/study-plan';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'مخطط المذاكرة — أكاديمية الشهاب' };

const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function dayLabel(date) {
  return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(date);
}

export default async function PlannerPage({ searchParams }) {
  const user = await requireUser('/planner');
  const params = await searchParams;

  const today = new Date();
  const items = await prisma.studyPlanItem.findMany({
    where: { userId: user.id, planDate: { gte: new Date(Date.now() - 14 * DAY_MS), lte: new Date(Date.now() + 30 * DAY_MS) } },
    orderBy: [{ planDate: 'asc' }, { createdAt: 'asc' }],
    include: { lesson: { select: { id: true, title: true, courseId: true } } },
  });

  const lessons = await prisma.lesson.findMany({
    where: { course: { enrollments: { some: { userId: user.id } } } },
    orderBy: { createdAt: 'desc' },
    take: 40,
    select: { id: true, title: true, course: { select: { title: true } } },
  });

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getTime() + index * DAY_MS);
    const key = dayKey(date);
    return { key, date, label: dayLabel(date), items: items.filter((item) => dayKey(item.planDate) === key) };
  });

  const weekItems = days.flatMap((day) => day.items);
  const doneCount = weekItems.filter((item) => item.doneAt).length;
  const totalMinutes = weekItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  const doneMinutes = weekItems.filter((item) => item.doneAt).reduce((sum, item) => sum + item.durationMinutes, 0);

  return (
    <div className="wrap section-tight" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <div className="admin-head" style={{ marginBottom: 14 }}>
        <div>
          <h1>مخطط المذاكرة</h1>
          <p>
            خطّط أسبوعك: حصة تحضرها أو مهمة تحلّها، وعلّم عليها لما تخلص.
            {weekItems.length ? ` الأسبوع ده: ${num(doneCount)} من ${num(weekItems.length)} خلصت · ${num(doneMinutes)} من ${num(totalMinutes)} دقيقة.` : ''}
          </p>
        </div>
      </div>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head"><h2>ضيف للمخطط</h2></div>
        <div className="panel-body">
          <form action={planAdd} className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: '1 1 220px' }}>
              <span className="label">المهمة</span>
              <input className="input" name="title" required placeholder="مثال: مراجعة قوانين الغازات" />
            </label>
            <label className="field" style={{ flex: '0 1 170px' }}>
              <span className="label">اليوم</span>
              <input className="input" name="planDate" type="date" defaultValue={dayKey(today)} dir="ltr" required />
            </label>
            <label className="field" style={{ flex: '0 1 120px' }}>
              <span className="label">دقايق</span>
              <input className="input" name="durationMinutes" type="number" min="5" max="240" defaultValue="30" dir="ltr" />
            </label>
            {lessons.length ? (
              <label className="field" style={{ flex: '1 1 220px' }}>
                <span className="label">مرتبطة بحصة (اختياري)</span>
                <select className="input" name="lessonId" defaultValue="">
                  <option value="">بدون</option>
                  {lessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>{lesson.title} — {lesson.course.title}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <button className="btn btn-primary" type="submit">ضيف</button>
          </form>
        </div>
      </section>

      <div className="planner-grid">
        {days.map((day) => (
          <section className={`panel planner-day${day.key === dayKey(today) ? ' is-today' : ''}`} key={day.key}>
            <div className="panel-head">
              <h2>{day.label}</h2>
              <span className="small muted">{day.items.length ? `${num(day.items.length)} مهمة` : 'فاضي'}</span>
            </div>
            <div className="panel-body stack-8">
              {day.items.map((item) => (
                <div className={`plan-item${item.doneAt ? ' is-done' : ''}`} key={item.id}>
                  <form action={planToggle}>
                    <input type="hidden" name="id" value={item.id} />
                    <button className="plan-check" type="submit" aria-label={item.doneAt ? 'إلغاء الإكمال' : 'علّم كمكتمل'}>
                      {item.doneAt ? '✓' : ''}
                    </button>
                  </form>
                  <div className="plan-body">
                    <b>{item.title}</b>
                    <span className="small muted">
                      {num(item.durationMinutes)} دقيقة
                      {item.lesson ? (
                        <> · <a href={`/courses/${item.lesson.courseId}/lessons/${item.lesson.id}`}>{item.lesson.title}</a></>
                      ) : null}
                    </span>
                  </div>
                  <form action={planDelete}>
                    <input type="hidden" name="id" value={item.id} />
                    <button className="btn btn-quiet btn-sm" type="submit">شيل</button>
                  </form>
                </div>
              ))}
              {!day.items.length ? <p className="small muted">مفيش حاجة متخططة.</p> : null}
            </div>
          </section>
        ))}
      </div>

      <p className="small muted" style={{ marginTop: 14 }}>
        الأيام بتوقيت القاهرة. البنود القديمة بتفضل محفوظة — تقدر ترجعلها من صفحة الحساب لو احتجتها.
      </p>
      <p className="small muted">آخر تحديث للعرض: {fmtDate(new Date())}</p>
    </div>
  );
}
