import { HostSettings } from '../models/HostSettings.js';
import { encryptSecret, decryptSecret } from '../utils/crypto.js';
import { getDatabaseStatus } from '../config/db.js';

const SINGLETON_KEY = 'primary_host_config';

/**
 * In-memory fallback settings when MongoDB Atlas URI is not yet connected.
 */
let fallbackSettings = {
  collegeName: 'Vemu Institute of Technology',
  hostWhatsappNumber: '',
  hostEmail: '',
  hostSenderName: 'Vemu Institute of Technology Wishes',
  emailMode: 'apps_script',
  appsScriptUrl: '',
  brevoApiKeyEncrypted: '',
  smtpHost: 'smtp.gmail.com',
  smtpPort: 465,
  smtpSecure: true,
  smtpUser: '',
  smtpPassEncrypted: '',
  wishesSiteUrl: process.env.WISHES_SITE_URL || 'http://localhost:5500',
  analysisTime: '20:30',
  dispatchTime: '00:00',
};

function normalizeHHMM(val, fallback) {
  const s = String(val || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return s;
  return fallback;
}

export function normalizePhoneDigits(raw) {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d]/g, '');
  // Auto-prepend India country code 91 if 10-digit mobile number provided
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  return digits;
}

export async function getHostSettingsRaw() {
  if (getDatabaseStatus().connected) {
    let doc = await HostSettings.findOne({ singletonKey: SINGLETON_KEY });
    if (!doc) {
      doc = await HostSettings.create({
        singletonKey: SINGLETON_KEY,
        wishesSiteUrl: process.env.WISHES_SITE_URL || 'http://localhost:5500',
      });
    }
    return {
      ...doc.toObject(),
      smtpPass: decryptSecret(doc.smtpPassEncrypted),
      brevoApiKey: decryptSecret(doc.brevoApiKeyEncrypted),
    };
  }

  return {
    ...fallbackSettings,
    smtpPass: decryptSecret(fallbackSettings.smtpPassEncrypted),
    brevoApiKey: decryptSecret(fallbackSettings.brevoApiKeyEncrypted),
  };
}

export async function getHostSettingsPublic() {
  const raw = await getHostSettingsRaw();
  return {
    collegeName: raw.collegeName,
    hostWhatsappNumber: raw.hostWhatsappNumber,
    hostEmail: raw.hostEmail,
    hostSenderName: raw.hostSenderName,
    emailMode: raw.emailMode || 'apps_script',
    appsScriptUrl: raw.appsScriptUrl || '',
    hasBrevoKey: Boolean(raw.brevoApiKey),
    smtpHost: raw.smtpHost,
    smtpPort: raw.smtpPort,
    smtpSecure: raw.smtpSecure,
    smtpUser: raw.smtpUser,
    hasSmtpPass: Boolean(raw.smtpPass),
    wishesSiteUrl: raw.wishesSiteUrl,
    analysisTime: raw.analysisTime || '20:30',
    dispatchTime: raw.dispatchTime || '00:00',
    updatedAt: raw.updatedAt || null,
  };
}

export async function updateHostSettings(payload) {
  const normalizedWhatsapp = payload.hostWhatsappNumber !== undefined
    ? normalizePhoneDigits(payload.hostWhatsappNumber)
    : undefined;

  const updates = {};
  if (payload.collegeName !== undefined) updates.collegeName = String(payload.collegeName).trim();
  if (normalizedWhatsapp !== undefined) updates.hostWhatsappNumber = normalizedWhatsapp;
  if (payload.hostEmail !== undefined) {
    updates.hostEmail = String(payload.hostEmail).trim().toLowerCase();
  }
  if (payload.hostSenderName !== undefined) {
    updates.hostSenderName = String(payload.hostSenderName).trim();
  }
  if (payload.emailMode && ['apps_script', 'brevo', 'smtp'].includes(payload.emailMode)) {
    updates.emailMode = payload.emailMode;
  }
  if (payload.appsScriptUrl !== undefined) {
    updates.appsScriptUrl = String(payload.appsScriptUrl).trim();
  }
  if (payload.brevoApiKey && String(payload.brevoApiKey).trim() !== '') {
    updates.brevoApiKeyEncrypted = encryptSecret(String(payload.brevoApiKey).trim());
  }
  if (payload.smtpHost !== undefined) updates.smtpHost = String(payload.smtpHost).trim();
  if (payload.smtpPort !== undefined) updates.smtpPort = Number(payload.smtpPort) || 465;
  if (payload.smtpSecure !== undefined) updates.smtpSecure = Boolean(payload.smtpSecure);
  if (payload.smtpUser !== undefined) updates.smtpUser = String(payload.smtpUser).trim();
  if (payload.wishesSiteUrl !== undefined) {
    updates.wishesSiteUrl = String(payload.wishesSiteUrl).trim().replace(/\/+$/, '');
  }
  if (payload.analysisTime !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(payload.analysisTime).trim())) {
      throw new Error('Analysis Time must be in HH:MM (24-hour) format.');
    }
    updates.analysisTime = String(payload.analysisTime).trim();
  }
  if (payload.dispatchTime !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(payload.dispatchTime).trim())) {
      throw new Error('Dispatch Time must be in HH:MM (24-hour) format.');
    }
    updates.dispatchTime = String(payload.dispatchTime).trim();
  }

  // Only overwrite password if a non-empty new password was entered
  if (payload.smtpPass && String(payload.smtpPass).trim() !== '') {
    updates.smtpPassEncrypted = encryptSecret(String(payload.smtpPass).trim());
  }

  // Convenience: if hostEmail was set and smtpUser wasn't explicitly set, sync smtpUser
  if (updates.hostEmail && updates.smtpUser === undefined) {
    const current = await getHostSettingsRaw();
    if (!current.smtpUser) {
      updates.smtpUser = updates.hostEmail;
    }
  }

  if (getDatabaseStatus().connected) {
    const doc = await HostSettings.findOneAndUpdate(
      { singletonKey: SINGLETON_KEY },
      { $set: updates },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return {
      collegeName: doc.collegeName,
      hostWhatsappNumber: doc.hostWhatsappNumber,
      hostEmail: doc.hostEmail,
      hostSenderName: doc.hostSenderName,
      emailMode: doc.emailMode || 'apps_script',
      appsScriptUrl: doc.appsScriptUrl || '',
      hasBrevoKey: Boolean(doc.brevoApiKeyEncrypted),
      smtpHost: doc.smtpHost,
      smtpPort: doc.smtpPort,
      smtpSecure: doc.smtpSecure,
      smtpUser: doc.smtpUser,
      hasSmtpPass: Boolean(doc.smtpPassEncrypted),
      wishesSiteUrl: doc.wishesSiteUrl,
      analysisTime: doc.analysisTime || '20:30',
      dispatchTime: doc.dispatchTime || '00:00',
      updatedAt: doc.updatedAt,
    };
  }

  fallbackSettings = { ...fallbackSettings, ...updates };
  return getHostSettingsPublic();
}
