import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  constructor(private readonly config: ConfigService) {}

  async sendAccountLink(to: string, subject: string, heading: string, action: string, token: string) {
    const host = this.config.get<string>('SMTP_HOST');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');
    const from = this.config.get<string>('SMTP_FROM');
    const port = Number(this.config.get('SMTP_PORT', '587'));
    const appUrl = this.config.get<string>('PUBLIC_APP_URL');
    if (!host || !from || !appUrl) {
      throw new ServiceUnavailableException('Email delivery is not configured');
    }
    const transporter = nodemailer.createTransport({
      host, port, secure: this.config.get('SMTP_SECURE', 'false') === 'true',
      auth: user && pass ? { user, pass } : undefined,
    });
    const link = action === 'verify-email'\n      ? new URL('/v1/auth/verify-email', appUrl)\n      : new URL('/account/' + action, appUrl);
    link.searchParams.set('token', token);
    await transporter.sendMail({
      from, to, subject,
      text: heading + '\n' + link.toString() + '\nIf you did not request this, ignore this message.',
      html: '<main><h2>' + heading + '</h2><p><a href="' + link.toString() + '">Continue</a></p><p>If you did not request this, ignore this message.</p></main>',
    });
  }
}
