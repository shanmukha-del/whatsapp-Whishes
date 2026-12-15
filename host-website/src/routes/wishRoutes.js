import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import { Staff } from '../models/Staff.js';
import { ScheduledWish } from '../models/ScheduledWish.js';
import { getDatabaseStatus } from '../config/db.js';
import { getHostSettingsRaw } from '../services/settingsService.js';
import { buildPersonalizedWishContent } from '../utils/messageEngine.js';
import { getTodayIsoIST, getTomorrowIsoIST } from '../utils/dateUtils.js';
import {
  generatePersonalizedPoster,
  cleanupExpiredPosters,
} from '../services/posterService.js';
import {
  analyzeAndPrepareForDate,
  dispatchWishesForDate,
  sendInstantWish,
  getSchedulerStatus,
} from '../services/schedulerService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMP_POSTERS_DIR = path.resolve(__dirname, '../../temp_posters');

const router = Router();

export function selectTopWishIds(metaRows, limit = 40) {
  const sorted = [...metaRows].sort((a, b) => {
    const dateCmp = String(b.eventDate || '').localeCompare(String(a.eventDate || ''));
    if (dateCmp !== 0) return dateCmp;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
  return sorted.slice(0, limit).map((r) => r._id);
}

router.get('/', async (req, res) => {
  if (!getDatabaseStatus().connected) {
    return res.json({
      wishes: [],
      scheduler: getSchedulerStatus(),
      todayIso: getTodayIsoIST(),
      tomorrowIso: getTomorrowIsoIST(),
    });
  }

  try {
    const limit = Math.min(100, Number(req.query.limit) || 40);
    // Two-pass metadata sort avoids MongoDB 32MB blocking sort overflow caused by large imageTempBase64 blobs
    const metaRows = await ScheduledWish.find({}, { _id: 1, eventDate: 1, createdAt: 1 }).lean();
    const topIds = selectTopWishIds(metaRows, limit);
    let wishes = [];
    if (topIds.length > 0) {
      const docs = await ScheduledWish.find({ _id: { $in: topIds } })
        .select('-imageTempBase64')
        .lean();
      const byId = new Map(docs.map((d) => [String(d._id), d]));
      wishes = topIds.map((id) => byId.get(String(id))).filter(Boolean);
    }

    res.json({
      wishes,
      scheduler: getSchedulerStatus(),
      todayIso: getTodayIsoIST(),
      tomorrowIso: getTomorrowIsoIST(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/analyze', async (req, res) => {
  try {
    const targetDate = req.body?.targetDate || getTomorrowIsoIST();
    const summary = await analyzeAndPrepareForDate(targetDate);
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/dispatch', async (req, res) => {
  try {
    const targetDate = req.body?.targetDate || getTodayIsoIST();
    const summary = await dispatchWishesForDate(targetDate);
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/cleanup', async (_req, res) => {
  try {
    const result = await cleanupExpiredPosters();
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/send-instant', async (req, res) => {
  try {
    const { staffId, eventType } = req.body || {};
    if (!staffId) {
      return res.status(400).json({ error: 'staffId is required.' });
    }
    const cleanType = eventType === 'anniversary' ? 'anniversary' : 'birthday';
    const result = await sendInstantWish({ staffId, eventType: cleanType });
    const safeResult = result.toObject();
    delete safeResult.imageTempBase64;
    res.json({ ok: true, wish: safeResult });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * Generates an on-the-fly preview (poster + personalized text) without persisting any image in DB.
 */
router.post('/preview-poster', async (req, res) => {
  try {
    const { staffId, customStaff, eventType = 'birthday' } = req.body || {};
    const cleanType = eventType === 'anniversary' ? 'anniversary' : 'birthday';
    const settings = await getHostSettingsRaw();

    let staffObj = customStaff;
    if (staffId && getDatabaseStatus().connected) {
      staffObj = await Staff.findById(staffId).lean();
      if (!staffObj) {
        return res.status(404).json({ error: 'Staff member not found.' });
      }
    }

    if (!staffObj || !staffObj.name) {
      return res.status(400).json({ error: 'Provide staffId or customStaff.name to preview.' });
    }

    const todayIso = getTodayIsoIST();
    const content = buildPersonalizedWishContent({
      staff: staffObj,
      eventType: cleanType,
      targetIsoDate: todayIso,
      wishId: 'preview-demo',
      wishesSiteUrl: settings.wishesSiteUrl,
    });

    const poster = await generatePersonalizedPoster({
      staffName: staffObj.name,
      displayName: content.displayName,
      eventType: cleanType,
      wishId: 'preview-only',
      saveTempFile: false,
    });

    res.json({
      ok: true,
      preview: {
        ...content,
        posterDataUrl: `data:image/png;base64,${poster.buffer.toString('base64')}`,
        width: poster.width,
        height: poster.height,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Public Wish Endpoint consumed by the separately deployed 3D Wishes Website.
 */
router.get('/public/:wishId', async (req, res) => {
  if (!getDatabaseStatus().connected) {
    return res.status(503).json({ error: 'Database unavailable' });
  }

  try {
    const wish = await ScheduledWish.findOne({ wishId: req.params.wishId })
      .select('-imageTempBase64 -whatsappNumber -email -whatsappError -emailError')
      .lean();

    if (!wish) {
      return res.status(404).json({ error: 'Celebration wish not found.' });
    }

    const now = new Date();
    const notExpired = !wish.imageExpiresAt || new Date(wish.imageExpiresAt) > now;
    const imageAvailable = wish.imageStatus === 'ready' && notExpired;

    res.json({
      wish: {
        wishId: wish.wishId,
        staffName: wish.staffName,
        displayName: wish.displayName,
        salutationLine: wish.salutationLine,
        eventType: wish.eventType,
        eventDate: wish.eventDate,
        age: wish.age,
        milestoneYears: wish.milestoneYears,
        headline: wish.headline,
        profile: wish.profile,
        webMessage: wish.webMessage,
        imageAvailable,
        imageUrl: imageAvailable
          ? `/api/wishes/public/${encodeURIComponent(wish.wishId)}/poster.png`
          : null,
        imageExpiresAt: wish.imageExpiresAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Serves temporary generated poster PNG while within its 24h post-send lifetime.
 */
router.get('/public/:wishId/poster.png', async (req, res) => {
  if (!getDatabaseStatus().connected) {
    return res.status(503).send('Database unavailable');
  }

  try {
    const wish = await ScheduledWish.findOne({ wishId: req.params.wishId }).lean();
    if (!wish) {
      return res.status(404).send('Wish not found');
    }

    const now = new Date();
    const expired = wish.imageExpiresAt && new Date(wish.imageExpiresAt) <= now;
    if (wish.imageStatus !== 'ready' || expired) {
      return res.status(410).send('Temporary poster expired after 24 hours.');
    }

    let buffer = null;
    if (wish.imageTempFilename) {
      const diskPath = path.join(TEMP_POSTERS_DIR, path.basename(wish.imageTempFilename));
      if (fs.existsSync(diskPath)) {
        buffer = fs.readFileSync(diskPath);
      }
    }
    if (!buffer && wish.imageTempBase64) {
      buffer = Buffer.from(wish.imageTempBase64, 'base64');
    }

    if (!buffer) {
      return res.status(404).send('Poster buffer unavailable');
    }

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

export default router;
