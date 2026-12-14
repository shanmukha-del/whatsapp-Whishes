import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pino from 'pino';
import QRCode from 'qrcode';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import * as baileysPkg from '@whiskeysockets/baileys';
import { getHostSettingsRaw, normalizePhoneDigits } from './settingsService.js';
import { getDatabaseStatus } from '../config/db.js';
import {
  useMongoDBAuthState,
  hasMongoAuthCreds,
  clearMongoAuthState,
} from './mongoAuthState.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AUTH_DIR = path.resolve(__dirname, '../../auth_info_baileys');

const makeWASocket =
  baileysPkg.makeWASocket || baileysPkg.default?.default || baileysPkg.default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestWaWebVersion,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
} = baileysPkg;

const waLogger = pino({ level: 'silent' });

let sock = null;
let isStarting = false;
let reconnectTimer = null;

const waState = {
  status: 'disconnected', // disconnected | connecting | qr | pairing | connected
  qrDataUrl: null,
  pairingCode: null,
  connectedNumber: '',
  connectedName: '',
  lastError: null,
  updatedAt: new Date().toISOString(),
};

function updateState(partial) {
  Object.assign(waState, partial, { updatedAt: new Date().toISOString() });
}

export function getWhatsAppStatus() {
  return { ...waState };
}

async function clearAllAuthCredentials() {
  if (fs.existsSync(AUTH_DIR)) {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  }
  await clearMongoAuthState().catch(() => {});
}

/**
 * Starts or resumes the Baileys WhatsApp Web session.
 * Persists credentials in MongoDB Atlas (when connected) so Render restarts never wipe the link.
 * If pairWithNumber is provided (digits), requests an 8-digit pairing code instead of QR.
 */
export async function startWhatsAppSession({ pairWithNumber = '' } = {}) {
  if (isStarting) return getWhatsAppStatus();
  isStarting = true;
  clearTimeout(reconnectTimer);

  try {
    updateState({
      status: 'connecting',
      lastError: null,
      qrDataUrl: null,
      pairingCode: null,
    });

    const useMongo = getDatabaseStatus().connected;
    if (!useMongo) {
      fs.mkdirSync(AUTH_DIR, { recursive: true });
    }
    const { state, saveCreds } = useMongo
      ? await useMongoDBAuthState()
      : await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const waWeb = await fetchLatestWaWebVersion();
      if (waWeb?.version) {
        version = waWeb.version;
      } else {
        const latest = await fetchLatestBaileysVersion();
        version = latest?.version;
      }
    } catch {
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest?.version;
      } catch {
        version = undefined;
      }
    }

    const socket = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, waLogger),
      },
      logger: waLogger,
      browser: Browsers.ubuntu('VEMU Wishes Host'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
    });

    sock = socket;

    socket.ev.on('creds.update', saveCreds);

    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && !pairWithNumber) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, {
            width: 280,
            margin: 2,
            color: { dark: '#2d161b', light: '#ffffff' },
          });
          updateState({
            status: 'qr',
            qrDataUrl,
            pairingCode: null,
            lastError: null,
          });
        } catch (err) {
          updateState({ lastError: `QR render error: ${err.message}` });
        }
      }

      if (connection === 'open') {
        const jid = socket.user?.id || '';
        const phone = jid.split(':')[0].split('@')[0];
        updateState({
          status: 'connected',
          qrDataUrl: null,
          pairingCode: null,
          connectedNumber: phone,
          connectedName: socket.user?.name || 'Host WhatsApp',
          lastError: null,
        });
        console.log(`[WhatsApp] Connected as +${phone}`);
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        if (loggedOut) {
          console.warn('[WhatsApp] Session logged out. Clearing auth credentials.');
          await clearAllAuthCredentials();
          sock = null;
          updateState({
            status: 'disconnected',
            qrDataUrl: null,
            pairingCode: null,
            connectedNumber: '',
            connectedName: '',
            lastError: 'WhatsApp session logged out. Please scan QR or pair again.',
          });
        } else {
          updateState({
            status: 'connecting',
            lastError: lastDisconnect?.error?.message || 'Reconnecting...',
          });
          reconnectTimer = setTimeout(() => {
            startWhatsAppSession().catch(() => {});
          }, 4000);
        }
      }
    });

    // If user requested 8-digit phone pairing code and session isn't registered yet
    const cleanPairDigits = normalizePhoneDigits(pairWithNumber);
    if (cleanPairDigits && !state.creds?.registered) {
      setTimeout(async () => {
        try {
          if (sock !== socket) return;
          const code = await socket.requestPairingCode(cleanPairDigits);
          updateState({
            status: 'pairing',
            pairingCode: code,
            qrDataUrl: null,
            lastError: null,
          });
        } catch (err) {
          updateState({
            lastError: `Pairing code failed: ${err.message}`,
          });
        }
      }, 2200);
    }

    return getWhatsAppStatus();
  } catch (err) {
    updateState({
      status: 'disconnected',
      lastError: err.message,
    });
    return getWhatsAppStatus();
  } finally {
    isStarting = false;
  }
}

/**
 * Disconnects and wipes saved WhatsApp session so a new Host WhatsApp number can be linked.
 */
export async function resetWhatsAppSession({ pairWithNumber = '' } = {}) {
  clearTimeout(reconnectTimer);
  if (sock) {
    try {
      await sock.logout();
    } catch {
      try {
        sock.end();
      } catch {
        // ignore close errors
      }
    }
    sock = null;
  }
  await clearAllAuthCredentials();
  updateState({
    status: 'disconnected',
    qrDataUrl: null,
    pairingCode: null,
    connectedNumber: '',
    connectedName: '',
    lastError: null,
  });

  if (pairWithNumber) {
    return startWhatsAppSession({ pairWithNumber });
  }
  return startWhatsAppSession();
}

/**
 * Auto-resumes an existing linked WhatsApp session from MongoDB Atlas or local disk on startup.
 */
export async function restoreWhatsAppIfLinked() {
  const hasMongo = await hasMongoAuthCreds().catch(() => false);
  const credsPath = path.join(AUTH_DIR, 'creds.json');
  if (hasMongo || fs.existsSync(credsPath)) {
    console.log(
      `[WhatsApp] Existing linked credentials found (${hasMongo ? 'MongoDB Atlas' : 'disk'}), restoring session...`
    );
    await startWhatsAppSession();
  }
}

/**
 * Sends a personalized WhatsApp message + poster image from the linked Host WhatsApp account.
 */
export async function sendWhatsAppWish({ toNumber, caption, imageBuffer }) {
  if (!sock || waState.status !== 'connected') {
    throw new Error(
      'Host WhatsApp is not connected yet. Open Host Settings and link your WhatsApp via QR or Pairing Code.'
    );
  }

  const settings = await getHostSettingsRaw();
  const configuredHostPhone = normalizePhoneDigits(settings.hostWhatsappNumber);
  if (
    configuredHostPhone &&
    waState.connectedNumber &&
    configuredHostPhone !== waState.connectedNumber
  ) {
    throw new Error(
      `Host Settings WhatsApp number (+${configuredHostPhone}) differs from currently linked WhatsApp (+${waState.connectedNumber}). Please click "Switch & Relink WhatsApp" in Host Settings.`
    );
  }

  const digits = normalizePhoneDigits(toNumber);
  if (!digits || digits.length < 10) {
    throw new Error(`Invalid recipient WhatsApp number: ${toNumber}`);
  }

  let targetJid = `${digits}@s.whatsapp.net`;
  try {
    const resList = await sock.onWhatsApp(targetJid);
    const exists = Array.isArray(resList) ? resList[0] : null;
    if (exists && exists.exists && exists.jid && !exists.jid.endsWith('@lid')) {
      targetJid = exists.jid;
    } else if (Array.isArray(resList) && resList.length === 0) {
      throw new Error(`Number +${digits} is not registered on WhatsApp.`);
    }
  } catch (err) {
    if (err.message.includes('not registered')) throw err;
  }

  try {
    if (imageBuffer && imageBuffer.length > 0) {
      await sock.sendMessage(targetJid, {
        image: imageBuffer,
        caption,
        mimetype: 'image/png',
      });
    } else {
      await sock.sendMessage(targetJid, { text: caption });
    }
  } catch (err) {
    console.error('[WhatsApp] sendMessage failed:', {
      targetJid,
      message: err.message,
      statusCode: err.output?.statusCode,
      data: err.data,
    });
    // Retry once as lightweight JPEG if PNG buffer hit a media/request error
    if (imageBuffer && imageBuffer.length > 0) {
      try {
        const img = await loadImage(imageBuffer);
        const c = createCanvas(img.width, img.height);
        c.getContext('2d').drawImage(img, 0, 0);
        const jpegBuf = c.toBuffer('image/jpeg', 92);
        await sock.sendMessage(targetJid, {
          image: jpegBuf,
          caption,
          mimetype: 'image/jpeg',
        });
        return {
          deliveredFrom: waState.connectedNumber || configuredHostPhone,
          toJid: targetJid,
        };
      } catch (retryErr) {
        console.error('[WhatsApp] JPEG retry failed:', retryErr.message);
      }
    }
    throw err;
  }

  return {
    deliveredFrom: waState.connectedNumber || configuredHostPhone,
    toJid: targetJid,
  };
}
