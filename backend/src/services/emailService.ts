import nodemailer from 'nodemailer';
import { log } from '../utils/logger.js';

interface MailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

interface ApprovalMailPayload {
  requesterName: string;
  requesterEmail: string;
  requesterRole: string;
  requestId: string;
  prompt: string;
  sql: string;
  affectedTables: string;
  estimatedRows: number;
  riskLevel: string;
  createdAt: string;
  ipAddress: string;
}

function getAppBaseUrl() {
  return process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:5173';
}

function createTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USERNAME || process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user, pass }
  });
}

async function sendMailWithRetry(payload: MailPayload, attempts = 3) {
  const transporter = createTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USERNAME || process.env.SMTP_USER || 'no-reply@querycraft.local';

  if (!transporter) {
    log('email', 'SMTP not configured; email captured in development log.', {
      to: payload.to,
      subject: payload.subject,
      text: payload.text || payload.html.replace(/<[^>]+>/g, ' ')
    });
    return;
  }

  let lastError: any;
  for (let i = 0; i < attempts; i++) {
    try {
      await transporter.sendMail({ from, ...payload });
      log('email', `Sent "${payload.subject}" to ${payload.to}`);
      return;
    } catch (error) {
      lastError = error;
      log('email', `Attempt ${i + 1} failed for "${payload.subject}"`, error);
      await new Promise(resolve => setTimeout(resolve, 500 * (i + 1)));
    }
  }
  throw lastError;
}

// Simple dev mailer simulation
export async function sendVerificationEmail(email: string, token: string) {
  const verifyLink = `${getAppBaseUrl()}/verify-email?token=${token}`;
  await sendMailWithRetry({
    to: email,
    subject: 'Verify your QueryCraft AI Account',
    html: `<p>Verify your account: <a href="${verifyLink}">${verifyLink}</a></p>`,
    text: `Verify your account: ${verifyLink}`
  });
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const resetLink = `${getAppBaseUrl()}/reset-password?token=${token}`;
  await sendMailWithRetry({
    to: email,
    subject: 'Reset your QueryCraft AI Password',
    html: `<p>Reset your password: <a href="${resetLink}">${resetLink}</a></p>`,
    text: `Reset your password: ${resetLink}`
  });
}

export async function sendApprovalRequestEmail(to: string, payload: ApprovalMailPayload) {
  const baseUrl = getAppBaseUrl();
  const approveLink = `${baseUrl}/?approvalRequest=${encodeURIComponent(payload.requestId)}&action=approve`;
  const rejectLink = `${baseUrl}/?approvalRequest=${encodeURIComponent(payload.requestId)}&action=reject`;

  await sendMailWithRetry({
    to,
    subject: 'Database Modification Approval Required',
    html: `
      <div style="font-family:Arial,sans-serif;background:#f6f8fb;padding:24px;color:#18202f">
        <div style="max-width:720px;margin:0 auto;background:#fff;border:1px solid #dfe5ef;border-radius:8px;overflow:hidden">
          <div style="background:#101827;color:#fff;padding:18px 22px">
            <h2 style="margin:0;font-size:20px">Database Modification Approval Required</h2>
          </div>
          <div style="padding:22px">
            <p><strong>${payload.requesterName}</strong> requested approval for a database modification.</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px">
              ${[
                ['Requester Email', payload.requesterEmail],
                ['User Role', payload.requesterRole],
                ['Request ID', payload.requestId],
                ['Natural Language Prompt', payload.prompt || 'Manual SQL execution'],
                ['Affected Tables', payload.affectedTables || 'Unknown'],
                ['Estimated Rows', String(payload.estimatedRows)],
                ['Risk Level', payload.riskLevel],
                ['Date & Time', payload.createdAt],
                ['IP Address', payload.ipAddress]
              ].map(([label, value]) => `<tr><td style="padding:8px;border-bottom:1px solid #eef2f7;color:#5c667a">${label}</td><td style="padding:8px;border-bottom:1px solid #eef2f7"><strong>${value}</strong></td></tr>`).join('')}
            </table>
            <h3 style="font-size:15px;margin-top:20px">Generated SQL</h3>
            <pre style="white-space:pre-wrap;background:#101827;color:#d8f3ff;padding:14px;border-radius:6px;font-size:13px">${payload.sql}</pre>
            <div style="margin-top:22px">
              <a href="${approveLink}" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;margin-right:10px">Approve Request</a>
              <a href="${rejectLink}" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px">Reject Request</a>
            </div>
          </div>
        </div>
      </div>
    `,
    text: `Approval required for ${payload.requestId}\nRequester: ${payload.requesterName} <${payload.requesterEmail}>\nSQL: ${payload.sql}\nApprove: ${approveLink}\nReject: ${rejectLink}`
  });
}

export async function sendApprovalStatusEmail(to: string, subject: string, message: string) {
  await sendMailWithRetry({
    to,
    subject,
    html: `<div style="font-family:Arial,sans-serif;padding:20px"><p>${message}</p></div>`,
    text: message
  });
}
