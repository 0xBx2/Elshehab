import crypto from 'node:crypto';
import { prisma } from './db';

// حروف من غير اللي بتتلخبط مع بعضها (0/O, 1/I/L)
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** كود ولي الأمر: 8 حروف، عشوائي، ومش بيتكرر. */
export async function generateParentCode() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = Array.from(crypto.randomBytes(8))
      .map((byte) => ALPHABET[byte % ALPHABET.length])
      .join('');

    const taken = await prisma.user.findUnique({ where: { parentCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  throw new Error('مش قادر أولّد كود ولي أمر');
}
