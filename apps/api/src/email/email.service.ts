import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async sendPasswordResetEmail(
    email: string,
    resetUrl: string,
  ): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;

    if (!apiKey || !from) {
      this.logger.warn(
        'Password reset email not sent: Resend email configuration is missing.',
      );
      return false;
    }

    const resend = new Resend(apiKey);

    try {
      const { error } = await resend.emails.send({
        from,
        to: email,
        subject: 'Reset your Elroi Events password',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; color: #3a1f26;">
            <h2>Reset your password</h2>
            <p>We received a request to reset your Elroi Events password.</p>
            <p>
              <a href="${resetUrl}"
                 style="display: inline-block; padding: 12px 22px; background: #3a1f26; color: #ffffff; text-decoration: none; border-radius: 6px;">
                Reset Password
              </a>
            </p>
            <p>This link expires in 30 minutes and can only be used once.</p>
            <p>If you did not request this change, you can ignore this email.</p>
            <p>Elroi Events</p>
          </div>
        `,
        text: `Reset your Elroi Events password using this link: ${resetUrl}\n\nThis link expires in 30 minutes and can only be used once. If you did not request this change, ignore this email.`,
      });

      if (error) {
        this.logger.error(`Resend delivery error: ${error.message}`);
        return false;
      }

      return true;
    } catch (error: unknown) {
      this.logger.error(
        'Unable to send password reset email.',
        error instanceof Error ? error.stack : undefined,
      );
      return false;
    }
  }
}
