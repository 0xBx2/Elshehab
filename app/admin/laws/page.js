import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { LAWS, LAW_GROUPS } from '@/lib/lab/laws';
import { LAW_YEARS, overridesFromRows, resolveYears } from '@/lib/lab/law-years';
import { lawYearsSave } from '@/lib/actions/laws';

export const metadata = { title: 'قوانين المعمل — لوحة الإدارة' };

export default async function AdminLawsPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;

  const rows = await prisma.lawYear.findMany();
  const overrides = overridesFromRows(rows);
  const edited = new Set(rows.map((row) => row.lawId));

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>قوانين المعمل</h1>
          <p>
            كل قانون بيظهر في سنة أو أكتر. علّم على السنوات اللي القانون بيتدرس فيها، والتغيير بيظهر
            فورًا في صفحة «مراجعة القوانين» عند الطلبة. القانون اللي في أكتر من سنة بيظهر في كل واحدة منهم.
          </p>
        </div>
      </div>
      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel">
        <div className="panel-head"><h2>السنوات لكل قانون</h2></div>
        <div className="panel-body">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>القانون</th>
                  <th>القسم</th>
                  {LAW_YEARS.map((year) => (<th key={year.value}>{year.label}</th>))}
                  <th>حفظ</th>
                </tr>
              </thead>
              <tbody>
                {LAWS.map((law) => {
                  const years = resolveYears(law, overrides);
                  return (
                    <tr key={law.id}>
                      <td>
                        <b>{law.name}</b>
                        <div className="small muted" dir="ltr" style={{ textAlign: 'right' }}>{law.formula}</div>
                      </td>
                      <td className="small muted">{LAW_GROUPS[law.group]}</td>
                      {LAW_YEARS.map((year) => (
                        <td key={year.value}>
                          <input
                            key={`${law.id}-${year.value}-${years.includes(year.value) ? 'on' : 'off'}`}
                            type="checkbox"
                            form={`law-${law.id}`}
                            name="years"
                            value={year.value}
                            defaultChecked={years.includes(year.value)}
                            aria-label={`${law.name} — ${year.label}`}
                          />
                        </td>
                      ))}
                      <td className="actions">
                        <form id={`law-${law.id}`} action={lawYearsSave}>
                          <input type="hidden" name="lawId" value={law.id} />
                          <button type="submit" className="btn btn-sm">حفظ</button>
                        </form>
                        {edited.has(law.id) ? (
                          <form action={lawYearsSave}>
                            <input type="hidden" name="lawId" value={law.id} />
                            <input type="hidden" name="intent" value="reset" />
                            <button type="submit" className="btn btn-sm btn-ghost">رجّع للافتراضي</button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>
            «رجّع للافتراضي» بيرجّع القانون للسنوات المكتوبة في ملف القوانين. أي تعديل هنا بيتحفظ في قاعدة
            البيانات وبيغلب الملف.
          </p>
        </div>
      </section>
    </>
  );
}
