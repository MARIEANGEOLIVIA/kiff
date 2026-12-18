import { Injectable, Logger } from '@nestjs/common';
import { env } from '../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Sends emails through Brevo's transactional API (https://developers.brevo.com) when BREVO_API_KEY is set.
 * Without a key (development), the message is written to the logs, verification link included.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async send(message: MailMessage): Promise<void> {
    const e = env();
    if (!e.BREVO_API_KEY || !e.EMAIL_FROM_ADDRESS) {
      this.logger.warn(`[email not sent: BREVO_API_KEY or EMAIL_FROM_ADDRESS missing] to=${message.to} subject="${message.subject}"\n${message.text}`);
      return;
    }
    const res = await fetch(BREVO_SEND_URL, {
      method: 'POST',
      headers: { 'api-key': e.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: e.EMAIL_FROM_NAME, email: e.EMAIL_FROM_ADDRESS },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      this.logger.error(`Brevo answered ${res.status}: ${await res.text().catch(() => '')}`);
      throw new Error('Email delivery failed');
    }
  }
}
