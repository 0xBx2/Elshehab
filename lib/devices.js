import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const DEVICE_COOKIE = 'elshehab-device';

/** مفتاح جهاز عشوائي (بيتحفظ في كوكي على المتصفح وفي حساب الطالب). */
export function newDeviceKey() {
  return crypto.randomBytes(18).toString('base64url');
}

/** مفتاح الجهاز الحالي من الكوكي (أو null). */
export async function currentDeviceKey() {
  const jar = await cookies();
  return jar.get(DEVICE_COOKIE)?.value || null;
}
