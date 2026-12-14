import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import cron from 'node-cron';
import { Staff } from '../models/Staff.js';
import { ScheduledWish } from '../models/ScheduledWish.js';
import { getDatabaseStatus } from '../config/db.js';
import { getHostSettingsRaw } from './settingsService.js';
import { buildPersonalizedWishContent } from '../utils/messageEngine.js';
import {
  getTodayIsoIST,
  getTomorrowIsoIST,
  getZonedParts,
  matchesMonthDay,
} from '../utils/dateUtils.js';
import {
  generatePersonalizedPoster,
  cleanupExpiredPosters,
} from './posterService.js';
import { sendWhatsAppWish, getWhatsAppStatus } from './whatsappService.js';
import { sendWishEmail } from './emailService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMP_POSTERS_DIR = path.resolve(__dirname, '../../temp_posters');

const APP_TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';
const BOOTED_AT = Date.now();
let dispatchInProgress = false;
let catchupInProgress = false;
let lastCatchupCheckAt = 0;

let analysisCronTask = null;
let dispatchCronTask = null;
let cleanupCronTask = null;

function parseHHMM(raw, fallback = '20:30') {
  const clean = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw || '').trim())
    ? String(raw).trim()
    : fallback;
  const [hour, minute] = clean.split(':').map(Number);
  return {
    hhmm: clean,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
    cronExpr: `${minute} ${hour} * * *`,
  };
}

const schedulerRuntime = {
  timezone: APP_TZ,
  analysisTime: '20:30',
  dispatchTime: '00:00',
  analysisCron: '30 20 * * *',
  dispatchCron: '0 0 * * *',
  cleanupCron: '15 * * * *',
  lastAnalysisRun: null,
  lastDispatchRun: null,
  lastCleanupRun: null,
  jobsStarted: false,
};

export function getSchedulerStatus() {
  return { ...schedulerRuntime };
}

function makeWishId(eventType, eventDate, staffId) {
  const shortEvent = eventType === 'anniversary' ? 'anni' : 'bday';
  const compactDate = eventDate.replace(/-/g, '');
  const tail = String(staffId).slice(-6);
  const rand = crypto.randomBytes(2).toString('hex');
  return `vemu-${shortEvent}-${compactDate}-${tail}-${rand}`;
}

async function resolvePosterBuffer(wishDoc) {
  if (wishDoc.imageTempFilename) {
    const diskPath = path.join(TEMP_POSTERS_DIR, path.basename(wishDoc.imageTempFilename));
    if (fs.existsSync(diskPath)) {
      return fs.readFileSync(diskPath);
    }
  }
  if (wishDoc.imageTempBase64) {
    return Buffer.from(wishDoc.imageTempBase64, 'base64');
  }

  // Fallback regeneration if temp storage was missing prior to send
  const regenerated = await generatePersonalizedPoster({
    staffName: wishDoc.staffName,
    displayName: wishDoc.displayName || wishDoc.staffName,
    eventType: wishDoc.eventType,
    wishId: wishDoc.wishId,
    saveTempFile: true,
  });
  return regenerated.buffer;
}

/**
 * 8:30 PM Daily Analysis Job:
 * Scans all active staff in MongoDB Atlas for matches on targetIsoDate (defaults to tomorrow IST).
 * Pre-computes age/pedharikam/encouragement text and pre-renders personalized template posters.
 */
export async function analyzeAndPrepareForDate(targetIsoDate = getTomorrowIsoIST()) {
  if (!getDatabaseStatus().connected) {
    const summary = {
      targetDate: targetIsoDate,
      ranAt: new Date().toISOString(),
      skipped: true,
      reason: 'Database not connected',
      matchedCount: 0,
      preparedCount: 0,
    };
    schedulerRuntime.lastAnalysisRun = summary;
    return summary;
  }

  const settings = await getHostSettingsRaw();
  const staffList = await Staff.find({ isActive: true });

  let matchedCount = 0;
  let preparedCount = 0;
  let existingCount = 0;
  const preparedItems = [];

  for (const staff of staffList) {
    const eventsToCheck = [];
    if (matchesMonthDay(staff.dob, targetIsoDate)) {
      eventsToCheck.push('birthday');
    }
    if (staff.anniversaryDate && matchesMonthDay(staff.anniversaryDate, targetIsoDate)) {
      eventsToCheck.push('anniversary');
    }

    for (const eventType of eventsToCheck) {
      matchedCount += 1;

      const existing = await ScheduledWish.findOne({
        staffId: staff._id,
        eventType,
        eventDate: targetIsoDate,
      });

      if (existing) {
        existingCount += 1;
        continue;
      }

      const wishId = makeWishId(eventType, targetIsoDate, staff._id);
      const content = buildPersonalizedWishContent({
        staff,
        eventType,
        targetIsoDate,
        wishId,
        wishesSiteUrl: settings.wishesSiteUrl,
      });

      const poster = await generatePersonalizedPoster({
        staffName: staff.name,
        displayName: content.displayName,
        eventType,
        wishId,
        saveTempFile: true,
      });

      // Safety fallback expiry 48h out; tightened to exact sentAt + 24h upon dispatch
      const provisionalExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000);

      const created = await ScheduledWish.create({
        wishId,
        staffId: staff._id,
        staffName: staff.name,
        gender: staff.gender,
        designation: staff.designation,
        department: staff.department,
        whatsappNumber: staff.whatsappNumber,
        email: staff.email,
        eventType,
        eventDate: targetIsoDate,
        age: content.age,
        milestoneYears: content.milestoneYears,
        displayName: content.displayName,
        salutationLine: content.salutationLine,
        headline: content.headline,
        profile: content.profile,
        webMessage: content.webMessage,
        whatsappText: content.whatsappText,
        emailSubject: content.emailSubject,
        wishLink: content.wishLink,
        imageTempBase64: poster.buffer.toString('base64'),
        imageTempFilename: poster.filename,
        imageStatus: 'ready',
        imageExpiresAt: provisionalExpiry,
        status: 'scheduled',
        analyzedAt: new Date(),
      });

      preparedCount += 1;
      preparedItems.push({
        wishId: created.wishId,
        staffName: created.staffName,
        eventType: created.eventType,
        age: created.age,
      });
    }
  }

  const summary = {
    targetDate: targetIsoDate,
    ranAt: new Date().toISOString(),
    skipped: false,
    staffScanned: staffList.length,
    matchedCount,
    preparedCount,
    existingCount,
    preparedItems,
  };
  schedulerRuntime.lastAnalysisRun = summary;
  console.log(
    `[Analysis 8:30PM] Date=${targetIsoDate}: scanned=${staffList.length}, matched=${matchedCount}, prepared=${preparedCount}`
  );
  return summary;
}

/**
 * Dispatches a single ScheduledWish document over WhatsApp + Email and arms the 24h image wipe timer.
 */
async function deliverScheduledWish(wishDoc) {
  const posterBuffer = await resolvePosterBuffer(wishDoc);
  const settings = await getHostSettingsRaw();

  // Keep wishLink synced with the latest deployed Wishes Site URL in Host Settings
  const baseWishesUrl = (settings.wishesSiteUrl || 'http://localhost:5500').replace(/\/+$/, '');
  const freshWishLink = `${baseWishesUrl}/?id=${encodeURIComponent(wishDoc.wishId)}`;
  if (wishDoc.wishLink && wishDoc.wishLink !== freshWishLink) {
    wishDoc.whatsappText = String(wishDoc.whatsappText || '').replace(wishDoc.wishLink, freshWishLink);
    wishDoc.wishLink = freshWishLink;
  }

  let whatsappStatus = 'pending';
  let whatsappError = '';
  let senderWhatsappUsed = '';

  try {
    const waRes = await sendWhatsAppWish({
      toNumber: wishDoc.whatsappNumber,
      caption: wishDoc.whatsappText,
      imageBuffer: posterBuffer,
    });
    whatsappStatus = 'sent';
    senderWhatsappUsed = waRes.deliveredFrom || settings.hostWhatsappNumber || '';
  } catch (err) {
    whatsappStatus = 'failed';
    whatsappError = err.message;
  }

  let emailStatus = 'pending';
  let emailError = '';
  let senderEmailUsed = '';

  try {
    const mailRes = await sendWishEmail({
      wish: wishDoc,
      posterBuffer,
    });
    emailStatus = 'sent';
    senderEmailUsed = mailRes.fromEmail || settings.hostEmail || '';
  } catch (err) {
    emailStatus = 'failed';
    emailError = err.message;
  }

  const sentAt = new Date();
  const imageExpiresAt = new Date(sentAt.getTime() + 24 * 60 * 60 * 1000); // Wrap/wipe 24h after send

  let overallStatus = 'failed';
  if (whatsappStatus === 'sent' && emailStatus === 'sent') {
    overallStatus = 'sent';
  } else if (whatsappStatus === 'sent' || emailStatus === 'sent') {
    overallStatus = 'partial';
  }

  const updated = await ScheduledWish.findByIdAndUpdate(
    wishDoc._id,
    {
      $set: {
        wishLink: wishDoc.wishLink,
        whatsappText: wishDoc.whatsappText,
        status: overallStatus,
        sentAt,
        imageExpiresAt,
        whatsappStatus,
        whatsappError,
        senderWhatsappUsed,
        emailStatus,
        emailError,
        senderEmailUsed,
      },
    },
    { new: true }
  );

  return updated;
}

/**
 * 12:00 AM Midnight Dispatch Job:
 * Ensures today's celebrations are analyzed, then sends WhatsApp + Email to every scheduled recipient.
 */
export async function dispatchWishesForDate(
  targetIsoDate = getTodayIsoIST(),
  { includeFailed = true } = {}
) {
  if (!getDatabaseStatus().connected) {
    const summary = {
      targetDate: targetIsoDate,
      ranAt: new Date().toISOString(),
      skipped: true,
      reason: 'Database not connected',
      dispatchedCount: 0,
    };
    schedulerRuntime.lastDispatchRun = summary;
    return summary;
  }

  if (dispatchInProgress) {
    return {
      targetDate: targetIsoDate,
      ranAt: new Date().toISOString(),
      skipped: true,
      reason: 'Dispatch already running',
      dispatchedCount: 0,
    };
  }

  dispatchInProgress = true;
  try {
    // Catch any staff added or edited after 8:30 PM before midnight
    await analyzeAndPrepareForDate(targetIsoDate);

    const statusList = includeFailed ? ['scheduled', 'failed'] : ['scheduled'];
    const pending = await ScheduledWish.find({
      eventDate: targetIsoDate,
      status: { $in: statusList },
    });

    const results = [];
    for (const wish of pending) {
      const updated = await deliverScheduledWish(wish);
      results.push({
        wishId: updated.wishId,
        staffName: updated.staffName,
        eventType: updated.eventType,
        status: updated.status,
        whatsappStatus: updated.whatsappStatus,
        whatsappError: updated.whatsappError,
        emailStatus: updated.emailStatus,
        emailError: updated.emailError,
      });
    }

    const summary = {
      targetDate: targetIsoDate,
      ranAt: new Date().toISOString(),
      skipped: false,
      totalPending: pending.length,
      dispatchedCount: results.length,
      results,
    };
    schedulerRuntime.lastDispatchRun = summary;
    console.log(`[Dispatch 12:00AM] Date=${targetIsoDate}: processed=${results.length}`);
    return summary;
  } finally {
    dispatchInProgress = false;
  }
}

/**
 * Missed-window catchup safeguard (runs after boot and on keep-alive /api/health pings).
 * Ensures 8:30 PM analysis and 12:00 AM dispatches still fire promptly even if Render woke from sleep.
 */
export async function runSchedulerCatchupIfNeeded() {
  if (!getDatabaseStatus().connected) return;
  if (catchupInProgress || dispatchInProgress) return;
  const nowMs = Date.now();
  if (nowMs - lastCatchupCheckAt < 45000) return;

  catchupInProgress = true;
  lastCatchupCheckAt = nowMs;
  try {
    const ist = getZonedParts(new Date(), APP_TZ);
    const todayIso = ist.isoDate;
    const tomorrowIso = getTomorrowIsoIST();
    const currentMinutes = ist.hour * 60 + ist.minute;

    const analysisCfg = parseHHMM(schedulerRuntime.analysisTime, '20:30');
    const dispatchCfg = parseHHMM(schedulerRuntime.dispatchTime, '00:00');

    // After configured analysisTime IST, ensure tomorrow's analysis has run
    if (
      currentMinutes >= analysisCfg.totalMinutes &&
      schedulerRuntime.lastAnalysisRun?.targetDate !== tomorrowIso
    ) {
      await analyzeAndPrepareForDate(tomorrowIso);
    }

    // After configured dispatchTime IST, if today's wishes are still 'scheduled', dispatch once WA has connected or 25s grace elapsed
    const scheduledTodayCount = await ScheduledWish.countDocuments({
      eventDate: todayIso,
      status: 'scheduled',
    });

    if (scheduledTodayCount > 0 && currentMinutes >= dispatchCfg.totalMinutes) {
      const waConnected = getWhatsAppStatus().status === 'connected';
      const graceElapsed = Date.now() - BOOTED_AT > 25000;
      if (waConnected || graceElapsed) {
        console.log(
          `[Catchup] Found ${scheduledTodayCount} scheduled wish(es) for ${todayIso}, dispatching...`
        );
        await dispatchWishesForDate(todayIso, { includeFailed: false });
      }
    }
  } catch (err) {
    console.error('[Catchup] Error:', err.message);
  } finally {
    catchupInProgress = false;
  }
}

/**
 * Instant On-Demand Wish Trigger for Host Demo / Testing.
 * Creates/updates today's wish entry, generates poster, dispatches via WhatsApp & Email immediately.
 */
export async function sendInstantWish({ staffId, eventType = 'birthday' }) {
  if (!getDatabaseStatus().connected) {
    throw new Error('MongoDB Atlas is not connected yet.');
  }

  const staff = await Staff.findById(staffId);
  if (!staff) {
    throw new Error('Staff record not found.');
  }

  const todayIso = getTodayIsoIST();
  const settings = await getHostSettingsRaw();

  let wishDoc = await ScheduledWish.findOne({
    staffId: staff._id,
    eventType,
    eventDate: todayIso,
  });

  const wishId = wishDoc?.wishId || makeWishId(eventType, todayIso, staff._id);
  const content = buildPersonalizedWishContent({
    staff,
    eventType,
    targetIsoDate: todayIso,
    wishId,
    wishesSiteUrl: settings.wishesSiteUrl,
  });

  const poster = await generatePersonalizedPoster({
    staffName: staff.name,
    displayName: content.displayName,
    eventType,
    wishId,
    saveTempFile: true,
  });

  if (wishDoc) {
    wishDoc.staffName = staff.name;
    wishDoc.gender = staff.gender;
    wishDoc.designation = staff.designation;
    wishDoc.department = staff.department;
    wishDoc.whatsappNumber = staff.whatsappNumber;
    wishDoc.email = staff.email;
    wishDoc.age = content.age;
    wishDoc.milestoneYears = content.milestoneYears;
    wishDoc.displayName = content.displayName;
    wishDoc.salutationLine = content.salutationLine;
    wishDoc.headline = content.headline;
    wishDoc.profile = content.profile;
    wishDoc.webMessage = content.webMessage;
    wishDoc.whatsappText = content.whatsappText;
    wishDoc.emailSubject = content.emailSubject;
    wishDoc.wishLink = content.wishLink;
    wishDoc.imageTempBase64 = poster.buffer.toString('base64');
    wishDoc.imageTempFilename = poster.filename;
    wishDoc.imageStatus = 'ready';
    wishDoc.imageExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await wishDoc.save();
  } else {
    wishDoc = await ScheduledWish.create({
      wishId,
      staffId: staff._id,
      staffName: staff.name,
      gender: staff.gender,
      designation: staff.designation,
      department: staff.department,
      whatsappNumber: staff.whatsappNumber,
      email: staff.email,
      eventType,
      eventDate: todayIso,
      age: content.age,
      milestoneYears: content.milestoneYears,
      displayName: content.displayName,
      salutationLine: content.salutationLine,
      headline: content.headline,
      profile: content.profile,
      webMessage: content.webMessage,
      whatsappText: content.whatsappText,
      emailSubject: content.emailSubject,
      wishLink: content.wishLink,
      imageTempBase64: poster.buffer.toString('base64'),
      imageTempFilename: poster.filename,
      imageStatus: 'ready',
      imageExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'scheduled',
      analyzedAt: new Date(),
    });
  }

  return deliverScheduledWish(wishDoc);
}

/**
 * Dynamically arms/re-arms the daily analysis & dispatch cron jobs from HostSettings in MongoDB Atlas.
 */
export async function rescheduleJobsFromSettings() {
  const settings = await getHostSettingsRaw();
  const analysisCfg = parseHHMM(settings.analysisTime, '20:30');
  const dispatchCfg = parseHHMM(settings.dispatchTime, '00:00');

  if (analysisCronTask) {
    analysisCronTask.stop();
    analysisCronTask = null;
  }
  if (dispatchCronTask) {
    dispatchCronTask.stop();
    dispatchCronTask = null;
  }

  schedulerRuntime.analysisTime = analysisCfg.hhmm;
  schedulerRuntime.dispatchTime = dispatchCfg.hhmm;
  schedulerRuntime.analysisCron = analysisCfg.cronExpr;
  schedulerRuntime.dispatchCron = dispatchCfg.cronExpr;

  analysisCronTask = cron.schedule(
    analysisCfg.cronExpr,
    () => {
      analyzeAndPrepareForDate(getTomorrowIsoIST()).catch((err) => {
        console.error(`[Cron Analysis ${analysisCfg.hhmm}] Error:`, err.message);
      });
    },
    { timezone: APP_TZ }
  );

  dispatchCronTask = cron.schedule(
    dispatchCfg.cronExpr,
    () => {
      dispatchWishesForDate(getTodayIsoIST()).catch((err) => {
        console.error(`[Cron Dispatch ${dispatchCfg.hhmm}] Error:`, err.message);
      });
    },
    { timezone: APP_TZ }
  );

  console.log(
    `[Scheduler] Dynamic schedule armed (${APP_TZ}): Analysis=${analysisCfg.hhmm} (${analysisCfg.cronExpr}), Dispatch=${dispatchCfg.hhmm} (${dispatchCfg.cronExpr})`
  );
  return getSchedulerStatus();
}

/**
 * Starts the dynamic analysis cron, dynamic dispatch cron, and hourly 24-hour image cleanup cron.
 */
export async function startSchedulerJobs() {
  if (schedulerRuntime.jobsStarted) return;

  await rescheduleJobsFromSettings();

  // Every hour at :15: wipe temporary generated images older than 24h after send
  cleanupCronTask = cron.schedule(
    schedulerRuntime.cleanupCron,
    async () => {
      try {
        const res = await cleanupExpiredPosters();
        schedulerRuntime.lastCleanupRun = {
          ranAt: new Date().toISOString(),
          ...res,
        };
      } catch (err) {
        console.error('[Cron Cleanup] Error:', err.message);
      }
    },
    { timezone: APP_TZ }
  );

  schedulerRuntime.jobsStarted = true;
}
