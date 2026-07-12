import { Logger } from '@nestjs/common';
import { WhatsappProvider, SendResult } from './provider.interface';

/**
 * Meta WhatsApp Cloud API provider. Uses the Graph API over HTTPS.
 * Requires WHATSAPP_CLOUD_TOKEN and WHATSAPP_CLOUD_PHONE_ID.
 */
export class CloudProvider implements WhatsappProvider {
  readonly name = 'cloud';
  private readonly logger = new Logger('WhatsAppCloud');

  constructor(
    private readonly token: string,
    private readonly phoneId: string,
  ) {}

  async isReady(): Promise<boolean> {
    return Boolean(this.token && this.phoneId);
  }

  private normalize(number: string): string {
    let n = number.replace(/[^\d]/g, '');
    if (n.startsWith('0')) n = '62' + n.slice(1); // Indonesian local -> international
    return n;
  }

  async send(toNumber: string, message: string): Promise<SendResult> {
    if (!(await this.isReady())) return { ok: false, error: 'Cloud provider not configured' };
    try {
      const res = await fetch(`https://graph.facebook.com/v20.0/${this.phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: this.normalize(toNumber),
          type: 'text',
          text: { body: message },
        }),
      });
      const data: any = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
      }
      return { ok: true, providerId: data?.messages?.[0]?.id };
    } catch (err) {
      this.logger.error((err as Error).message);
      return { ok: false, error: (err as Error).message };
    }
  }
}
