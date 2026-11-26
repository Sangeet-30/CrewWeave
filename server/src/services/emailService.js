import '../config/env.js';
import nodemailer from 'nodemailer';
import { getAllowedOrigins } from '../config/cors.js';

const SMTP_HOST = process.env.SMTP_HOST || process.env.EMAIL_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT) || 587;
const SMTP_USER = process.env.SMTP_USER || process.env.EMAIL_USER;
const SMTP_PASS = process.env.SMTP_PASS || process.env.EMAIL_PASSWORD;

export const isEmailConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

let transporter = null;

if (isEmailConfigured) {
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: process.env.SMTP_SECURE === 'true' || SMTP_PORT === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    tls: {
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
  });
}

export const escapeHtml = (str) => {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

export const validateResetUrl = (resetUrl) => {
  if (!resetUrl) return false;
  try {
    const parsed = new URL(resetUrl);
    const trustedOrigins = getAllowedOrigins();
    return trustedOrigins.includes(parsed.origin.toLowerCase());
  } catch (_) {
    return false;
  }
};

/**
 * Sends password reset email using configured SMTP provider
 */
export const sendPasswordResetEmail = async ({ to, name, resetUrl }) => {
  if (!validateResetUrl(resetUrl)) {
    throw new Error('[Email Security Error] Reset URL origin is not within trusted frontend origins.');
  }

  const safeName = escapeHtml(name || 'there');
  const safeTo = escapeHtml(to);
  const safeResetUrl = escapeHtml(resetUrl);

  if (!isEmailConfigured) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(
        `\n[Email Service Notice] SMTP credentials unconfigured. For development testing, reset URL is:\n  👉 ${resetUrl}\n`
      );
      return {
        sent: false,
        devNotice: 'SMTP is unconfigured in development. Use devResetLink.',
        resetUrl,
      };
    }

    console.error(
      '[Email Service Error] Cannot dispatch password reset email: SMTP configuration missing in production.'
    );
    return { sent: false };
  }

  const from = process.env.EMAIL_FROM || `CrewWeave <${SMTP_USER}>`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7f5ff; margin: 0; padding: 24px; color: #151321; }
        .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 32px; border: 1px solid #ede8ff; }
        .logo { font-size: 22px; font-weight: 800; color: #6847E8; margin-bottom: 20px; }
        .title { font-size: 18px; font-weight: 700; margin-bottom: 12px; color: #151321; }
        .text { font-size: 14px; line-height: 1.6; color: #4b5563; margin-bottom: 24px; }
        .button { display: inline-block; background-color: #6847E8; color: #ffffff !important; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 24px; border-radius: 8px; }
        .footer { font-size: 12px; color: #9ca3af; margin-top: 32px; border-top: 1px solid #ede8ff; padding-top: 16px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="logo">CrewWeave</div>
        <div class="title">Reset Your CrewWeave Password</div>
        <p class="text">Hello ${safeName},</p>
        <p class="text">We received a request to reset your password for your CrewWeave account (${safeTo}). Click the button below to choose a new password. This link is single-use and will expire in 1 hour.</p>
        <p><a href="${safeResetUrl}" class="button" target="_blank">Reset Password</a></p>
        <p class="text" style="font-size: 12px; margin-top: 24px;">If you didn't request a password reset, you can safely ignore this email.</p>
        <div class="footer">
          CrewWeave Collaborative Workspace Platform &bull; Secure Authentication
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `
Hello ${name || 'there'},

We received a request to reset your password for your CrewWeave account (${to}).
Open the following link to choose a new password (valid for 1 hour):

${resetUrl}

If you didn't request a password reset, you can safely ignore this message.
`;

  const info = await transporter.sendMail({
    from,
    to,
    subject: 'Reset your CrewWeave password',
    text,
    html,
  });

  return { sent: true, messageId: info.messageId };
};
