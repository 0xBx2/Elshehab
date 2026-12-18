/**
 * ترحيل محتوى المعمل من ملفات الكود لجدول LabItem.
 * آمن لو اشتغل أكتر من مرة: بيضيف الناقص بس ومابيلمسش صف موجود،
 * عشان تعديلات الأستاذ ماتضيعش لو المحتوى في الكود اتحدّث.
 */

import crypto from 'node:crypto';
import { prisma } from '@/lib/db';
import { LAB_CONTENT_SECTIONS, codeSection } from './content';

function hashItems(items) {
  const normalized = items.map((item) => JSON.stringify(item)).sort().join('\n');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export async function migrateLabContent({ dryRun = false, actorId = null } = {}) {
  const report = [];

  for (const [section, def] of Object.entries(LAB_CONTENT_SECTIONS)) {
    const code = codeSection(section);
    const existing = await prisma.labItem.findMany({ where: { section }, select: { itemId: true } });
    const known = new Set(existing.map((row) => row.itemId));
    const pending = code.filter((item) => !known.has(def.key(item)));

    if (!dryRun && pending.length) {
      for (const item of pending) {
        await prisma.labItem.create({
          data: {
            section,
            itemId: def.key(item),
            data: JSON.stringify(item),
            sortOrder: code.indexOf(item),
            updatedBy: actorId,
          },
        });
      }
    }

    const after = await prisma.labItem.findMany({ where: { section }, orderBy: { sortOrder: 'asc' } });
    const fromDb = after.map((row) => JSON.parse(row.data));
    const codeHash = hashItems(code);
    const dbHash = hashItems(fromDb);

    report.push({
      section,
      label: def.label,
      codeCount: code.length,
      dbCount: after.length,
      inserted: dryRun ? pending.length : pending.length,
      hidden: after.filter((row) => row.isHidden).length,
      codeHash,
      dbHash,
      ok: code.length === after.length && codeHash === dbHash,
    });
  }

  const totals = report.reduce((acc, row) => ({ code: acc.code + row.codeCount, db: acc.db + row.dbCount }), { code: 0, db: 0 });
  return { report, totals, ok: report.every((row) => row.ok) };
}
