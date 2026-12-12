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
    // Integrasi SMTP / provider email produksi dapat dipasang di sini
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
}
