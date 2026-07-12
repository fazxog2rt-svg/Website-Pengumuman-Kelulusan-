import { Request } from 'express';
import { createHash } from 'crypto';

export interface RequestMeta {
  ipAddress: string;
  userAgent: string;
  deviceFingerprint: string;
}

/**
 * Extracts client metadata used for security logging. The fingerprint is a
 * best-effort hash of UA + accept headers + ip — not a hard identity, but
 * useful for anomaly detection and device logging.
 */
export function getRequestMeta(req: Request): RequestMeta {
  const ipAddress =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  const userAgent = (req.headers['user-agent'] as string) || 'unknown';
  const fingerprintSource = [
    userAgent,
    req.headers['accept-language'] || '',
    req.headers['accept-encoding'] || '',
    ipAddress,
  ].join('|');
  const deviceFingerprint = createHash('sha256').update(fingerprintSource).digest('hex').slice(0, 32);
  return { ipAddress, userAgent, deviceFingerprint };
}
