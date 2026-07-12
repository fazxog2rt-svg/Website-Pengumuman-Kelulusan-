export interface SendResult {
  providerId?: string;
  ok: boolean;
  error?: string;
}

export interface WhatsappProvider {
  readonly name: string;
  /** Whether the provider is configured and connected. */
  isReady(): Promise<boolean>;
  send(toNumber: string, message: string): Promise<SendResult>;
}
