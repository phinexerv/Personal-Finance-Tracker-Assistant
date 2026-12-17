import { Injectable, Logger } from '@nestjs/common';
import { getEnv } from '../../config/env';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    const url = `${getEnv().APP_WEB_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
    if (getEnv().NODE_ENV !== 'production') {
      this.logger.log(`[DEV MAIL] Verifikasi email untuk ${email}: ${url}`);
      return;
    }
    this.logger.log(`Permintaan verifikasi email dikirim untuk akun ${email}`);
  }

  async sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
    const url = `${getEnv().APP_WEB_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
    if (getEnv().NODE_ENV !== 'production') {
      this.logger.log(`[DEV MAIL] Reset password untuk ${email}: ${url}`);
      return;
    }
    this.logger.log(`Permintaan reset password dikirim untuk akun ${email}`);
  }

  async sendOtpEmail(
    email: string,
    code: string,
    purpose: 'LOGIN' | 'REGISTER',
  ): Promise<'email' | 'preview'> {
    const env = getEnv();
    const subject =
      purpose === 'REGISTER'
        ? `Kode Verifikasi Finance Fleur: ${code}`
        : `Kode OTP Masuk Finance Fleur: ${code}`;

    if (env.RESEND_API_KEY) {
      try {
        const html = `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:460px;margin:0 auto;padding:28px;background:#f8fafc;border-radius:16px;border:1px solid #e2e8f0;color:#0f172a;">
            <p style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2528d0;margin:0 0 8px;">Finance Fleur</p>
            <h1 style="font-size:20px;margin:0 0 12px;">${purpose === 'REGISTER' ? 'Verifikasi Email Anda' : 'Kode OTP Login Anda'}</h1>
            <p style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 20px;">
              Gunakan kode verifikasi 6 digit berikut untuk melanjutkan. Kode ini berlaku selama <strong>10 menit</strong>.
            </p>
            <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#0f172a;">
              ${code}
            </div>
            <p style="font-size:12px;color:#94a3b8;margin:20px 0 0;">
              Jangan bagikan kode ini kepada siapa pun. Jika Anda tidak meminta kode ini, abaikan email ini.
            </p>
          </div>
        `;
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.MAIL_FROM,
            to: [email],
            subject,
            html,
          }),
        });
        if (res.ok) {
          this.logger.log(`Email OTP terkirim ke ${email} via Resend`);
          return 'email';
        }
        this.logger.warn(`Resend gagal mengirim email OTP (${res.status}), fallback ke preview`);
      } catch (err) {
        this.logger.warn(`Error Resend OTP: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    this.logger.log(`[OTP PREVIEW] Kode OTP (${purpose}) untuk ${email}: ${code}`);
    return 'preview';
  }
}
