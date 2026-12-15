import { normalizePhoneDigits } from '../services/settingsService.js';

export function normalizeGender(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'male' || s === 'm') return 'Male';
  if (s === 'female' || s === 'f') return 'Female';
  if (s === 'other' || s === 'o') return 'Other';
  return '';
}

/**
 * Accepts YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, or YYYY/MM/DD and returns strict YYYY-MM-DD (or '').
 */
export function normalizeIsoDateInput(raw) {
  if (raw === undefined || raw === null) return '';
  const s = String(raw).trim();
  if (!s) return '';

  let y;
  let m;
  let d;
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);

  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (dmyMatch) {
    d = Number(dmyMatch[1]);
    m = Number(dmyMatch[2]);
    y = Number(dmyMatch[3]);
  } else {
    return s; // preserve invalid raw value so validator can flag exact mistake
  }

  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return s;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return s;
  }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function normalizeStaffRecord(raw = {}) {
  const joinedRaw = raw.joinedYear !== undefined && raw.joinedYear !== null ? String(raw.joinedYear).trim() : '';
  const joinedNum = joinedRaw !== '' && /^\d{4}$/.test(joinedRaw) ? Number(joinedRaw) : joinedRaw === '' ? null : NaN;

  return {
    name: String(raw.name || '').trim(),
    gender: normalizeGender(raw.gender) || String(raw.gender || '').trim(),
    dob: normalizeIsoDateInput(raw.dob),
    anniversaryDate: raw.anniversaryDate ? normalizeIsoDateInput(raw.anniversaryDate) : '',
    whatsappNumber: normalizePhoneDigits(raw.whatsappNumber),
    email: String(raw.email || '').trim().toLowerCase(),
    designation: String(raw.designation || '').trim(),
    department: String(raw.department || '').trim(),
    joinedYear: joinedNum,
    notes: String(raw.notes || '').trim(),
    isActive: raw.isActive !== undefined ? Boolean(raw.isActive) : true,
  };
}

export function validateStaffPayload(body = {}, isUpdate = false) {
  const errors = [];
  if (!isUpdate || body.name !== undefined) {
    if (!body.name || !String(body.name).trim()) errors.push('Name is required.');
  }
  if (!isUpdate || body.gender !== undefined) {
    if (!['Male', 'Female', 'Other'].includes(body.gender)) {
      errors.push('Gender must be Male, Female, or Other.');
    }
  }
  if (!isUpdate || body.dob !== undefined) {
    const dob = normalizeIsoDateInput(body.dob);
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      errors.push('Date of Birth (YYYY-MM-DD) is required.');
    }
  }
  if (body.anniversaryDate !== undefined && body.anniversaryDate !== '') {
    const anni = normalizeIsoDateInput(body.anniversaryDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(anni)) {
      errors.push('Anniversary Date must be YYYY-MM-DD or left blank.');
    }
  }
  if (!isUpdate || body.whatsappNumber !== undefined) {
    const digits = normalizePhoneDigits(body.whatsappNumber);
    if (!digits || digits.length < 10) {
      errors.push('Valid WhatsApp number (at least 10 digits) is required.');
    }
  }
  if (!isUpdate || body.email !== undefined) {
    const email = String(body.email || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Valid personal Email address is required.');
    }
  }
  if (body.joinedYear !== undefined && body.joinedYear !== null && body.joinedYear !== '') {
    const yr = Number(body.joinedYear);
    if (Number.isNaN(yr) || yr < 1950 || yr > 2050) {
      errors.push('Joined Year must be a 4-digit year (1950-2050) or blank.');
    }
  }
  return errors;
}

/**
 * Validates and plans efficient MongoDB bulkWrite operations for Excel imports.
 */
export function planBulkStaffOperations(rawRecords = [], existingStaff = [], duplicateMode = 'skip') {
  const byEmail = new Map();
  const byPhone = new Map();
  for (const s of existingStaff) {
    if (s.email) byEmail.set(String(s.email).toLowerCase(), s._id);
    if (s.whatsappNumber) byPhone.set(normalizePhoneDigits(s.whatsappNumber), s._id);
  }

  const seenEmails = new Set();
  const seenPhones = new Set();
  const operations = [];
  const rowErrors = [];
  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  rawRecords.forEach((raw, idx) => {
    const rowNumber = Number(raw._rowNumber) || idx + 1;
    const rec = normalizeStaffRecord(raw);
    const errors = validateStaffPayload(rec, false);

    if (errors.length > 0) {
      rowErrors.push({ rowNumber, name: rec.name || '(Blank)', errors });
      return;
    }

    if (seenEmails.has(rec.email) || seenPhones.has(rec.whatsappNumber)) {
      skippedCount += 1;
      return;
    }
    seenEmails.add(rec.email);
    seenPhones.add(rec.whatsappNumber);

    const existingId = byEmail.get(rec.email) || byPhone.get(rec.whatsappNumber);
    if (existingId) {
      if (duplicateMode === 'update') {
        operations.push({
          updateOne: {
            filter: { _id: existingId },
            update: { $set: rec },
          },
        });
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      return;
    }

    operations.push({
      insertOne: {
        document: rec,
      },
    });
    insertedCount += 1;
  });

  return {
    operations,
    insertedCount,
    updatedCount,
    skippedCount,
    failedCount: rowErrors.length,
    rowErrors,
  };
}
