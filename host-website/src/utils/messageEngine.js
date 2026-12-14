import { calculateAgeOnDate, calculateMilestoneYears, formatOrdinal } from './dateUtils.js';

/**
 * Determines respectful salutation & honorifics from gender and exact age.
 */
function buildHonorifics(staff, age) {
  const gender = (staff.gender || '').toLowerCase();
  const isSenior = typeof age === 'number' && age >= 40;
  const isMid = typeof age === 'number' && age >= 28 && age < 40;

  let prefix = '';
  let respectTitle = 'Dear';

  if (gender === 'male') {
    prefix = 'Mr.';
    respectTitle = isSenior ? 'Respected Sir' : isMid ? 'Dear Sir' : 'Dear';
  } else if (gender === 'female') {
    prefix = 'Ms.';
    respectTitle = isSenior ? 'Respected Madam' : isMid ? 'Dear Madam' : 'Dear';
  } else {
    prefix = '';
    respectTitle = isSenior ? 'Respected' : 'Dear';
  }

  const displayName = prefix ? `${prefix} ${staff.name}` : staff.name;
  const salutationLine =
    gender === 'male' && isSenior
      ? `Respected ${displayName}`
      : gender === 'female' && isSenior
      ? `Respected ${displayName}`
      : `Dear ${displayName}`;

  return { prefix, respectTitle, displayName, salutationLine, isSenior };
}

/**
 * Age-based Seniority ("Pedharikam"), Encouragement & VEMU Work Contribution Profile.
 * Dynamically inspects exact age (and optional designation/department/joinedYear)
 * to produce deeply personalized, inspiring messages.
 */
export function getAgeWisdomProfile(age, staff = {}) {
  const role = staff.designation?.trim() || 'valued member';
  const dept = staff.department?.trim() ? ` in the ${staff.department.trim()} department` : '';
  const safeAge = typeof age === 'number' ? age : 30;

  if (safeAge <= 23) {
    return {
      tierKey: 'youthful_torchbearer',
      tierLabel: 'Youthful Torchbearer & Emerging Achiever',
      badgeText: safeAge ? `Milestone ${safeAge} — Fresh Brilliance` : 'Emerging Achiever',
      pedharikamLine:
        `At ${safeAge}, your vibrant energy, sharp curiosity, and humble respect for seniors bring a refreshing spark to the entire VEMU campus.`,
      encouragementLine:
        `Keep dreaming bold, embracing every challenge with courage, and turning every classroom and lab moment into a stepping stone toward greatness.`,
      workImpactLine:
        `Your enthusiastic dedication as ${role}${dept} inspires students and colleagues alike and strengthens VEMU Institute of Technology's spirit of excellence.`,
    };
  }

  if (safeAge <= 30) {
    return {
      tierKey: 'dynamic_mentor',
      tierLabel: 'Dynamic Innovator & Rising Mentor',
      badgeText: `${safeAge} Years — Driven & Inspiring`,
      pedharikamLine:
        `Turning ${safeAge} reflects a remarkable blend of youthful drive and thoughtful maturity that earns genuine admiration across VEMU.`,
      encouragementLine:
        `May this year unlock landmark achievements, new breakthroughs in your career, and boundless confidence in every endeavor you lead.`,
      workImpactLine:
        `Your tireless commitment and energetic contribution as ${role}${dept} elevate VEMU Institute of Technology every single day.`,
    };
  }

  if (safeAge <= 40) {
    return {
      tierKey: 'guiding_pillar',
      tierLabel: 'Dedicated Builder & Guiding Force',
      badgeText: `${safeAge} Years — Wisdom in Action`,
      pedharikamLine:
        `At ${safeAge}, your balanced wisdom, dignified character, and steady leadership set a shining example for both young staff and aspiring students.`,
      encouragementLine:
        `May your passion continue to flourish, bringing lasting fulfillment, good health, and proud milestones in the years ahead.`,
      workImpactLine:
        `Through your consistent excellence and sincere service as ${role}${dept}, you play a vital role in upholding VEMU Institute of Technology's Autonomous, NBA & NAAC A+ legacy.`,
    };
  }

  if (safeAge <= 52) {
    return {
      tierKey: 'esteemed_pedharikam',
      tierLabel: 'Esteemed Pillar of Wisdom & Mentorship',
      badgeText: `${safeAge} Years — Respected Leadership`,
      pedharikamLine:
        `Your noble maturity, grace, and respected stature ("Pedharikam") at ${safeAge} anchor our academic community with warmth, fairness, and inspiration.`,
      encouragementLine:
        `We pray that this new year blesses you with vibrant health, deep peace, and immense joy as your guidance continues to light countless paths.`,
      workImpactLine:
        `Your selfless mentorship and remarkable contributions as ${role}${dept} have shaped generations of learners and enriched VEMU Institute of Technology.`,
    };
  }

  if (safeAge <= 59) {
    return {
      tierKey: 'senior_luminary',
      tierLabel: 'Distinguished Senior Luminary',
      badgeText: `${safeAge} Years — Distinguished Legacy`,
      pedharikamLine:
        `At ${safeAge}, your profound experience, dignified presence, and compassionate leadership remain a treasured guiding light for our entire institution.`,
      encouragementLine:
        `Wishing you continued vitality, joyful moments with loved ones, and endless pride in the enduring legacy you nurture.`,
      workImpactLine:
        `VEMU Institute of Technology deeply honors your years of unwavering devotion, excellence, and institutional wisdom as ${role}${dept}.`,
    };
  }

  return {
    tierKey: 'revered_elder',
    tierLabel: 'Revered Elder & Timeless Inspiration',
    badgeText: `${safeAge} Years — Revered Excellence`,
    pedharikamLine:
      `Reaching ${safeAge} with such grace, humility, and towering wisdom is an inspiration to everyone fortunate enough to work alongside you.`,
    encouragementLine:
      `May the coming year surround you with radiant health, serene happiness, and the heartfelt gratitude of every life you have touched.`,
    workImpactLine:
      `Your extraordinary service and noble guidance as ${role}${dept} stand as a proud cornerstone of VEMU Institute of Technology.`,
  };
}

/**
 * Generates personalized WhatsApp, Email, and 3D Wishes Web payloads for a staff member.
 */
export function buildPersonalizedWishContent({ staff, eventType, targetIsoDate, wishId, wishesSiteUrl }) {
  const age = calculateAgeOnDate(staff.dob, targetIsoDate);
  const milestoneYears =
    eventType === 'anniversary'
      ? calculateMilestoneYears(staff.anniversaryDate, targetIsoDate)
      : null;

  const { displayName, salutationLine } = buildHonorifics(staff, age);
  const profile = getAgeWisdomProfile(age, staff);

  const baseWishesUrl = (wishesSiteUrl || 'http://localhost:5500').replace(/\/+$/, '');
  const wishLink = `${baseWishesUrl}/?id=${encodeURIComponent(wishId)}`;

  const joinedYearsNote =
    staff.joinedYear && Number(staff.joinedYear) >= 1980
      ? (() => {
          const targetYear = Number(targetIsoDate.slice(0, 4));
          const tenure = targetYear - Number(staff.joinedYear);
          return tenure > 0 ? ` (${tenure}+ inspiring years with VEMU!)` : '';
        })()
      : '';

  const customAchievementNote = staff.notes?.trim()
    ? ` We especially celebrate ${staff.notes.trim()}.`
    : '';

  if (eventType === 'birthday') {
    const ageHeadline = age ? `Happy ${formatOrdinal(age)} Birthday` : 'Happy Birthday';
    const headline = `${ageHeadline}, ${staff.name}!`;

    const webMessage = [
      `${salutationLine},`,
      `Warmest ${age ? `${formatOrdinal(age)} ` : ''}Birthday Greetings from the entire VEMU Institute of Technology family!`,
      `${profile.pedharikamLine} ${profile.workImpactLine}${joinedYearsNote}${customAchievementNote}`,
      `${profile.encouragementLine}`,
      `Wishing you good health, boundless happiness, and enduring success in every chapter ahead!`,
    ].join('\n\n');

    const whatsappText = [
      `🎉✨ *${ageHeadline.toUpperCase()}!* ✨🎉`,
      ``,
      `${salutationLine},`,
      `On behalf of *VEMU Institute of Technology (Autonomous | NBA | NAAC A+)*, we wish you a truly joyous and blessed *${age ? `${formatOrdinal(age)} ` : ''}Birthday*! 🎂🌟`,
      ``,
      `💛 *Honoring You at ${age || 'Your Milestone'}:*`,
      `${profile.pedharikamLine}`,
      ``,
      `🏛️ *Your Impact at VEMU:*`,
      `${profile.workImpactLine}${joinedYearsNote}${customAchievementNote}`,
      ``,
      `🚀 *Our Encouragement & Blessings:*`,
      `${profile.encouragementLine}`,
      ``,
      `🎁 *Open Your Interactive 3D Golden Celebration Page:*`,
      `👉 ${wishLink}`,
      ``,
      `_Best Wishes From,_`,
      `*Vemu Institute of Technology* 🌺`,
    ].join('\n');

    const emailSubject = `🎉 ${ageHeadline}, ${displayName} — Warm Wishes from VEMU Institute of Technology`;

    return {
      age,
      milestoneYears,
      displayName,
      salutationLine,
      headline,
      profile,
      wishLink,
      webMessage,
      whatsappText,
      emailSubject,
    };
  }

  // Anniversary event
  const anniversaryTitle = milestoneYears
    ? `Happy ${formatOrdinal(milestoneYears)} Wedding Anniversary`
    : 'Happy Wedding Anniversary';
  const headline = `${anniversaryTitle}, ${staff.name}!`;

  const webMessage = [
    `${salutationLine},`,
    `Heartfelt ${milestoneYears ? `${formatOrdinal(milestoneYears)} ` : ''}Wedding Anniversary Wishes from VEMU Institute of Technology!`,
    `May this special day bring deeper love, radiant happiness, and enduring togetherness into your family life. ${profile.pedharikamLine}`,
    `${profile.workImpactLine}${joinedYearsNote} We admire the grace and dedication you bring both to your home and to VEMU.`,
    `Wishing you and your family many more decades of laughter, harmony, and shared blessings!`,
  ].join('\n\n');

  const whatsappText = [
    `💍✨ *${anniversaryTitle.toUpperCase()}!* ✨💍`,
    ``,
    `${salutationLine},`,
    `Warmest *Wedding Anniversary* greetings from *VEMU Institute of Technology (Autonomous | NBA | NAAC A+)*! 🌹💖`,
    ``,
    `🥂 *Blessings for Togetherness:*`,
    `May this cherished milestone bring even more love, harmony, happiness, and unforgettable memories into your life together.`,
    ``,
    `🏛️ *With Deep Appreciation from VEMU:*`,
    `${profile.pedharikamLine} ${profile.workImpactLine}${joinedYearsNote}`,
    ``,
    `🎁 *Open Your Interactive 3D Golden Anniversary Celebration:*`,
    `👉 ${wishLink}`,
    ``,
    `_Best Wishes From,_`,
    `*Vemu Institute of Technology* 💐`,
  ].join('\n');

  const emailSubject = `💍 ${anniversaryTitle}, ${displayName} — Best Wishes from VEMU Institute of Technology`;

  return {
    age,
    milestoneYears,
    displayName,
    salutationLine,
    headline,
    profile,
    wishLink,
    webMessage,
    whatsappText,
    emailSubject,
  };
}
