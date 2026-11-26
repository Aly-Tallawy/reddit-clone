const nodemailer = require('nodemailer');

// Sends an email. If SMTP isn't configured, prints it to the terminal instead,
// so the reset flow can be tested without any email account.
const sendEmail = async ({ to, subject, text, html }) => {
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