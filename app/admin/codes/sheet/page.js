import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { gradeLabel, fmtDate, num } from '@/lib/format';
import { MAX_PER_PAGE, paginate } from '@/lib/code-sheet';
import { MonogramMark } from '@/components/Logo';
import PrintNow, { PrintButton } from '@/components/admin/PrintNow';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ورقة أكواد للطباعة', robots: { index: false, follow: false } };

export default async function CodeSheetPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const batch = String(params?.batch || '').trim();
  const autoPrint = String(params?.print || '') === '1';

  const [settings, codes] = await Promise.all([
    getSettings(),
    batch
      ? prisma.code.findMany({
          where: { batch },
          orderBy: { createdAt: 'asc' },
          include: { course: { select: { title: true, grade: true } } },
        })
      : Promise.resolve([]),
  ]);

  if (!codes.length) {
    return (
      <section className="section">
        <div className="wrap" style={{ maxWidth: 520 }}>
          <h1 className="section-title">مفيش ورقة للطباعة</h1>
          <p className="section-sub">الدفعة دي مش موجودة. ولّد أكواد جديدة واختار «ورقة PDF للطباعة».</p>
          <Link className="btn btn-primary" href="/admin/codes">رجوع للأكواد</Link>
        </div>
      </section>
    );
  }

  const pages = paginate(codes);
  const first = codes[0];
  // عنوان الموقع الحقيقي للطباعة (من BASE_URL، وإلا من الإعدادات)
  let siteHost = '';
  try {
    siteHost = new URL(process.env.BASE_URL || '').host;
  } catch {
    siteHost = '';
  }
  // لو العنوان محلي أو مش متظبط، منكتبش عنوان وهمي على ورقة مطبوعة
  if (!siteHost || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(siteHost)) siteHost = settings.siteName;

  return (
    <>
      <PrintNow enabled={autoPrint} />

      <div className="sheet-toolbar no-print">
        <div>
          <b>{num(codes.length)} كود</b> في {num(pages.length)} صفحة (بحد أقصى {MAX_PER_PAGE} في الصفحة).
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" href="/admin/codes">رجوع</Link>
          <PrintButton />
        </div>
      </div>

      <div className="sheet" dir="rtl">
        {pages.map((pageCodes, pageIndex) => (
          <div className="sheet-page" key={pageIndex}>
            <header className="sheet-head">
              <div className="sheet-brand">
                <MonogramMark className="sheet-logo" />
                <div>
                  <b>{settings.siteName}</b>
                  <span>{settings.teacherTitle} {settings.teacherName}</span>
                </div>
              </div>
              <div className="sheet-meta">
                <b>أكواد اشتراك</b>
                <span>
                  صفحة {num(pageIndex + 1)} من {num(pages.length)} · {fmtDate(first.createdAt)}
                </span>
              </div>
            </header>

            <div className="sheet-grid">
              {pageCodes.map((code) => (
                <article className="code-card" key={code.id}>
                  <div className="code-card-top">
                    <MonogramMark className="code-card-logo" />
                    <span className="code-card-brand">{settings.siteName}</span>
                    <span className="code-card-kind">كود اشتراك</span>
                  </div>

                  <div className="code-card-code" dir="ltr">{code.code}</div>

                  <div className="code-card-foot">
                    <span className="code-card-course">{code.course.title}</span>
                    <span className="code-card-line">
                      {code.course.grade ? `${gradeLabel(code.course.grade)} · ` : ''}
                      {code.durationDays ? `مدة الاشتراك ${num(code.durationDays)} يوم` : 'اشتراك مفتوح'}
                    </span>
                    <span className="code-card-line">
                      {code.maxUses > 1 ? `يُستخدم ${num(code.maxUses)} مرات` : 'يُستخدم مرة واحدة'}
                      {code.expiresAt ? ` · ينتهي ${fmtDate(code.expiresAt)}` : ''}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            <footer className="sheet-foot">
              <span>لتفعيل الكود: ادخل الموقع ← حسابي ← «تفعيل كود»</span>
              <span className="sheet-dots" aria-hidden="true" />
              <span dir="ltr" className="sheet-url">{siteHost}</span>
            </footer>
          </div>
        ))}
      </div>
    </>
  );
}
