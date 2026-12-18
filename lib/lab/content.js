/**
 * محتوى المعمل من قاعدة البيانات، مع رجوع لملفات الكود لو الجدول فاضي.
 * كل قسم بيعرّف: اسمه للعرض، مصدره في الكود، ومفتاحه الثابت (itemId).
 * الترتيب في القاعدة هو المرجع، وأي عنصر جديد في الكود ولسه مش في القاعدة
 * بيتضاف في الآخر — عشان تحديث المحتوى في الكود مايضيعش.
 */

import { prisma } from '@/lib/db';
import { ELEMENTS } from './elements';
import { REACTIONS } from './reactions';
import { FLASHCARDS } from './flashcards';
import { DICTIONARY } from './dictionary';
import { MOLECULES } from './molecules';
import { DIAGRAMS } from './diagrams';
import { SUBSTANCES } from './properties';

export const LAB_CONTENT_SECTIONS = {
  elements: {
    label: 'الجدول الدوري',
    code: () => ELEMENTS,
    key: (item) => String(item.z),
    title: (item) => `${item.symbol} — ${item.ar}`,
  },
  reactions: {
    label: 'مكتبة التفاعلات',
    code: () => REACTIONS,
    key: (item) => String(item.id),
    title: (item) => item.title,
  },
  flashcards: {
    label: 'الكروت التعليمية',
    code: () => FLASHCARDS,
    key: (item) => String(item.id),
    title: (item) => item.front,
  },
  dictionary: {
    label: 'قاموس الكيمياء',
    code: () => DICTIONARY,
    key: (item) => String(item.id),
    title: (item) => `${item.ar} — ${item.en}`,
  },
  structures: {
    label: 'بنية الجزيئات',
    code: () => MOLECULES,
    key: (item) => String(item.id),
    title: (item) => item.ar || item.en || item.id,
  },
  diagrams: {
    label: 'الرسومات التوضيحية',
    code: () => DIAGRAMS,
    key: (item) => String(item.id),
    title: (item) => item.title || item.ar || item.id,
  },
  properties: {
    label: 'مستكشف الخواص',
    code: () => SUBSTANCES,
    key: (item) => String(item.id),
    title: (item) => item.ar,
  },
};

export const LAB_CONTENT_KEYS = Object.keys(LAB_CONTENT_SECTIONS);

/** محتوى القسم من الكود زي ما هو — بيستخدمه سكربت الترحيل والاختبارات. */
export function codeSection(section) {
  const def = LAB_CONTENT_SECTIONS[section];
  return def ? def.code() : [];
}

/**
 * محتوى القسم للعرض: صفوف القاعدة بالترتيب (من غير المخفي)،
 * وأي عنصر في الكود لسه ماترحّلش بيتضاف في الآخر.
 */
export async function loadLabSection(section) {
  const def = LAB_CONTENT_SECTIONS[section];
  if (!def) return [];

  const rows = await prisma.labItem.findMany({
    where: { section },
    orderBy: [{ sortOrder: 'asc' }, { itemId: 'asc' }],
    select: { itemId: true, data: true, isHidden: true },
  });

  const code = def.code();
  if (!rows.length) return code;

  const items = [];
  for (const row of rows) {
    if (row.isHidden) continue;
    try {
      items.push(JSON.parse(row.data));
    } catch {
      // صف تالف مايكسرش الصفحة — بنكمّل
    }
  }

  const known = new Set(rows.map((row) => row.itemId));
  for (const item of code) {
    if (!known.has(def.key(item))) items.push(item);
  }
  return items;
}

/** نفس الشيء لكن من غير فلترة المخفي — شاشة اللوحة بتعرض كل حاجة. */
export async function loadLabSectionAdmin(section) {
  const def = LAB_CONTENT_SECTIONS[section];
  if (!def) return { def: null, rows: [], missing: [] };

  const rows = await prisma.labItem.findMany({
    where: { section },
    orderBy: [{ sortOrder: 'asc' }, { itemId: 'asc' }],
  });
  const known = new Set(rows.map((row) => row.itemId));
  const missing = def.code().filter((item) => !known.has(def.key(item)));

  return { def, rows, missing };
}
