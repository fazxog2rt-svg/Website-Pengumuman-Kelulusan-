import { Logger } from '@nestjs/common';
import { join } from 'path';
import { WhatsappProvider, SendResult } from './provider.interface';

/**
 * Self-hosted WhatsApp via Baileys. The library is an optional dependency and
 * is imported lazily so the API runs even when it isn't installed. Pairing is
 * done by scanning the QR printed to the server logs on first connect.
 */
export class BaileysProvider implements WhatsappProvider {
  readonly name = 'baileys';
  private readonly logger = new Logger('WhatsAppBaileys');
  private sock: any = null;
  private connected = false;
  private connecting = false;

  constructor(private readonly sessionDir: string) {}

  async isReady(): Promise<boolean> {
    if (this.connected) return true;
    await this.connect();
    return this.connected;
  }

  private async connect(): Promise<void> {
    if (this.connecting || this.connected) return;
    this.connecting = true;
    try {
      // Lazy import — only loaded when Baileys is actually used/installed.
      const baileys = await import('@whiskeysockets/baileys').catch(() => null);
      if (!baileys) {
        this.logger.warn('@whiskeysockets/baileys is not installed; WhatsApp sending disabled.');
        return;
      }
      const { makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion } = baileys as any;
      const { state, saveCreds } = await useMultiFileAuthState(join(process.cwd(), this.sessionDir));
      const { version } = await fetchLatestBaileysVersion();

      this.sock = makeWASocket({ version, auth: state, printQRInTerminal: true });
      this.sock.ev.on('creds.update', saveCreds);
      this.sock.ev.on('connection.update', (update: any) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'open') {
          this.connected = true;
          this.logger.log('WhatsApp (Baileys) connected.');
        } else if (connection === 'close') {
          this.connected = false;
          const shouldReconnect =
            lastDisconnect?.error?.output?.statusCode !== 401; // not logged out
          this.logger.warn(`WhatsApp connection closed. reconnect=${shouldReconnect}`);
          if (shouldReconnect) {
            this.connecting = false;
            void this.connect();
          }
        }
      });
    } catch (err) {
      this.logger.error(`Baileys connect failed: ${(err as Error).message}`);
    } finally {
      this.connecting = false;
    }
  }

  private jid(number: string): string {
    let n = number.replace(/[^\d]/g, '');
    if (n.startsWith('0')) n = '62' + n.slice(1);
    return `${n}@s.whatsapp.net`;
  }

  async send(toNumber: string, message: string): Promise<SendResult> {
    if (!(await this.isReady()) || !this.sock) {
      return { ok: false, error: 'Baileys not connected' };
    }
    try {
      const sent = await this.sock.sendMessage(this.jid(toNumber), { text: message });
      return { ok: true, providerId: sent?.key?.id };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }
}
