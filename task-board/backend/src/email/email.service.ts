import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const BREVO_SEND_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const BREVO_ACCOUNT_ENDPOINT = 'https://api.brevo.com/v3/account';
const BREVO_TIMEOUT_MS = 10_000;

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiKey: string;
  private readonly senderEmail: string;
  private readonly senderName: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('BREVO_API_KEY') ?? '';
    this.senderEmail = this.configService.get<string>('MAIL_FROM') ?? '';
    this.senderName =
      this.configService.get<string>('MAIL_FROM_NAME') ?? 'Task Board';

    if (!this.apiKey || !this.senderEmail) {
      throw new Error('BREVO_API_KEY or MAIL_FROM is missing');
    }
  }

  async sendEmail(to: string, subject: string, html: string) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), BREVO_TIMEOUT_MS);

    try {
      const response = await fetch(BREVO_SEND_ENDPOINT, {
        method: 'POST',
        headers: {
          'api-key': this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { email: this.senderEmail, name: this.senderName },
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Brevo API error ${response.status}: ${detail}`);
      }

      const result = (await response.json()) as { messageId?: string };

      this.logger.log(`Email sent successfully to ${to}`);

      return {
        message: 'Email sent successfully',
        messageId: result.messageId,
      };
    } catch (error) {
      this.logger.error('Failed to send email', error);

      throw new InternalServerErrorException('Unable to send email');
    } finally {
      clearTimeout(timeout);
    }
  }

  async sendVerificationOtpEmail(to: string, otp: string, expiresAt: Date) {
    const formattedExpiry = expiresAt.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const html = `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:30px 15px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
          <div style="max-width:520px;margin:0 auto;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
            <div style="background-color:#1f2937;padding:28px 24px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:23px;">Verify your email</h1>
            </div>
            <div style="padding:30px 25px;">
              <p style="color:#4b5563;font-size:15px;line-height:1.7;margin-top:0;">
                Use this OTP to verify your email address:
              </p>
              <div style="text-align:center;margin:28px 0;">
                <div style="display:inline-block;background:#f3f4f6;border:1px solid #d1d5db;border-radius:10px;padding:16px 24px;font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;">
                  ${otp}
                </div>
              </div>
              <p style="color:#4b5563;font-size:14px;line-height:1.7;">
                This OTP expires on <strong>${formattedExpiry}</strong>.
              </p>
              <p style="color:#9ca3af;font-size:12px;line-height:1.6;margin-bottom:0;">
                If you did not create an account, you can ignore this email.
              </p>
            </div>
          </div>
        </body>
      </html>
    `;

    return this.sendEmail(to, 'Verify your email address', html);
  }

  async sendPasswordResetOtpEmail(to: string, otp: string, expiresAt: Date) {
    const formattedExpiry = expiresAt.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const html = `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:30px 15px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
          <div style="max-width:520px;margin:0 auto;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
            <div style="background-color:#1f2937;padding:28px 24px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:23px;">Reset your password</h1>
            </div>
            <div style="padding:30px 25px;">
              <p style="color:#4b5563;font-size:15px;line-height:1.7;margin-top:0;">
                Use this one-time code to reset your TaskBoard password:
              </p>
              <div style="text-align:center;margin:28px 0;">
                <div style="display:inline-block;background:#f3f4f6;border:1px solid #d1d5db;border-radius:10px;padding:16px 24px;font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;">
                  ${otp}
                </div>
              </div>
              <p style="color:#4b5563;font-size:14px;line-height:1.7;">
                This password reset code expires on <strong>${formattedExpiry}</strong>.
              </p>
              <p style="color:#9ca3af;font-size:12px;line-height:1.6;margin-bottom:0;">
                If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
              </p>
            </div>
          </div>
        </body>
      </html>
    `;

    return this.sendEmail(to, 'Reset your password', html);
  }

  async sendInvitationEmail(
    to: string,
    organizationName: string,
    invitationId: string,
    expiresAt: Date,
  ) {
    const frontendUrl = this.configService
      .get<string>('FRONTEND_URL')
      ?.replace(/\/$/, '');

    if (!frontendUrl) {
      throw new Error('FRONTEND_URL is missing');
    }

    const encodedId = encodeURIComponent(invitationId);

    const acceptUrl = `${frontendUrl}/invitations?invitationId=${encodedId}&action=accept`;

    const rejectUrl = `${frontendUrl}/invitations?invitationId=${encodedId}&action=reject`;

    const safeOrganizationName = organizationName
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const formattedExpiry = expiresAt.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const html = `
      <!DOCTYPE html>
      <html>
        <body style="
          margin: 0;
          padding: 30px 15px;
          background-color: #f4f5f7;
          font-family: Arial, Helvetica, sans-serif;
        ">
          <div style="
            max-width: 520px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 12px;
            overflow: hidden;
            border: 1px solid #e5e7eb;
          ">

            <div style="
              background-color: #1f2937;
              padding: 28px 24px;
              text-align: center;
            ">
              <h1 style="
                margin: 0;
                color: #ffffff;
                font-size: 23px;
              ">
                Organization Invitation
              </h1>
            </div>

            <div style="padding: 30px 25px;">

              <h2 style="
                color: #111827;
                font-size: 21px;
                margin-top: 0;
              ">
                You're invited!
              </h2>

              <p style="
                color: #4b5563;
                font-size: 15px;
                line-height: 1.7;
              ">
                You have been invited to join
                <strong>${safeOrganizationName}</strong>.
              </p>

              <p style="
                color: #4b5563;
                font-size: 14px;
                line-height: 1.7;
              ">
                Review your invitation and choose whether you
                would like to join this organization.
              </p>

              <div style="
                background-color: #f9fafb;
                border-radius: 8px;
                padding: 15px;
                margin: 22px 0;
              ">
                <p style="
                  margin: 0;
                  color: #6b7280;
                  font-size: 13px;
                ">
                  Invitation expires on
                </p>

                <p style="
                  margin: 6px 0 0;
                  color: #111827;
                  font-size: 14px;
                  font-weight: bold;
                ">
                  ${formattedExpiry}
                </p>
              </div>

              <div style="text-align: center; margin: 28px 0;">

                <a href="${acceptUrl}" style="
                  display: inline-block;
                  background-color: #2563eb;
                  color: #ffffff;
                  text-decoration: none;
                  padding: 13px 25px;
                  border-radius: 7px;
                  font-size: 14px;
                  font-weight: bold;
                  margin: 5px;
                ">
                  Accept Invitation
                </a>

                <a href="${rejectUrl}" style="
                  display: inline-block;
                  background-color: #ffffff;
                  color: #dc2626;
                  text-decoration: none;
                  padding: 12px 25px;
                  border: 1px solid #dc2626;
                  border-radius: 7px;
                  font-size: 14px;
                  font-weight: bold;
                  margin: 5px;
                ">
                  Reject Invitation
                </a>

              </div>

              <p style="
                color: #9ca3af;
                font-size: 12px;
                line-height: 1.6;
                text-align: center;
              ">
                You will need to log in and confirm your choice
                on the application.
              </p>

            </div>

            <div style="
              background-color: #f9fafb;
              padding: 18px;
              text-align: center;
              border-top: 1px solid #e5e7eb;
            ">
              <p style="
                margin: 0;
                color: #9ca3af;
                font-size: 12px;
              ">
                This is an automated email. Please do not reply.
              </p>
            </div>

          </div>
        </body>
      </html>
    `;

    return this.sendEmail(to, `Invitation to join ${organizationName}`, html);
  }

  async sendProjectInvitationEmail(
    to: string,
    projectName: string,
    invitedByName: string,
    invitationId: string,
    token: string,
    expiresAt: Date,
  ) {
    const frontendUrl = this.configService
      .get<string>('FRONTEND_URL')
      ?.replace(/\/$/, '');

    if (!frontendUrl) {
      throw new Error('FRONTEND_URL is missing');
    }

    const invitationUrl = new URL('/project-invitations', frontendUrl);
    invitationUrl.searchParams.set('invitationId', invitationId);
    invitationUrl.searchParams.set('token', token);
    invitationUrl.searchParams.set('action', 'accept');

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const safeProjectName = escapeHtml(projectName);
    const safeInvitedByName = escapeHtml(invitedByName);
    const formattedExpiry = expiresAt.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const html = `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:30px 15px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
          <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
            <div style="background:#5144c8;padding:28px 24px;text-align:center;">
              <h1 style="margin:0;color:#fff;font-size:23px;">Project invitation</h1>
            </div>
            <div style="padding:30px 25px;color:#4b5563;line-height:1.7;">
              <h2 style="margin-top:0;color:#111827;">You're invited to collaborate</h2>
              <p><strong>${safeInvitedByName}</strong> invited you to the personal project <strong>${safeProjectName}</strong>.</p>
              <p>Accepting gives you access to this project only. It does not add you to the owner's organization or personal workspace.</p>
              <p style="text-align:center;margin:28px 0;">
                <a href="${invitationUrl.toString()}" style="display:inline-block;background:#5144c8;color:#fff;text-decoration:none;padding:13px 25px;border-radius:7px;font-weight:bold;">Review invitation</a>
              </p>
              <p style="font-size:13px;color:#6b7280;">This invitation expires on ${escapeHtml(formattedExpiry)}. Sign in or create an account using this invited email address to accept.</p>
            </div>
            <div style="background:#f9fafb;padding:18px;text-align:center;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:12px;">This is an automated email. Please do not reply.</div>
          </div>
        </body>
      </html>
    `;

    return this.sendEmail(to, `Invitation to ${projectName}`, html);
  }

  async verifyConnection() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), BREVO_TIMEOUT_MS);

    try {
      const response = await fetch(BREVO_ACCOUNT_ENDPOINT, {
        method: 'GET',
        headers: { 'api-key': this.apiKey, Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Brevo API error ${response.status}`);
      }

      return {
        message: 'Brevo API connection successful',
      };
    } catch (error) {
      this.logger.error('Brevo API connection failed', error);

      throw new InternalServerErrorException('Brevo API connection failed');
    } finally {
      clearTimeout(timeout);
    }
  }
}
