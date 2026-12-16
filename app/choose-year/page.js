import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { GRADES } from '@/lib/format';
import { TERMS } from '@/lib/labels';
import ChooseYearForm from '@/components/auth/ChooseYearForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'اختار صفك الدراسي', robots: { index: false, follow: false } };

export default async function ChooseYearPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fchoose-year');
  if (user.role !== 'student') redirect('/dashboard');
  if (user.grade) redirect('/dashboard');

  return (
    <section className="section">
      <div className="wrap" style={{ maxWidth: 520 }}>
        <span className="eyebrow">{TERMS.grade.one}</span>
        <h1 className="section-title" style={{ marginTop: 8 }}>
          اختار صفك الدراسي
        </h1>
        <p className="section-sub">
          محتاجين نعرف صفك عشان نعرضلك {TERMS.course.theMany} وال{TERMS.lesson.many} بتاعت صفك بس. الاختيار بيتسجل
          عند الأستاذ، ولو غلطت كلّمه يعدّله.
        </p>

        <div className="card card-pad" style={{ marginTop: 22 }}>
          <ChooseYearForm grades={GRADES} />
        </div>
      </div>
    </section>
  );
}
