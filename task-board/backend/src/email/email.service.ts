import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: Transporter;

  constructor(private readonly configService: ConfigService) {
    const email = this.configService.get<string>('MAIL_USER');
    const password = this.configService.get<string>('MAIL_PASSWORD');

    if (!email || !password) {
      throw new Error('MAIL_USER or MAIL_PASSWORD is missing');
    }

    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: email,
        pass: password,
      },
    });
  }

  async sendEmail(to: string, subject: string, html: string) {
    try {
      const result = await this.transporter.sendMail({
        from: this.configService.get<string>('MAIL_USER'),
        to,
        subject,
        html,
      });

      this.logger.log(`Email sent successfully to ${to}`);

      return {
        message: 'Email sent successfully',
        messageId: result.messageId,
      };
    } catch (error) {
      this.logger.error('Failed to send email', error);

      throw new InternalServerErrorException('Unable to send email');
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

  async verifyConnection() {
    try {
      await this.transporter.verify();

      return {
        message: 'Gmail SMTP connection successful',
      };
    } catch (error) {
      this.logger.error('Gmail SMTP connection failed', error);

      throw new InternalServerErrorException('Gmail SMTP connection failed');
    }
  }
}
