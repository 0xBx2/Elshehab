import Link from 'next/link';
import { SparkMark } from '@/components/Logo';

export const metadata = { title: 'مفيش اتصال بالإنترنت', robots: { index: false } };

export default function OfflinePage() {
  return (
    <section className="section">
      <div className="wrap" style={{ maxWidth: 560, textAlign: 'center' }}>
        <div className="offline-mark">
          <SparkMark />
        </div>
        <h1 className="section-title" style={{ marginTop: 18 }}>مفيش اتصال بالإنترنت</h1>
        <p className="section-sub" style={{ marginInline: 'auto' }}>
          الصفحة دي محتاجة نت عشان تفتح. اتأكد من الاتصال وجرّب تاني — الدروس والامتحانات محتاجة اتصال دايمًا.
        </p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 22 }}>
          <Link className="btn btn-primary" href="/">جرّب تاني</Link>
          <Link className="btn btn-ghost" href="/courses">الكورسات</Link>
        </div>
      </div>
    </section>
  );
}
