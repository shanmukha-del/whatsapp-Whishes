import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generatePersonalizedPoster } from '../services/posterService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../../temp_posters');

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const bday = await generatePersonalizedPoster({
    staffName: 'K. Shanmukhaswaroop',
    displayName: 'Mr. K. Shanmukhaswaroop',
    eventType: 'birthday',
    wishId: 'sample_birthday_poster',
    saveTempFile: true,
  });
  console.log('Generated Birthday Poster:', bday.filePath, `${bday.width}x${bday.height}`, `${bday.buffer.length} bytes`);

  const anni = await generatePersonalizedPoster({
    staffName: 'Dr. K. Shanmukhaswaroop & Family',
    displayName: 'Respected Dr. Venkata Subbaiah',
    eventType: 'anniversary',
    wishId: 'sample_anniversary_poster',
    saveTempFile: true,
  });
  console.log('Generated Anniversary Poster:', anni.filePath, `${anni.width}x${anni.height}`, `${anni.buffer.length} bytes`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
