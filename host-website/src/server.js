import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';

import { connectDatabase, getDatabaseStatus } from './config/db.js';
import staffRoutes from './routes/staffRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import wishRoutes from './routes/wishRoutes.js';
import { restoreWhatsAppIfLinked, getWhatsAppStatus } from './services/whatsappService.js';
import {
  startSchedulerJobs,
  getSchedulerStatus,
  runSchedulerCatchupIfNeeded,
} from './services/schedulerService.js';
import { cleanupExpiredPosters } from './services/posterService.js';
import { getTodayIsoIST, getTomorrowIsoIST } from './utils/dateUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Allow separate deployment of wishes-website & host UI calls
app.use(
  cors({
    origin: true,
    credentials: false,
  })
);
app.use(express.json({ limit: '4mb' }));

// Serve Host Portal Vanilla HTML/CSS/JS static frontend
const PUBLIC_DIR = path.resolve(__dirname, '../public');
app.use(express.static(PUBLIC_DIR));

// API Routes
app.get('/api/health', (_req, res) => {
  runSchedulerCatchupIfNeeded().catch(() => {});
  res.json({
    ok: true,
    service: 'VEMU Wishes Host Portal',
    todayIST: getTodayIsoIST(),
    tomorrowIST: getTomorrowIsoIST(),
    database: getDatabaseStatus(),
    whatsapp: getWhatsAppStatus(),
    scheduler: getSchedulerStatus(),
  });
});

app.use('/api/staff', staffRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/wishes', wishRoutes);

// Fallback SPA-style route to Host index.html for non-API paths
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

async function bootstrap() {
  await connectDatabase();
  await cleanupExpiredPosters().catch(() => {});
  await startSchedulerJobs();
  restoreWhatsAppIfLinked().catch((err) => {
    console.warn('[WhatsApp] Auto-restore warning:', err.message);
  });
  setTimeout(() => {
    runSchedulerCatchupIfNeeded().catch(() => {});
  }, 26000);

  app.listen(PORT, () => {
    console.log(`\n✨ VEMU Wishes Host Portal running at http://localhost:${PORT}`);
    console.log(`📅 Today IST: ${getTodayIsoIST()} | Tomorrow IST: ${getTomorrowIsoIST()}\n`);
  });
}

bootstrap();
