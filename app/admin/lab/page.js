import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { runLabMigration } from '@/lib/actions/lab-content';
import { LAB_CONTENT_SECTIONS, codeSection } from '@/lib/lab/content';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'محتوى المعمل — لوحة الإدارة' };

export default async function AdminLabPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;

  const rows = await prisma.labItem.groupBy({ by: ['section'], _count: { _all: true } });
  const hidden = await prisma.labItem.groupBy({ by: ['section'], where: { isHidden: true }, _count: { _all: true } });
  const countFor = (section) => rows.find((row) => row.section === section)?._count._all || 0;
  const hiddenFor = (section) => hidden.find((row) => row.section === section)?._count._all || 0;

  const sections = Object.entries(LAB_CONTENT_SECTIONS).map(([section, def]) => ({
    section,
    label: def.label,
    code: codeSection(section).length,
    db: countFor(section),
    hidden: hiddenFor(section),
  }));
  const migrated = sections.some((row) => row.db > 0);

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>محتوى المعمل</h1>
          <p>
            كل عنصر في المعمل (عنصر، تفاعل، كارت، مصطلح، جزيء، رسم، مادة) بقى صف في القاعدة،
            وتقدر تعدّله أو تخفيه من هنا من غير ما نلمس الكود. اللي مخفي مش بيظهر للطالب.
          </p>
        </div>
      </div>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head">
          <h2>الترحيل من الكود</h2>
          <span className="small muted">{migrated ? 'اتعمل مرة على الأقل' : 'لسه ماتعملش'}</span>
        </div>
        <div className="panel-body stack-12">
          <p className="small muted">
            الترحيل بياخد محتوى <code>lib/lab/*.js</code> ويكتبه في القاعدة مرة واحدة، وبيضيف الناقص بس —
            أي عنصر عدّلته أو خفيته مش بيتلمس. شغّله تاني لو ضفنا عناصر جديدة في الكود.
          </p>
          <form action={runLabMigration}>
            <button className="btn" type="submit">{migrated ? 'حدّث من الكود (يضيف الناقص)' : 'رحّل المحتوى للقاعدة'}</button>
          </form>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>الأقسام</h2></div>
        <div className="panel-body">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>القسم</th><th>في الكود</th><th>في القاعدة</th><th>مخفي</th><th>الحالة</th><th /></tr>
              </thead>
              <tbody>
                {sections.map((row) => (
                  <tr key={row.section}>
                    <td><b>{row.label}</b></td>
                    <td className="num">{row.code}</td>
                    <td className="num">{row.db}</td>
                    <td className="num">{row.hidden}</td>
                    <td className="small">
                      {row.db === 0
                        ? <span className="chip chip-danger">لسه في الكود</span>
                        : row.db === row.code
                          ? <span className="chip chip-teal">مطابق</span>
                          : <span className="chip">فيه فرق {row.code - row.db}</span>}
                    </td>
                    <td>
                      <a className="btn btn-quiet btn-sm" href={`/admin/lab/${row.section}`}>افتح</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
