import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ScheduledWish } from '../models/ScheduledWish.js';
import { getDatabaseStatus } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATES_DIR = path.resolve(__dirname, '../../assets/templates');
const FONTS_DIR = path.resolve(__dirname, '../../assets/fonts');
const TEMP_POSTERS_DIR = path.resolve(__dirname, '../../temp_posters');

let fontsRegistered = false;

function ensureFontsRegistered() {
  if (fontsRegistered) return;
  const fontMap = [
    { file: 'KaushanScript-Regular.ttf', family: 'VemuBrushScript' },
    { file: 'Poppins-BoldItalic.ttf', family: 'VemuPoppinsBoldItalic' },
    { file: 'Poppins-SemiBoldItalic.ttf', family: 'VemuPoppinsSemiItalic' },
  ];

  for (const f of fontMap) {
    const fullPath = path.join(FONTS_DIR, f.file);
    if (fs.existsSync(fullPath)) {
      GlobalFonts.registerFromPath(fullPath, f.family);
    }
  }
  fontsRegistered = true;
}

const TEMPLATE_LAYOUT = {
  birthday: {
    file: 'bday_greetings.png',
    splitY: 634,
    tileStartY: 269,
    tileHeight: 21,
    insertBands: 6, // 126px dedicated name showcase space
  },
  anniversary: {
    file: 'anni_poster.png',
    splitY: 635,
    tileStartY: 274,
    tileHeight: 21,
    insertBands: 6, // 126px dedicated name showcase space
  },
};

/**
 * Draws a crisp vector 4-point golden sparkle star (zero font-glyph dependency).
 */
function drawGoldenStar(ctx, cx, cy, outerR, innerR) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.shadowColor = 'rgba(75, 2, 14, 0.75)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FFE047';
  ctx.fill();
  ctx.restore();
}

/**
 * Splits a very long name into two balanced lines if needed so it never clips or shrinks too small.
 */
function wrapBalancedLines(ctx, text, maxWidth) {
  const words = text.trim().split(/\s+/);
  if (words.length <= 1) return [text];

  let bestLines = [text];
  let bestDiff = Infinity;

  for (let i = 1; i < words.length; i++) {
    const line1 = words.slice(0, i).join(' ');
    const line2 = words.slice(i).join(' ');
    const w1 = ctx.measureText(line1).width;
    const w2 = ctx.measureText(line2).width;
    if (w1 <= maxWidth && w2 <= maxWidth) {
      const diff = Math.abs(w1 - w2);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestLines = [line1, line2];
      }
    }
  }

  return bestLines;
}

/**
 * Computes optimal font size and line wrapping inside safe margins so text never clips or overlaps.
 */
function fitNameTypography(ctx, rawName, maxWidth) {
  const name = rawName.trim().replace(/\s+/g, ' ');
  for (let size = 60; size >= 34; size -= 2) {
    ctx.font = `${size}px "VemuBrushScript", Georgia, serif`;
    if (ctx.measureText(name).width <= maxWidth) {
      return { fontSize: size, lines: [name] };
    }
  }

  // Try 2-line balanced layout for extra-long names
  for (let size = 44; size >= 26; size -= 2) {
    ctx.font = `${size}px "VemuBrushScript", Georgia, serif`;
    const lines = wrapBalancedLines(ctx, name, maxWidth);
    if (lines.length === 2 || ctx.measureText(lines[0]).width <= maxWidth) {
      return { fontSize: size, lines };
    }
  }

  ctx.font = `24px "VemuBrushScript", Georgia, serif`;
  return { fontSize: 24, lines: [name] };
}

/**
 * Draws the personalized poster image using the exact template style with zero overlapping/clipping.
 * Returns { buffer, filename, filePath, width, height }.
 */
export async function generatePersonalizedPoster({
  staffName,
  displayName,
  eventType,
  wishId,
  saveTempFile = true,
}) {
  ensureFontsRegistered();
  const typeKey = eventType === 'anniversary' ? 'anniversary' : 'birthday';
  const cfg = TEMPLATE_LAYOUT[typeKey];
  const templatePath = path.join(TEMPLATES_DIR, cfg.file);

  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template missing: ${templatePath}`);
  }

  const baseImg = await loadImage(templatePath);
  const w = baseImg.width;
  const h = baseImg.height;
  const insertH = cfg.tileHeight * cfg.insertBands; // 126px
  const outH = h + insertH;

  const canvas = createCanvas(w, outH);
  const ctx = canvas.getContext('2d');

  // 1. Top portion of original poster (0 .. splitY)
  ctx.drawImage(baseImg, 0, 0, w, cfg.splitY, 0, 0, w, cfg.splitY);

  // 2. Seamless crimson polka-dot background continuation across insertH
  for (let band = 0; band < cfg.insertBands; band++) {
    const destY = cfg.splitY + band * cfg.tileHeight;
    ctx.drawImage(
      baseImg,
      0,
      cfg.tileStartY,
      w,
      cfg.tileHeight,
      0,
      destY,
      w,
      cfg.tileHeight
    );
  }

  // Soft radial highlight in the center of the inserted band to match poster vignette lighting
  const bgGlow = ctx.createRadialGradient(
    w / 2,
    cfg.splitY + insertH / 2,
    30,
    w / 2,
    cfg.splitY + insertH / 2,
    w * 0.46
  );
  bgGlow.addColorStop(0, 'rgba(202, 16, 46, 0.28)');
  bgGlow.addColorStop(0.65, 'rgba(182, 11, 38, 0.08)');
  bgGlow.addColorStop(1, 'rgba(145, 5, 28, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, cfg.splitY, w, insertH);

  // 3. Bottom portion of original poster shifted cleanly downward by insertH
  ctx.drawImage(
    baseImg,
    0,
    cfg.splitY,
    w,
    h - cfg.splitY,
    0,
    cfg.splitY + insertH,
    w,
    h - cfg.splitY
  );

  // 4. Render polite kicker + golden brush-script name inside the dedicated 126px band
  const centerX = w / 2;
  const bandTop = cfg.splitY;
  const labelText = displayName && displayName !== staffName ? 'Warmest Wishes To' : 'Warmest Wishes To';

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Crisp white italic kicker matching poster's "Happy" & body typography
  ctx.font = '22px "VemuPoppinsSemiItalic", "Segoe UI", sans-serif';
  ctx.shadowColor = 'rgba(72, 2, 14, 0.7)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FFF7EB';
  ctx.fillText(labelText, centerX, bandTop + 22);

  // Measure and fit full name (using displayName e.g. "Mr. K. Shanmukhaswaroop" or clean staffName)
  const targetName = (displayName || staffName || '').trim();
  const safeMaxWidth = w - 220; // >= 110px clean margin on each side
  const { fontSize, lines } = fitNameTypography(ctx, targetName, safeMaxWidth);

  ctx.font = `${fontSize}px "VemuBrushScript", Georgia, serif`;

  const renderLine = (line, yCenter) => {
    const metrics = ctx.measureText(line);
    const halfW = metrics.width / 2;

    // Deep mahogany-crimson shadow matching "Birthday" / "Anniversary" depth
    ctx.save();
    ctx.shadowColor = 'rgba(75, 2, 14, 0.85)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;

    // Subtle crisp outline stroke
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(104, 5, 20, 0.72)';
    ctx.strokeText(line, centerX, yCenter);

    // Rich golden yellow gradient matching the poster script color (#FFD200)
    const goldGrad = ctx.createLinearGradient(0, yCenter - fontSize * 0.55, 0, yCenter + fontSize * 0.55);
    goldGrad.addColorStop(0, '#FFF6A3');
    goldGrad.addColorStop(0.35, '#FFE033');
    goldGrad.addColorStop(0.75, '#FFD000');
    goldGrad.addColorStop(1, '#F2AE00');
    ctx.fillStyle = goldGrad;
    ctx.fillText(line, centerX, yCenter);
    ctx.restore();

    return halfW;
  };

  if (lines.length === 1) {
    const lineY = bandTop + 76;
    const halfW = renderLine(lines[0], lineY);

    // Decorative golden vector star flourishes flanking the name safely inside margins
    const ornamentOffset = halfW + 28;
    if (centerX - ornamentOffset > 70) {
      drawGoldenStar(ctx, centerX - ornamentOffset, lineY - 2, 11, 3.6);
      drawGoldenStar(ctx, centerX + ornamentOffset, lineY - 2, 11, 3.6);
    }
  } else {
    renderLine(lines[0], bandTop + 58);
    renderLine(lines[1], bandTop + 98);
  }

  // Subtle golden horizontal accent line just above body text (inside band bottom)
  const lineHalf = Math.min(260, w * 0.24);
  const accentGrad = ctx.createLinearGradient(centerX - lineHalf, 0, centerX + lineHalf, 0);
  accentGrad.addColorStop(0, 'rgba(255, 212, 0, 0)');
  accentGrad.addColorStop(0.5, 'rgba(255, 224, 90, 0.75)');
  accentGrad.addColorStop(1, 'rgba(255, 212, 0, 0)');
  ctx.fillStyle = accentGrad;
  ctx.fillRect(centerX - lineHalf, bandTop + insertH - 6, lineHalf * 2, 2);

  ctx.restore();

  const buffer = canvas.toBuffer('image/png');
  const safeId = (wishId || `preview_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeId}.png`;
  let filePath = null;

  if (saveTempFile) {
    fs.mkdirSync(TEMP_POSTERS_DIR, { recursive: true });
    filePath = path.join(TEMP_POSTERS_DIR, filename);
    fs.writeFileSync(filePath, buffer);
  }

  return {
    buffer,
    filename,
    filePath,
    width: w,
    height: outH,
  };
}

/**
 * Deletes temporary poster file from disk if it exists.
 */
export function removeTempPosterFile(filename) {
  if (!filename) return;
  const fullPath = path.join(TEMP_POSTERS_DIR, path.basename(filename));
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

/**
 * Automatically wipes generated poster images from MongoDB Atlas and disk
 * once their 24-hour post-send expiry timestamp has elapsed.
 */
export async function cleanupExpiredPosters() {
  const now = new Date();
  let wipedDbCount = 0;
  let wipedFileCount = 0;

  if (getDatabaseStatus().connected) {
    const expired = await ScheduledWish.find({
      imageStatus: 'ready',
      imageExpiresAt: { $ne: null, $lte: now },
    }).select('_id wishId imageTempFilename');

    for (const doc of expired) {
      if (doc.imageTempFilename) {
        removeTempPosterFile(doc.imageTempFilename);
        wipedFileCount += 1;
      }
      await ScheduledWish.updateOne(
        { _id: doc._id },
        {
          $set: {
            imageTempBase64: null,
            imageTempFilename: null,
            imageStatus: 'wiped',
          },
        }
      );
      wipedDbCount += 1;
    }
  }

  // Safety sweep for any orphan temp files older than 36 hours on disk
  if (fs.existsSync(TEMP_POSTERS_DIR)) {
    const cutoffMs = now.getTime() - 36 * 60 * 60 * 1000;
    for (const entry of fs.readdirSync(TEMP_POSTERS_DIR)) {
      if (!entry.endsWith('.png')) continue;
      const fullPath = path.join(TEMP_POSTERS_DIR, entry);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs < cutoffMs) {
        fs.unlinkSync(fullPath);
        wipedFileCount += 1;
      }
    }
  }

  if (wipedDbCount > 0 || wipedFileCount > 0) {
    console.log(
      `[PosterCleanup] Wrapped/wiped ${wipedDbCount} DB image(s) and ${wipedFileCount} temp file(s) after 24h TTL.`
    );
  }

  return { wipedDbCount, wipedFileCount };
}
