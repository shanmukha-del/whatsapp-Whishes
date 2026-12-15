import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addDaysToIsoDate,
  calculateAgeOnDate,
  calculateMilestoneYears,
  formatOrdinal,
  matchesMonthDay,
} from '../src/utils/dateUtils.js';
import { buildPersonalizedWishContent } from '../src/utils/messageEngine.js';
import { encryptSecret, decryptSecret } from '../src/utils/crypto.js';
import { normalizePhoneDigits } from '../src/services/settingsService.js';
import { generatePersonalizedPoster } from '../src/services/posterService.js';
import { selectTopWishIds } from '../src/routes/wishRoutes.js';
import {
  normalizeIsoDateInput,
  normalizeStaffRecord,
  planBulkStaffOperations,
} from '../src/utils/staffValidation.js';

test('dateUtils: exact age calculation for K. Shanmukhaswaroop (DOB 2007-07-20)', () => {
  assert.equal(calculateAgeOnDate('2007-07-20', '2027-07-20'), 20);
  assert.equal(calculateAgeOnDate('2007-07-20', '2026-07-20'), 19);
  assert.equal(calculateAgeOnDate('2007-07-20', '2027-07-19'), 19);
  assert.equal(matchesMonthDay('2007-07-20', '2027-07-20'), true);
  assert.equal(matchesMonthDay('2007-07-20', '2027-07-19'), false);
  assert.equal(addDaysToIsoDate('2026-07-19', 1), '2026-07-20');
});

test('dateUtils: leap day handling on non-leap vs leap year', () => {
  assert.equal(matchesMonthDay('1996-02-29', '2026-02-28'), true);
  assert.equal(matchesMonthDay('1996-02-29', '2028-02-29'), true);
  assert.equal(calculateMilestoneYears('2016-05-12', '2026-05-12'), 10);
  assert.equal(formatOrdinal(20), '20th');
  assert.equal(formatOrdinal(1), '1st');
  assert.equal(formatOrdinal(2), '2nd');
  assert.equal(formatOrdinal(3), '3rd');
});

test('messageEngine: predicts exact age & generates pedharikam/encouragement/college work text', () => {
  const youngStaff = {
    name: 'K. Shanmukhaswaroop',
    gender: 'Male',
    dob: '2007-07-20',
    designation: 'Student Coordinator',
    department: 'CSE',
  };

  const youngWish = buildPersonalizedWishContent({
    staff: youngStaff,
    eventType: 'birthday',
    targetIsoDate: '2027-07-20',
    wishId: 'vemu-test-20',
    wishesSiteUrl: 'https://wishes.vemu.example',
  });

  assert.equal(youngWish.age, 20);
  assert.match(youngWish.headline, /Happy 20th Birthday, K\. Shanmukhaswaroop!/);
  assert.match(youngWish.whatsappText, /https:\/\/wishes\.vemu\.example\/\?id=vemu-test-20/);
  assert.equal(youngWish.profile.tierKey, 'youthful_torchbearer');

  const seniorStaff = {
    name: 'Dr. Venkata Subbaiah',
    gender: 'Male',
    dob: '1978-08-15',
    anniversaryDate: '2006-08-15',
    designation: 'Professor',
    department: 'ECE',
    joinedYear: 2010,
  };

  const seniorWish = buildPersonalizedWishContent({
    staff: seniorStaff,
    eventType: 'anniversary',
    targetIsoDate: '2026-08-15',
    wishId: 'vemu-anni-20',
    wishesSiteUrl: 'https://wishes.vemu.example',
  });

  assert.equal(seniorWish.age, 48);
  assert.equal(seniorWish.milestoneYears, 20);
  assert.equal(seniorWish.profile.tierKey, 'esteemed_pedharikam');
  assert.match(seniorWish.headline, /20th Wedding Anniversary/);
  assert.match(seniorWish.webMessage, /16\+ inspiring years with VEMU/);
});

test('crypto & phone helpers: roundtrip SMTP password encryption and phone normalization', () => {
  const encrypted = encryptSecret('app-pass-xyz-123');
  assert.notEqual(encrypted, 'app-pass-xyz-123');
  assert.equal(decryptSecret(encrypted), 'app-pass-xyz-123');
  assert.equal(normalizePhoneDigits('9876543210'), '919876543210');
  assert.equal(normalizePhoneDigits('+91 98765-43210'), '919876543210');
});

test('posterService: renders Birthday and Anniversary posters cleanly in memory', async () => {
  const bday = await generatePersonalizedPoster({
    staffName: 'K. Shanmukhaswaroop',
    displayName: 'Mr. K. Shanmukhaswaroop',
    eventType: 'birthday',
    wishId: 'unit-bday',
    saveTempFile: false,
  });
  assert.equal(bday.width, 1122);
  assert.equal(bday.height, 1528);
  assert.ok(bday.buffer.length > 500000);

  const anni = await generatePersonalizedPoster({
    staffName: 'Dr. Venkata Subbaiah',
    displayName: 'Respected Dr. Venkata Subbaiah',
    eventType: 'anniversary',
    wishId: 'unit-anni',
    saveTempFile: false,
  });
  assert.equal(anni.width, 1122);
  assert.equal(anni.height, 1528);
  assert.ok(anni.buffer.length > 500000);
});

test('wishRoutes: selectTopWishIds orders by eventDate desc then createdAt desc', () => {
  const sample = [
    { _id: 'a', eventDate: '2026-12-14', createdAt: '2026-12-14T10:00:00Z' },
    { _id: 'b', eventDate: '2026-12-15', createdAt: '2026-12-14T18:30:00Z' },
    { _id: 'c', eventDate: '2026-12-15', createdAt: '2026-12-15T09:00:00Z' },
    { _id: 'd', eventDate: '2026-12-13', createdAt: '2026-12-13T12:00:00Z' },
  ];
  assert.deepEqual(selectTopWishIds(sample, 3), ['c', 'b', 'a']);
});

test('staffValidation: normalizes DD-MM-YYYY dates & plans efficient MongoDB bulk operations', () => {
  assert.equal(normalizeIsoDateInput('20-07-2007'), '2007-07-20');
  assert.equal(normalizeIsoDateInput('15/08/1982'), '1982-08-15');

  const norm = normalizeStaffRecord({
    name: ' Dr. P. Rao ',
    gender: 'm',
    dob: '15/08/1982',
    whatsappNumber: '9876543210',
    email: 'PRao@VEMU.ORG ',
    joinedYear: '2015',
  });
  assert.equal(norm.gender, 'Male');
  assert.equal(norm.dob, '1982-08-15');
  assert.equal(norm.whatsappNumber, '919876543210');
  assert.equal(norm.email, 'prao@vemu.org');

  const existing = [{ _id: 'id1', email: 'old@vemu.org', whatsappNumber: '919999999999' }];
  const planSkip = planBulkStaffOperations(
    [
      { name: 'New User', gender: 'Female', dob: '1998-05-01', whatsappNumber: '9876501234', email: 'new@vemu.org' },
      { name: 'Existing User', gender: 'Male', dob: '1980-01-01', whatsappNumber: '919999999999', email: 'old@vemu.org' },
      { name: '', gender: 'Male', dob: 'bad-date', whatsappNumber: '123', email: 'bad' },
    ],
    existing,
    'skip'
  );
  assert.equal(planSkip.insertedCount, 1);
  assert.equal(planSkip.skippedCount, 1);
  assert.equal(planSkip.failedCount, 1);
  assert.equal(planSkip.operations.length, 1);
});
