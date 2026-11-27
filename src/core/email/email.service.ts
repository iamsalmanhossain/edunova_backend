import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly brevoApiKey: string;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly isConfigured: boolean;

  constructor(private readonly configService: ConfigService) {
    this.brevoApiKey = this.configService.get<string>('email.brevoApiKey', '');
    this.fromName = this.configService.get<string>('email.fromName', 'Edunova IMS');
    this.fromEmail = this.configService.get<string>('email.from', 'no-reply@edunova.ac.bd');
    this.isConfigured = Boolean(this.brevoApiKey);

    if (this.isConfigured) {
      this.logger.log('Brevo HTTP email transport initialized.');
    } else {
      this.logger.warn(
        'BREVO_API_KEY not configured. Emails will be logged in development mock mode.',
      );
    }
  }

  async sendMail(options: SendMailOptions): Promise<boolean> {
    if (!this.isConfigured) {
      this.logger.log(
        `[DEV MOCK EMAIL] To: ${options.to} | Subject: ${options.subject}`,
      );
      return true;
    }

    try {
      const response = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': this.brevoApiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: this.fromName, email: this.fromEmail },
          to: [{ email: options.to }],
          subject: options.subject,
          htmlContent: options.html,
          textContent: options.text,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        this.logger.error(
          `Brevo API error (${response.status}) sending email to ${options.to}: ${errorBody}`,
        );
        return false;
      }

      this.logger.log(
        `Email dispatched successfully to: ${options.to} | Subject: ${options.subject}`,
      );
      return true;
    } catch (error: any) {
      this.logger.error(`Failed to send email to ${options.to}: ${error.message}`);
      return false;
    }
  }

  async sendVerificationOtp(email: string, otp: string, ttlMinutes: number): Promise<boolean> {
    const subject = 'Verify your Edunova Account';
    const text = `Welcome to Edunova Institute Management System.\n\nYour email verification code is: ${otp}\nThis code will expire in ${ttlMinutes} minutes.\n\nIf you did not request this, please disregard this email.`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #1e3a8a;">Welcome to Edunova IMS</h2>
        <p>Thank you for registering. Please verify your email address using the following verification code:</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; padding: 12px 24px; background: #f1f5f9; border-radius: 6px; color: #0f172a; border: 1px dashed #cbd5e1;">
            ${otp}
          </span>
        </div>
        <p style="color: #64748b; font-size: 14px;">This code is valid for <strong>${ttlMinutes} minutes</strong> and can only be used once.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px;">If you did not create an account with Edunova, please disregard this email.</p>
      </div>
    `;

    return this.sendMail({ to: email, subject, text, html });
  }

  async sendPasswordResetOtp(email: string, otp: string, ttlMinutes: number): Promise<boolean> {
    const subject = 'Reset your Edunova Password';
    const text = `Your Edunova password reset code is: ${otp}\nThis code will expire in ${ttlMinutes} minutes.\n\nIf you did not request a password reset, your account is still secure.`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #b91c1c;">Password Reset Request</h2>
        <p>We received a request to reset your password for your Edunova IMS account.</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; padding: 12px 24px; background: #fef2f2; border-radius: 6px; color: #991b1b; border: 1px dashed #fca5a5;">
            ${otp}
          </span>
        </div>
        <p style="color: #64748b; font-size: 14px;">This code is valid for <strong>${ttlMinutes} minutes</strong> and can only be used once.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px;">If you did not request a password reset, please change your credentials immediately or contact your administrator.</p>
      </div>
    `;

    return this.sendMail({ to: email, subject, text, html });
  }
}
