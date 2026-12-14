import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import {
  getHostSettingsPublic,
  updateHostSettings,
  normalizePhoneDigits,
} from '../services/settingsService.js';
import { verifyHostEmailConfig } from '../services/emailService.js';
import {
  getWhatsAppStatus,
  startWhatsAppSession,
  resetWhatsAppSession,
} from '../services/whatsappService.js';
import {
  getSchedulerStatus,
  rescheduleJobsFromSettings,
} from '../services/schedulerService.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const settings = await getHostSettingsPublic();
    res.json({
      settings,
      database: getDatabaseStatus(),
      whatsapp: getWhatsAppStatus(),
      scheduler: getSchedulerStatus(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/', async (req, res) => {
  try {
    const updated = await updateHostSettings(req.body || {});
    if (req.body?.analysisTime !== undefined || req.body?.dispatchTime !== undefined) {
      await rescheduleJobsFromSettings();
    }
    res.json({
      ok: true,
      settings: updated,
      whatsapp: getWhatsAppStatus(),
      scheduler: getSchedulerStatus(),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/test-email', async (_req, res) => {
  try {
    const result = await verifyHostEmailConfig();
    res.json({
      ok: true,
      mode: result.mode,
      message: `Email verified successfully (${result.mode}) for ${result.fromEmail}`,
      fromEmail: result.fromEmail,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/whatsapp/status', (_req, res) => {
  res.json({ whatsapp: getWhatsAppStatus() });
});

router.post('/whatsapp/connect', async (req, res) => {
  try {
    const mode = req.body?.mode === 'pairing' ? 'pairing' : 'qr';
    const settings = await getHostSettingsPublic();
    const rawNum = req.body?.phoneNumber || settings.hostWhatsappNumber;
    const digits = mode === 'pairing' ? normalizePhoneDigits(rawNum) : '';

    if (mode === 'pairing' && (!digits || digits.length < 10)) {
      return res.status(400).json({
        error: 'Enter a valid Host WhatsApp Number (with country code, e.g. 919876543210) to generate a pairing code.',
      });
    }

    const status = await startWhatsAppSession({ pairWithNumber: digits });
    res.json({ ok: true, whatsapp: status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/reset', async (req, res) => {
  try {
    const mode = req.body?.mode === 'pairing' ? 'pairing' : 'qr';
    const settings = await getHostSettingsPublic();
    const rawNum = req.body?.phoneNumber || settings.hostWhatsappNumber;
    const digits = mode === 'pairing' ? normalizePhoneDigits(rawNum) : '';

    const status = await resetWhatsAppSession({ pairWithNumber: digits });
    res.json({ ok: true, whatsapp: status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
