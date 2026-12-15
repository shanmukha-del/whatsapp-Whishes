import { Router } from 'express';
import { Staff } from '../models/Staff.js';
import { ScheduledWish } from '../models/ScheduledWish.js';
import { getDatabaseStatus } from '../config/db.js';
import { normalizePhoneDigits } from '../services/settingsService.js';
import {
  normalizeIsoDateInput,
  normalizeStaffRecord,
  planBulkStaffOperations,
  validateStaffPayload,
} from '../utils/staffValidation.js';
import {
  calculateAgeOnDate,
  getTodayIsoIST,
  parseDateParts,
} from '../utils/dateUtils.js';

const router = Router();

function ensureDb(res) {
  if (!getDatabaseStatus().connected) {
    res.status(503).json({
      error:
        'MongoDB Atlas is not connected yet. Add MONGODB_URI in host-website/.env and restart.',
    });
    return false;
  }
  return true;
}

function daysUntilNextOccurrence(dateStr, todayIso) {
  const ev = parseDateParts(dateStr);
  const tgt = parseDateParts(todayIso);
  if (!ev || !tgt) return null;

  const todayUtc = Date.UTC(tgt.year, tgt.month - 1, tgt.day);
  let nextUtc = Date.UTC(tgt.year, ev.month - 1, ev.day);
  if (nextUtc < todayUtc) {
    nextUtc = Date.UTC(tgt.year + 1, ev.month - 1, ev.day);
  }
  return Math.round((nextUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

router.get('/', async (req, res) => {
  if (!ensureDb(res)) return;
  try {
    const q = String(req.query.q || '').trim();
    const filter = q
      ? {
          $or: [
            { name: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } },
            { whatsappNumber: { $regex: q, $options: 'i' } },
            { department: { $regex: q, $options: 'i' } },
            { designation: { $regex: q, $options: 'i' } },
          ],
        }
      : {};

    const list = await Staff.find(filter).sort({ createdAt: -1 }).lean();
    const todayIso = getTodayIsoIST();

    const enriched = list.map((s) => ({
      ...s,
      currentAge: calculateAgeOnDate(s.dob, todayIso),
      daysUntilBirthday: daysUntilNextOccurrence(s.dob, todayIso),
      daysUntilAnniversary: s.anniversaryDate
        ? daysUntilNextOccurrence(s.anniversaryDate, todayIso)
        : null,
    }));

    res.json({ staff: enriched, count: enriched.length, todayIso });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  if (!ensureDb(res)) return;
  const errors = validateStaffPayload(req.body, false);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join(' ') });
  }

  try {
    const clean = normalizeStaffRecord(req.body);
    const created = await Staff.create(clean);

    res.status(201).json({ staff: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/bulk', async (req, res) => {
  if (!ensureDb(res)) return;
  const rawRecords = Array.isArray(req.body?.records) ? req.body.records : null;
  if (!rawRecords || rawRecords.length === 0) {
    return res.status(400).json({ error: 'Provide at least one staff row to import.' });
  }
  if (rawRecords.length > 1000) {
    return res.status(400).json({ error: 'Maximum 1000 staff rows allowed per Excel upload.' });
  }

  const duplicateMode = req.body?.duplicateMode === 'update' ? 'update' : 'skip';

  try {
    const existingStaff = await Staff.find({}, { _id: 1, whatsappNumber: 1, email: 1 }).lean();
    const plan = planBulkStaffOperations(rawRecords, existingStaff, duplicateMode);

    if (plan.operations.length > 0) {
      await Staff.bulkWrite(plan.operations, { ordered: false });
    }

    res.status(201).json({
      ok: true,
      totalReceived: rawRecords.length,
      insertedCount: plan.insertedCount,
      updatedCount: plan.updatedCount,
      skippedCount: plan.skippedCount,
      failedCount: plan.failedCount,
      rowErrors: plan.rowErrors.slice(0, 50),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  if (!ensureDb(res)) return;
  const errors = validateStaffPayload(req.body, true);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join(' ') });
  }

  try {
    const updates = {};
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
    if (req.body.gender !== undefined) updates.gender = req.body.gender;
    if (req.body.dob !== undefined) updates.dob = normalizeIsoDateInput(req.body.dob);
    if (req.body.anniversaryDate !== undefined) {
      updates.anniversaryDate = req.body.anniversaryDate
        ? normalizeIsoDateInput(req.body.anniversaryDate)
        : '';
    }
    if (req.body.whatsappNumber !== undefined) {
      updates.whatsappNumber = normalizePhoneDigits(req.body.whatsappNumber);
    }
    if (req.body.email !== undefined) updates.email = String(req.body.email).trim().toLowerCase();
    if (req.body.designation !== undefined) updates.designation = String(req.body.designation).trim();
    if (req.body.department !== undefined) updates.department = String(req.body.department).trim();
    if (req.body.joinedYear !== undefined) {
      updates.joinedYear = req.body.joinedYear ? Number(req.body.joinedYear) : null;
    }
    if (req.body.notes !== undefined) updates.notes = String(req.body.notes).trim();
    if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);

    const updated = await Staff.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Staff record not found.' });
    }

    res.json({ staff: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  if (!ensureDb(res)) return;
  try {
    const deleted = await Staff.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Staff record not found.' });
    }
    // Remove unsent future scheduled entries for deleted staff member
    await ScheduledWish.deleteMany({ staffId: deleted._id, status: 'scheduled' });
    res.json({ ok: true, deletedId: deleted._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
