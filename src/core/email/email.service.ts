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
  private readonly logoUrl: string;
  private readonly isConfigured: boolean;

  constructor(private readonly configService: ConfigService) {
    this.brevoApiKey = this.configService.get<string>('email.brevoApiKey', '');
    this.fromName = this.configService.get<string>('email.fromName', 'bdEdunova');
    this.fromEmail = this.configService.get<string>('email.from', 'bdedunova@gmail.com');
    this.logoUrl = this.configService.get<string>('email.logoUrl', '');
    this.isConfigured = Boolean(this.brevoApiKey);

    if (this.isConfigured) {
      this.logger.log('Brevo HTTP email transport initialized.');
    } else {
      this.logger.warn(
        'BREVO_API_KEY not configured. Emails will be logged in development mock mode.',
      );
    }
  }

  private renderBrandHeader(): string {
    const logoBadge = this.logoUrl
      ? `<img src="${this.logoUrl}" alt="bdEdunova" width="40" height="40" style="display: block; border-radius: 10px; object-fit: cover;" />`
      : `<div style="width: 40px; height: 40px; border-radius: 10px; background-color: #14452f; text-align: center; line-height: 40px; font-size: 20px; color: #d4af37;">🎓</div>`;

    return `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom: 20px;">
        <tr>
          <td style="vertical-align: middle; padding-right: 12px;">
            ${logoBadge}
          </td>
          <td style="vertical-align: middle;">
            <span style="font-size: 20px; font-weight: 700; color: #14452f; letter-spacing: -0.3px;">bdEdunova</span>
          </td>
        </tr>
      </table>
    `;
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
          replyTo: { name: this.fromName, email: this.fromEmail },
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
    const subject = 'Verify your bdEdunova Account';
    const text = `Welcome to bdEdunova.\n\nYour email verification code is: ${otp}\nThis code will expire in ${ttlMinutes} minutes.\n\nIf you did not request this, please disregard this email.\n\n${this.fromEmail}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background-color: #ffffff;">
        ${this.renderBrandHeader()}
        <h2 style="color: #14452f; margin-top: 0;">Welcome to bdEdunova</h2>
        <p style="color: #334155; font-size: 15px; line-height: 1.5;">Thank you for registering. Please verify your email address using the following verification code:</p>
        <div style="text-align: center; margin: 28px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; padding: 12px 24px; background: #f1f5f9; border-radius: 8px; color: #0f172a; border: 1px dashed #cbd5e1; display: inline-block;">
            ${otp}
          </span>
        </div>
        <p style="color: #64748b; font-size: 14px;">This code is valid for <strong>${ttlMinutes} minutes</strong> and can only be used once.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px; margin-bottom: 4px;">If you did not create an account with bdEdunova, please disregard this email.</p>
        <p style="color: #94a3b8; font-size: 12px; margin: 0;">Support: ${this.fromEmail}</p>
      </div>
    `;

    return this.sendMail({ to: email, subject, text, html });
  }

  async sendPasswordResetOtp(email: string, otp: string, ttlMinutes: number): Promise<boolean> {
    const subject = 'Reset your bdEdunova Password';
    const text = `Your bdEdunova password reset code is: ${otp}\nThis code will expire in ${ttlMinutes} minutes.\n\nIf you did not request a password reset, your account is still secure.\n\n${this.fromEmail}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background-color: #ffffff;">
        ${this.renderBrandHeader()}
        <h2 style="color: #b91c1c; margin-top: 0;">Password Reset Request</h2>
        <p style="color: #334155; font-size: 15px; line-height: 1.5;">We received a request to reset your password for your bdEdunova account.</p>
        <div style="text-align: center; margin: 28px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; padding: 12px 24px; background: #fef2f2; border-radius: 8px; color: #991b1b; border: 1px dashed #fca5a5; display: inline-block;">
            ${otp}
          </span>
        </div>
        <p style="color: #64748b; font-size: 14px;">This code is valid for <strong>${ttlMinutes} minutes</strong> and can only be used once.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px; margin-bottom: 4px;">If you did not request a password reset, please change your credentials immediately or contact support.</p>
        <p style="color: #94a3b8; font-size: 12px; margin: 0;">Support: ${this.fromEmail}</p>
      </div>
    `;

    return this.sendMail({ to: email, subject, text, html });
  }
}
