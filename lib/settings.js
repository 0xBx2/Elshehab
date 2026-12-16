import { cache } from 'react';
import { prisma } from './db';

/**
 * محتوى الموقع اللي الأستاذ بيعدّله من لوحة التحكم.
 * القيم اللي تحت هي البداية بس — أي قيمة محفوظة في قاعدة البيانات بتغلبها.
 */
export const DEFAULT_SETTINGS = {
  siteName: 'أكاديمية الشهاب',
  teacherName: 'محمد سامي شهاب',
  teacherTitle: 'أستاذ الكيمياء',
  tagline: 'كورسات كيمياء للأول والثاني والثالث الثانوي — شرح، مذكرات، وامتحانات.',
  logoMark: 'monogram',
  logoShowName: '1',
  announcement: '',
  heroTitle: 'كيمياء تفهمها، مش تحفظها.',
  heroLead:
    'شرح مرتب درس ورا درس، مذكرات PDF تلخص كل حاجة، وامتحانات بتصحح نفسها وتوريك غلطك فين بالظبط — للأول والثاني والثالث الثانوي.',
  aboutText:
    'أنا محمد سامي شهاب، أستاذ الكيمياء. المنصة دي معمولة عشان الكيمياء تبقى مفهومة: الشرح مبني على الفهم مش الحفظ، المذكرات مرتبة درس ورا درس، والامتحانات بتقيس مستواك الحقيقي قبل الامتحان الكبير — لكل صفوف الثانوية.',
  quote: 'الكيمياء مش معادلات تحفظها. الكيمياء إنك تفهم إيه اللي بيحصل فين وإزاي.',
  phone: '',
  whatsapp: '',
  vodafoneCash: '',
  instapay: '',
  facebook: '',
  youtube: '',
  telegram: '',
  teacherPhoto: '',
  studentsCount: '',
  requireEmailVerification: '0',
  requirePhoneVerification: '0',
};

/** كل الإعدادات مدمجة مع القيم الافتراضية. */
export const getSettings = cache(async () => {
  let rows = [];
  try {
    rows = await prisma.setting.findMany();
  } catch {
    // قاعدة البيانات لسه ما اتعملتش (أول تشغيل): نرجع الافتراضي
    return { ...DEFAULT_SETTINGS };
  }
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return { ...DEFAULT_SETTINGS, ...stored };
});

export async function saveSettings(values) {
  const entries = Object.entries(values).filter(([key]) => key in DEFAULT_SETTINGS);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        update: { value: String(value ?? '') },
        create: { key, value: String(value ?? '') },
      })
    )
  );
}

/** أرقام التواصل جاهزة للاستخدام في اللينكات. */
export function contactLinks(settings) {
  const wa = String(settings.whatsapp || settings.phone || '').replace(/\D/g, '');
  return {
    whatsapp: wa ? `https://wa.me/${wa.startsWith('20') ? wa : `20${wa.replace(/^0/, '')}`}` : '',
    phone: String(settings.phone || ''),
  };
}
