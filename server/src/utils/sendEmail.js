const nodemailer = require('nodemailer');

// Sends an email in one of three ways, chosen by the settings in .env:
//   1. BREVO_API_KEY set -> Brevo's web API over HTTPS (port 443).
//      Needed on Render's free plan, which blocks the SMTP ports 465 and 587.
//   2. SMTP_HOST set     -> a normal SMTP server (Gmail, Outlook...).
//   3. Neither           -> prints it to the terminal instead, so the reset
//      and signup flows can be tested without any email account.

// "Reddit Clone <no-reply@site.dev>" -> { name: "Reddit Clone", email: "no-reply@site.dev" }
const parseFrom = (from = '') => {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].trim() || undefined, email: match[2].trim() };
  return { email: from.trim() };
};

const sendWithBrevo = async ({ to, subject, text, html }) => {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: parseFrom(process.env.EMAIL_FROM),
      to: [{ email: to }],
      subject,
      textContent: text,
      ...(html && { htmlContent: html }),
    }),
  });

  if (!res.ok) {
    // Log Brevo's reason for us, but never show it to the visitor.
    const detail = await res.text().catch(() => '');
    console.error(`Brevo email failed (${res.status}): ${detail}`);
    throw new Error('Email could not be sent');
  }
};

const sendEmail = async ({ to, subject, text, html }) => {
  if (process.env.BREVO_API_KEY) {
    await sendWithBrevo({ to, subject, text, html });
    return;
  }

  if (!process.env.SMTP_HOST) {
    console.log('\n========== DEV EMAIL (not actually sent) ==========');
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(text);
    console.log('===================================================\n');
    return;
  }

  const port = Number(process.env.SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,          // 465 = SSL from the start; 587 = STARTTLS upgrade
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transporter.sendMail({ from: process.env.EMAIL_FROM, to, subject, text, html });
};

module.exports = sendEmail;