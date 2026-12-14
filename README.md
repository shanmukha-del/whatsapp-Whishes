# VEMU Institute of Technology — Automated Staff Wishes System

Developed by **APEXCODE NETWORK SOLUTIONS TEAM**:
- **K. Shanmukhaswaroop** (`254M5A0509`) — *Team Leader*
- **G. Chiru prakash** (`254M5A0507`)
- **K. Krishna** (`254M5A0512`)

---

## Folder Structure (Two Independently Deployable Folders)

1. **`host-website/`** — Host Admin Portal (Vanilla HTML/CSS/JS) + Express Backend + MongoDB Atlas + Daily 8:30 PM IST Analysis & 12:00 AM Midnight Dispatch Scheduler + Template Poster Engine + Baileys WhatsApp Sender + Nodemailer Email Sender.
2. **`wishes-website/`** — Standalone 3D Golden Celebration Website (Vanilla HTML/CSS/JS + Three.js WebGL 3D Party Bombs & Confetti). Can be deployed separately to Vercel, Netlify, GitHub Pages, or any static host.

---

## Local Setup & Run

### 1. Configure `host-website/.env`
Copy `host-website/.env.example` to `host-website/.env` and set your MongoDB Atlas URI:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/vemu_wishes?retryWrites=true&w=majority
PORT=5000
HOST_BASE_URL=http://localhost:5000
WISHES_SITE_URL=http://localhost:5500
SETTINGS_SECRET=change-this-to-a-strong-random-secret
APP_TIMEZONE=Asia/Kolkata
```

### 2. Start `host-website/`
```bash
cd host-website
npm install
npm start
```
Open: `http://localhost:5000`

### 3. Start `wishes-website/` (in a second terminal)
```bash
cd wishes-website
npm start
```
Open: `http://localhost:5500`

---

## Separate Cloud Deployment

1. **Deploy `host-website/`** to Render / Railway / VPS (persistent disk or MongoDB Atlas keeps everything synced):
   - Set environment variables (`MONGODB_URI`, `SETTINGS_SECRET`, `WISHES_SITE_URL=https://your-wishes-domain.vercel.app`, `APP_TIMEZONE=Asia/Kolkata`).
2. **Deploy `wishes-website/`** to Vercel / Netlify / Cloudflare Pages:
   - Edit `wishes-website/js/config.js` so `HOST_API_URL` points to your deployed `host-website` URL (e.g., `https://vemu-host-portal.onrender.com`).
3. **Configure Host WhatsApp & Host Email in UI**:
   - Open the Host Portal &rarr; **Host WhatsApp & Mail Settings** tab.
   - Enter your Host WhatsApp Number and link via **QR Code** or **8-Digit Pairing Code**.
   - Enter your Host Email + SMTP App Password (e.g., Gmail App Password) and click **Verify SMTP Connection**.

---

## Daily Automation Lifecycle (IST)
- **08:30 PM IST**: Scans MongoDB Atlas for tomorrow's birthdays & wedding anniversaries, calculates exact age/seniority ("Pedharikam"), creates personalized messages & template-matched PNG posters.
- **12:00 AM IST**: Automatically dispatches the prepared poster + personalized wish + 3D Wishes Website link to each staff member's personal WhatsApp & Email.
- **+24 Hours Post-Send**: Automatically wraps/wipes temporary generated poster images from MongoDB Atlas and disk so only the two base templates (`bday_greetings.png` and `anni_poster.png`) stay permanently in storage.
