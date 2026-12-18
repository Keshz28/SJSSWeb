// Sign-up confirmation and password-reset emails over SMTP (as sjss-accounts).
import { createTransport } from 'nodemailer';

const smtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);

let transporter;
function mailer() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    });
  }
  return transporter;
}

/**
 * The site address used in email links. It comes from configuration, never from the
 * request's Host header, or an attacker could make reset links point elsewhere.
 */
export function appUrl() {
  const configured = process.env.APP_URL?.replace(/\/+$/, '');
  if (configured) return configured;
  if (process.env.NODE_ENV !== 'production') return 'http://localhost:4200';
  throw new Error('APP_URL is not configured. Set it to the site address, e.g. https://example.com.');
}

/** In production, fail before touching any account if email cannot be sent. */
export function assertMailReady() {
  if (process.env.NODE_ENV !== 'production') return;
  appUrl();
  if (!smtpConfigured()) throw new Error('Email delivery is not configured. Set the SMTP_* variables.');
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const FOOTER = 'SJ Sunrise Services website';

/**
 * Sends a plain notice (security alerts, backups). Without SMTP in development,
 * prints it instead. `attachments` follows nodemailer's format.
 */
export async function sendNotice({ to, subject, lines, attachments }) {
  const text = `${lines.join('\n\n')}\n\n${FOOTER}`;
  if (!smtpConfigured()) {
    console.log(`\n[email to ${to}] ${subject}\n${text}${attachments?.length ? `\n(+${attachments.length} attachment)` : ''}\n`);
    return;
  }
  await mailer().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html: lines.map((l) => `<p>${esc(l)}</p>`).join('') + `<p style="color:#666;font-size:13px">${FOOTER}</p>`,
    attachments,
  });
}

/** Sends a short email with one action link. Without SMTP in development, prints the link. */
export async function sendLinkEmail({ to, subject, intro, action, link }) {
  if (!smtpConfigured()) {
    console.log(`\n[email to ${to}] ${subject}\n${intro}\n${action}: ${link}\n`);
    return;
  }
  await mailer().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text: `${intro}\n\n${action}: ${link}\n\nIf you did not ask for this, you can ignore this email.\n\n${FOOTER}`,
    html: `<p>${esc(intro)}</p><p><a href="${esc(link)}">${esc(action)}</a></p>
      <p style="color:#666;font-size:13px">If you did not ask for this, you can ignore this email.<br>${FOOTER}</p>`,
  });
}
