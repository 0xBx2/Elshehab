import { getSettings } from '@/lib/settings';
import { intlPhone } from '@/lib/format';
import { About, Faq, CtaBand } from '@/components/landing/Story';

export const metadata = {
  title: 'عن الأستاذ',
  description: 'محمد سامي شهاب — أستاذ الكيمياء، ومنهج المنصة في الشرح والمذكرات والامتحانات.',
};

export default async function AboutPage() {
  const settings = await getSettings();
  const waNumber = intlPhone(settings.whatsapp || settings.phone || '');
  const waLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`أهلاً أستاذ ${settings.teacherName}`)}`
    : '';

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">عن الأستاذ</span>
          <h1>{settings.teacherName}</h1>
          <p>{settings.teacherTitle} — {settings.tagline}</p>
        </div>
      </div>

      <About settings={settings} waLink={waLink} />
      <Faq />
      <CtaBand settings={settings} waLink={waLink} />
    </>
  );
}
