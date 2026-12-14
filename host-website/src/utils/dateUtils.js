/**
 * Timezone-safe IST (Asia/Kolkata) date utilities.
 * Ensures 8:30 PM analysis and 12:00 AM dispatch always match college local calendar dates
 * regardless of whether the server runs in UTC (cloud) or IST (Windows local).
 */

const DEFAULT_TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';

/**
 * Returns { year, month, day, hour, minute, second, isoDate } in the configured timezone.
 */
export function getZonedParts(date = new Date(), timeZone = DEFAULT_TZ) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = Number(part.value);
    }
  }

  const year = parts.year;
  const month = parts.month;
  const day = parts.day;
  const hour = parts.hour === 24 ? 0 : parts.hour;
  const minute = parts.minute;
  const second = parts.second;

  const isoDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return { year, month, day, hour, minute, second, isoDate };
}

/**
 * Adds N calendar days to an ISO date string (YYYY-MM-DD) safely without DST drift.
 */
export function addDaysToIsoDate(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Returns today's ISO date (YYYY-MM-DD) in IST.
 */
export function getTodayIsoIST(now = new Date()) {
  return getZonedParts(now).isoDate;
}

/**
 * Returns tomorrow's ISO date (YYYY-MM-DD) in IST.
 */
export function getTomorrowIsoIST(now = new Date()) {
  return addDaysToIsoDate(getTodayIsoIST(now), 1);
}

/**
 * Parses a YYYY-MM-DD string (or Date) into { year, month, day }.
 */
export function parseDateParts(dateInput) {
  if (!dateInput) return null;
  if (typeof dateInput === 'string') {
    const match = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }
  if (dateInput instanceof Date && !Number.isNaN(dateInput.getTime())) {
    return {
      year: dateInput.getUTCFullYear(),
      month: dateInput.getUTCMonth() + 1,
      day: dateInput.getUTCDate(),
    };
  }
  return null;
}

/**
 * Checks whether a person's event date (dob or anniversary) falls on targetIsoDate (YYYY-MM-DD).
 * Handles Feb 29 on non-leap years gracefully (celebrates on Feb 28 if non-leap year).
 */
export function matchesMonthDay(eventDateStr, targetIsoDate) {
  const ev = parseDateParts(eventDateStr);
  const tgt = parseDateParts(targetIsoDate);
  if (!ev || !tgt) return false;

  if (ev.month === tgt.month && ev.day === tgt.day) {
    return true;
  }

  // Leap-day handling: Feb 29 falls on Feb 28 in non-leap years
  const isLeapYear = (tgt.year % 4 === 0 && tgt.year % 100 !== 0) || tgt.year % 400 === 0;
  if (!isLeapYear && ev.month === 2 && ev.day === 29 && tgt.month === 2 && tgt.day === 28) {
    return true;
  }

  return false;
}

/**
 * Calculates exact age on targetIsoDate (YYYY-MM-DD).
 */
export function calculateAgeOnDate(dobStr, targetIsoDate) {
  const dob = parseDateParts(dobStr);
  const tgt = parseDateParts(targetIsoDate);
  if (!dob || !tgt) return null;

  let age = tgt.year - dob.year;
  if (tgt.month < dob.month || (tgt.month === dob.month && tgt.day < dob.day)) {
    age -= 1;
  }
  return Math.max(0, age);
}

/**
 * Calculates exact wedding milestone years on targetIsoDate, if year is meaningful (>= 1950).
 */
export function calculateMilestoneYears(eventDateStr, targetIsoDate) {
  const ev = parseDateParts(eventDateStr);
  const tgt = parseDateParts(targetIsoDate);
  if (!ev || !tgt || ev.year < 1950) return null;

  const years = tgt.year - ev.year;
  return years > 0 ? years : null;
}

/**
 * Ordinal helper: 1 -> 1st, 2 -> 2nd, 3 -> 3rd, 20 -> 20th, etc.
 */
export function formatOrdinal(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '';
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Formats YYYY-MM-DD into readable display string e.g. "20 July 2007".
 */
export function formatReadableDate(isoDate) {
  const parts = parseDateParts(isoDate);
  if (!parts) return '';
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${parts.day} ${months[parts.month - 1]} ${parts.year}`;
}
