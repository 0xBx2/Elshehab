'use client';

import { useActionState } from 'react';
import { commitStudentsImport, previewStudentsImport } from '@/lib/actions/students-import';

/** استيراد طلاب من CSV على خطوتين: مراجعة الأول، وبعدين تنفيذ. */
export default function StudentsImport() {
  const [preview, previewAction, previewPending] = useActionState(previewStudentsImport, null);
  const [result, commitAction, commitPending] = useActionState(commitStudentsImport, null);

  return (
    <div className="stack-14">
      <form action={previewAction} className="panel">
        <div className="panel-head"><h2>١. الملف</h2></div>
        <div className="panel-body stack-12">
          <label className="field">
            <span className="label">ملف CSV</span>
            <input className="input" type="file" name="file" accept=".csv,text/csv" />
            <span className="small muted">
              الأعمدة: الاسم، الموبايل، ولي الأمر (اختياري)، الصف (اختياري)، البريد (اختياري). كل الحسابات
              بتتعمل طلاب — مفيش عمود بيعمل أدمن. الملف الكبير بياخد وقت على قد حجمه (حوالي ٢٠٠ طالب = ١٥ ثانية).
            </span>
          </label>
          <label className="field">
            <span className="label">أو الصق المحتوى</span>
            <textarea className="input" name="csv" rows={6} placeholder={'الاسم,الموبايل,الصف\nأحمد محمود,01012345678,2'} dir="ltr" />
          </label>
          {preview?.error ? <p className="form-err">{preview.error}</p> : null}
          <div className="form-actions">
            <button className="btn" type="submit" disabled={previewPending}>
              {previewPending ? 'بنراجع…' : 'راجع الملف'}
            </button>
          </div>
        </div>
      </form>

      {preview?.rows?.length ? (
        <div className="panel">
          <div className="panel-head">
            <h2>٢. المراجعة</h2>
            <span className="mono">
              {preview.summary.ready} جاهز · {preview.summary.duplicates} مكرر · {preview.summary.invalid} فيه مشكلة
            </span>
          </div>
          <div className="panel-body">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>سطر</th><th>الاسم</th><th>الموبايل</th><th>الصف</th><th>الحالة</th></tr></thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.line}>
                      <td className="num">{row.line}</td>
                      <td>{row.name || '—'}</td>
                      <td className="num" dir="ltr">{row.phone || '—'}</td>
                      <td className="small muted">{row.grade || '—'}</td>
                      <td className="small">
                        {row.problems.length ? <span className="chip chip-danger">{row.problems.join(' · ')}</span>
                          : row.duplicatePhone ? <span className="chip">الرقم مسجل بالفعل — هيتخطى</span>
                          : row.duplicateEmail ? <span className="chip">البريد مستخدم لحساب تاني — هيتخطى</span>
                          : <span className="chip chip-teal">جاهز</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form action={commitAction} style={{ marginTop: 14 }}>
              <input type="hidden" name="csv" value={preview.csv} />
              <button className="btn" type="submit" disabled={commitPending || !preview.summary.ready}>
                {commitPending ? 'بنعمل الحسابات…' : `اعمل ${preview.summary.ready} حساب`}
              </button>
              <p className="small muted" style={{ marginTop: 8 }}>
                الحسابات بتتعمل كلها مرة واحدة: لو حصل خطأ في أي صف، مفيش ولا حساب بيتعمل وترجع تراجع تاني.
              </p>
            </form>
          </div>
        </div>
      ) : null}

      {result?.error ? <p className="form-err">{result.error}</p> : null}

      {result?.created ? (
        <div className="panel">
          <div className="panel-head"><h2>النتيجة</h2></div>
          <div className="panel-body">
            <p className="form-ok">
              اتعمل {result.created.length} حساب · اتخطى {result.skipped.length} · فيه مشكلة {result.invalid.length}
            </p>
            {result.created.length ? (
              <>
                <p className="small muted">كلمات السر دي بتظهر مرة واحدة — انسخها وابعت لكل طالب واحدة.</p>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>الاسم</th><th>الموبايل</th><th>كلمة السر</th></tr></thead>
                    <tbody>
                      {result.created.map((row) => (
                        <tr key={row.phone}>
                          <td>{row.name}</td>
                          <td className="num" dir="ltr">{row.phone}</td>
                          <td className="num" dir="ltr">{row.password}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
            {result.skipped.length ? (
              <p className="small muted">اتخطى: {result.skipped.map((row) => `${row.name || row.phone} (${row.reason})`).join(' · ')}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
