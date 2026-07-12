import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import * as argon2 from 'argon2';

/**
 * Cryptography helpers used across the app:
 *  - password hashing (Argon2id)
 *  - AES-256-GCM symmetric encryption for sensitive columns
 *  - HMAC-SHA256 for deterministic, indexable token lookups
 *  - secure random token generation
 */
@Injectable()
export class CryptoService {
  private readonly key: Buffer;

  constructor(private readonly config: ConfigService) {
    const hex = this.config.get<string>('encryptionKey')!;
    // Derive a stable 32-byte key even if the provided value is short.
    this.key = createHash('sha256').update(hex).digest();
  }

  // ---- Passwords ----------------------------------------------------------
  hashPassword(plain: string): Promise<string> {
    return argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  }

  verifyPassword(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain).catch(() => false);
  }

  // ---- Deterministic hash (for token lookups / fingerprints) --------------
  hmac(value: string): string {
    return createHmac('sha256', this.key).update(value).digest('hex');
  }

  sha256(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  // ---- AES-256-GCM --------------------------------------------------------
  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
  }

  decrypt(payload: string): string {
    const [ivB64, tagB64, dataB64] = payload.split('.');
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  // ---- Signing (for QR verification payloads) -----------------------------
  sign(value: string): string {
    return createHmac('sha256', this.key).update(value).digest('base64url');
  }

  verifySignature(value: string, signature: string): boolean {
    const expected = this.sign(value);
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  // ---- Random generation --------------------------------------------------
  /** Alphanumeric token, mixed case + digits, cryptographically secure. */
  randomToken(length = 16): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
    return out;
  }

  randomHex(bytes = 32): string {
    return randomBytes(bytes).toString('hex');
  }
}
