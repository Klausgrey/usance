// Encrypts Google refresh tokens before they reach the database (AES-256-GCM). The user's id is
// part of the seal, so a token copied to another user's row can't be opened.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

export function createTokenBox(hexKey) {
  if (!/^[0-9a-f]{64}$/i.test(hexKey)) throw new Error('TOKEN_KEY must be 64 characters, using 0 to 9 and a to f');
  const key = Buffer.from(hexKey, 'hex');
  return {
    seal(text, userId) {
      const iv = randomBytes(12);
      const cipher = createCipheriv(ALGORITHM, key, iv).setAAD(Buffer.from(userId));
      const sealed = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64');
    },
    open(sealed, userId) {
      const data = Buffer.from(sealed, 'base64');
      const decipher = createDecipheriv(ALGORITHM, key, data.subarray(0, 12), { authTagLength: 16 })
        .setAAD(Buffer.from(userId)).setAuthTag(data.subarray(12, 28));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
    },
  };
}
