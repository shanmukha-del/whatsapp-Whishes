import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { getHostSettingsRaw } from './settingsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COLLEGE_LOGO_PATH = path.resolve(__dirname, '../../assets/vemu-logo.jpg');

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildWishEmailHtml({ wish, hasPosterAttachment, hasCollegeLogo }) {
  const isBday = wish.eventType === 'birthday';
  const accent = isBday ? '#B51226' : '#9F1239';
  const badge = wish.profile?.badgeText || (isBday ? 'Birthday Celebration' : 'Anniversary Celebration');
  const paragraphs = String(wish.webMessage || '')
    .split(/\n\n+/)
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.7;color:#3f2e30;">${escapeHtml(p)}</p>`)
    .join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px 12px;background-color:#fdf8f2;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #f2e2d4;box-shadow:0 12px 35px rgba(181,18,38,0.08);">
    <div style="background:#103c6d;border-bottom:3px solid #f1ba3d;padding:16px 22px;color:#ffffff;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
        <tr>
          ${
            hasCollegeLogo
              ? `<td style="vertical-align:middle;padding-right:12px;">
                   <div style="background:#ffffff;border-radius:10px;padding:4px;display:inline-block;">
                     <img src="cid:vemu-college-logo" alt="VEMU Logo" width="50" style="display:block;border-radius:6px;" />
                   </div>
                 </td>`
              : ''
          }
          <td style="vertical-align:middle;">
            <div style="line-height:1;">
              <span style="font-family:Impact,'Arial Narrow',sans-serif;font-size:30px;font-weight:900;color:#f1ba3d;letter-spacing:1px;vertical-align:middle;">VEMU</span>
              <span style="display:inline-block;font-family:'Arial Narrow',Arial,sans-serif;font-size:13px;font-weight:800;color:#ffffff;line-height:1.05;margin-left:6px;vertical-align:middle;text-transform:uppercase;">INSTITUTE OF<br/>TECHNOLOGY</span>
            </div>
            <div style="margin-top:4px;font-size:9.5px;font-weight:700;letter-spacing:2.5px;color:#ffffff;text-transform:uppercase;">
              AUTONOMOUS INSTITUTION &bull; NBA | NAAC A+
            </div>
          </td>
        </tr>
      </table>
    </div>

    <div style="background:linear-gradient(135deg,${accent} 0%,#d97706 100%);padding:24px 24px;text-align:center;color:#ffffff;">
      <div style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,0.2);font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:10px;">
        ${escapeHtml(badge)}
      </div>
      <h1 style="margin:0;font-size:26px;line-height:1.25;font-weight:800;color:#fff8dc;">
        ${escapeHtml(wish.headline)}
      </h1>
    </div>

    ${
      hasPosterAttachment
        ? `<div style="padding:22px 24px 0;text-align:center;background:#fffaf5;">
             <img src="cid:vemu-wish-poster" alt="VEMU Celebration Poster" style="max-width:100%;width:440px;border-radius:14px;box-shadow:0 10px 24px rgba(0,0,0,0.12);" />
           </div>`
        : ''
    }

    <div style="padding:26px 28px;background:#ffffff;">
      ${paragraphs}

      <div style="margin:24px 0 12px;text-align:center;">
        <a href="${escapeHtml(wish.wishLink)}" target="_blank" style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#d97706,#f59e0b);color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;box-shadow:0 8px 20px rgba(217,119,6,0.28);">
          ✨ Open Your 3D Golden Celebration Page
        </a>
      </div>
      <p style="margin:8px 0 0;text-align:center;font-size:12px;color:#8a726d;">
        Or copy link: <a href="${escapeHtml(wish.wishLink)}" style="color:${accent};">${escapeHtml(wish.wishLink)}</a>
      </p>
    </div>

    <div style="padding:18px 24px;background:#fff8ef;border-top:1px solid #f4e6d8;text-align:center;">
      <p style="margin:0;font-size:13px;font-weight:700;color:${accent};">
        Best Wishes From Vemu Institute of Technology
      </p>
      <p style="margin:6px 0 0;font-size:11px;color:#8c7a75;">
        P. Kothakota, Tirupati - Chittoor Highway, Chittoor (Dt.), AP - 517112
      </p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Resolves active email mode cleanly.
 */
function resolveEmailMode(settings) {
  if (settings.emailMode === 'apps_script' && settings.appsScriptUrl) return 'apps_script';
  if (settings.emailMode === 'brevo' && settings.brevoApiKey) return 'brevo';
  if (settings.emailMode === 'smtp') return 'smtp';
  if (settings.appsScriptUrl) return 'apps_script';
  if (settings.brevoApiKey) return 'brevo';
  return 'smtp';
}

/**
 * Dynamically creates an SMTP transporter from the currently saved Host Settings
 * with fast timeouts so blocked cloud SMTP ports report clearly instead of hanging.
 */
export async function createDynamicTransporter(settingsInput) {
  const settings = settingsInput || (await getHostSettingsRaw());
  const user = settings.smtpUser || settings.hostEmail;
  const pass = settings.smtpPass;

  if (!user || !pass) {
    throw new Error(
      'Host Email / SMTP credentials are not configured yet in Host Settings.'
    );
  }

  const transporter = nodemailer.createTransport({
    host: settings.smtpHost || 'smtp.gmail.com',
    port: Number(settings.smtpPort) || 465,
    secure: Boolean(settings.smtpSecure),
    auth: { user, pass },
    family: 4,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });

  return { transporter, settings, fromEmail: settings.hostEmail || user };
}

async function callAppsScriptRelay(appsScriptUrl, bodyObj) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await resp.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(
        'Apps Script returned non-JSON. Ensure "Who has access" is set to "Anyone" and the URL ends with /exec.'
      );
    }
    if (!parsed.ok) {
      const msg = parsed.error || 'Apps Script relay returned failure.';
      if (/permission|gmail\.send/i.test(msg)) {
        throw new Error(
          'Apps Script lacks Gmail permission! In script.google.com, paste the updated script (with authorizeGmail), select "authorizeGmail", click Run & Allow, then Deploy -> Manage deployments -> Edit -> New version.'
        );
      }
      throw new Error(msg);
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyHostEmailConfig() {
  const settings = await getHostSettingsRaw();
  const mode = resolveEmailMode(settings);

  if (mode === 'apps_script') {
    if (!settings.appsScriptUrl) {
      throw new Error('Paste your Google Apps Script Web App URL (/exec) first.');
    }
    const res = await callAppsScriptRelay(settings.appsScriptUrl, { action: 'verify' });
    return {
      ok: true,
      mode: 'apps_script',
      fromEmail: res.fromEmail || settings.hostEmail || 'Gmail Apps Script Relay',
    };
  }

  if (mode === 'brevo') {
    if (!settings.brevoApiKey) {
      throw new Error('Enter your Brevo API key first.');
    }
    const resp = await fetch('https://api.brevo.com/v3/account', {
      headers: { 'api-key': settings.brevoApiKey, accept: 'application/json' },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.message || `Brevo verification failed (${resp.status})`);
    }
    return {
      ok: true,
      mode: 'brevo',
      fromEmail: settings.hostEmail || data.email || 'Brevo HTTPS Relay',
    };
  }

  const { transporter, fromEmail } = await createDynamicTransporter(settings);
  try {
    await transporter.verify();
    return { ok: true, mode: 'smtp', fromEmail };
  } catch (err) {
    if (/timeout|ETIMEDOUT|ECONNREFUSED/i.test(err.message)) {
      throw new Error(
        `SMTP timed out (${err.message}). Note: Render Free servers block outbound SMTP ports 465/587 — switch Email Mode to "Gmail Apps Script Relay (HTTPS)" above for instant free Gmail sending!`
      );
    }
    throw err;
  }
}

export async function sendWishEmail({ wish, posterBuffer }) {
  const settings = await getHostSettingsRaw();
  const mode = resolveEmailMode(settings);
  const senderName =
    settings.hostSenderName || settings.collegeName || 'Vemu Institute of Technology';
  const fromEmail = settings.hostEmail || settings.smtpUser;
  const hasPosterAttachment = Boolean(posterBuffer && posterBuffer.length > 0);
  const hasCollegeLogo = fs.existsSync(COLLEGE_LOGO_PATH);
  const posterFilename = `VEMU_${wish.eventType}_${wish.staffName.replace(/[^a-zA-Z0-9]+/g, '_')}.png`;
  const plainText = `${wish.salutationLine},\n\n${wish.webMessage}\n\nOpen your 3D Wishes Celebration Page: ${wish.wishLink}\n\nBest Wishes From Vemu Institute of Technology`;

  if (mode === 'apps_script') {
    if (!settings.appsScriptUrl) {
      throw new Error('Google Apps Script Web App URL is not configured in Host Settings.');
    }
    const html = buildWishEmailHtml({ wish, hasPosterAttachment, hasCollegeLogo });
    const res = await callAppsScriptRelay(settings.appsScriptUrl, {
      action: 'send',
      to: wish.email,
      subject: wish.emailSubject,
      text: plainText,
      html,
      senderName,
      posterFilename,
      posterBase64: hasPosterAttachment ? posterBuffer.toString('base64') : '',
      logoBase64: hasCollegeLogo ? fs.readFileSync(COLLEGE_LOGO_PATH).toString('base64') : '',
    });
    return {
      messageId: `apps-script-${Date.now()}`,
      fromEmail: res.fromEmail || fromEmail,
    };
  }

  if (mode === 'brevo') {
    if (!settings.brevoApiKey || !fromEmail) {
      throw new Error('Brevo API key and Host Sender Email are required in Host Settings.');
    }
    const html = buildWishEmailHtml({
      wish,
      hasPosterAttachment: false,
      hasCollegeLogo: false,
    });
    const body = {
      sender: { name: senderName, email: fromEmail },
      to: [{ email: wish.email, name: wish.staffName }],
      subject: wish.emailSubject,
      htmlContent: html,
      textContent: plainText,
    };
    if (hasPosterAttachment) {
      body.attachment = [
        {
          name: posterFilename,
          content: posterBuffer.toString('base64'),
        },
      ];
    }
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': settings.brevoApiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.message || `Brevo send failed (${resp.status})`);
    }
    return {
      messageId: data.messageId || `brevo-${Date.now()}`,
      fromEmail,
    };
  }

  const { transporter } = await createDynamicTransporter(settings);
  const attachments = [];
  if (hasCollegeLogo) {
    attachments.push({
      filename: 'vemu-logo.jpg',
      path: COLLEGE_LOGO_PATH,
      cid: 'vemu-college-logo',
      contentType: 'image/jpeg',
    });
  }
  if (hasPosterAttachment) {
    attachments.push({
      filename: posterFilename,
      content: posterBuffer,
      cid: 'vemu-wish-poster',
      contentType: 'image/png',
    });
  }

  const info = await transporter.sendMail({
    from: `"${senderName}" <${fromEmail}>`,
    to: wish.email,
    subject: wish.emailSubject,
    text: plainText,
    html: buildWishEmailHtml({ wish, hasPosterAttachment, hasCollegeLogo }),
    attachments,
  });

  return {
    messageId: info.messageId,
    fromEmail,
  };
}
