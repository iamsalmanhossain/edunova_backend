import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter;
  private isConfigured = false;
  private fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('email.host', '');
    const port = this.configService.get<number>('email.port', 587);
    const secure = this.configService.get<boolean>('email.secure', false);
    const user = this.configService.get<string>('email.user', '');
    const pass = this.configService.get<string>('email.password', '');
    const fromName = this.configService.get<string>('email.fromName', 'Edunova IMS');
    const from = this.configService.get<string>('email.from', 'no-reply@edunova.ac.bd');

    this.fromAddress = `"${fromName}" <${from}>`;

    if (host && user) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 8000,
      });
      this.isConfigured = true;
      this.logger.log(`SMTP transport initialized for host: ${host}`);
    } else {
      // Development mock transporter (logs delivery metadata without exposing sensitive secrets)
      this.transporter = nodemailer.createTransport({
        jsonTransport: true,
      });
      this.logger.warn(
        'SMTP_HOST not fully configured. Using JSON transport for development testing.',
      );
    }
  }

  async sendMail(options: SendMailOptions): Promise<boolean> {
    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });
      this.logger.log(`Email dispatched successfully to: ${options.to} | Subject: ${options.subject}`);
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
