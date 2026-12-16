import crypto from 'node:crypto';

/**
 * توليد أكواد من مصدر تشفيري — مفيش تسلسل ولا وقت ولا أي حاجة من رقم صف في القاعدة.
 * الحروف المستبعدة: 0 O 1 I L (بتتلخبط في الطباعة والكتابة).
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateCode(length = 12) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  }
  return out; // بيتخزن من غير شرطات، وبيتعرض مجمّع للقراءة
}
