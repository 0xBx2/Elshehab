import PeriodicTable from '@/components/lab/PeriodicTable';
import { loadLabSection } from '@/lib/lab/content';

// المحتوى بقى من القاعدة، فالصفحة لازم تتقرا في كل طلب
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'الجدول الدوري — معمل الشهاب',
  description: 'الجدول الدوري الكامل: 118 عنصر بالأسماء العربية والإنجليزية، الكتلة الذرية، التوزيع الإلكتروني والاستخدامات.',
};

export default async function PeriodicTablePage() {
  const elements = await loadLabSection('elements');
  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>الجدول الدوري</h1>
          <p>اضغط على أي عنصر تشوف كتلته وتوزيعه الإلكتروني واستخداماته. على الموبايل استخدم البحث أو القائمة.</p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <PeriodicTable elements={elements} />
        </div>
      </section>
    </>
  );
}
