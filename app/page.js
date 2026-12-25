import { getSettings } from '@/lib/settings';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { intlPhone } from '@/lib/format';
import Hero from '@/components/landing/Hero';
import { HowItWorks, ExamShowcase, FeatureGrid } from '@/components/landing/Sections';
import { About, Faq, CtaBand } from '@/components/landing/Story';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  // الأستاذ مش بيشوف الصفحة العامة: على لوحة التحكم على طول
  const viewer = await getCurrentUser();
  if (viewer?.role === 'admin') redirect('/admin');

  const settings = await getSettings();

  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً أستاذ ${settings.teacherName}، عايز أسأل عن الدروس`)}`
    : '';

  return (
    <>
      {settings.announcement ? (
        <div className="alert alert-info" style={{ borderRadius: 0, borderInline: 0, textAlign: 'center', fontSize: 13.5 }}>
          {settings.announcement}
        </div>
      ) : null}

      <Hero settings={settings} />
      <FeatureGrid />

      <HowItWorks settings={settings} waLink={waLink} />
      <ExamShowcase />
      <About settings={settings} waLink={waLink} />
      <Faq />
      <CtaBand settings={settings} waLink={waLink} />
    </>
  );
}
