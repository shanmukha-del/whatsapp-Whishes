/**
 * VEMU Host Portal Client Controller (Vanilla JS — No React)
 */

const HOST_API_BASE = (function () {
  const params = new URLSearchParams(window.location.search);
  const apiOverride = params.get('api');
  if (apiOverride) return apiOverride.replace(/\/+$/, '');
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.onrender.com')) {
    return '';
  }
  return 'https://vemu-host-portal.onrender.com';
})();

const SVG_ICONS = {
  phone: '<svg class="ui-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
  mail: '<svg class="ui-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  eye: '<svg class="ui-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  send: '<svg class="ui-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  edit: '<svg class="ui-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  trash: '<svg class="ui-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
};

const state = {
  staff: [],
  wishes: [],
  excelRows: [],
  excelFilename: '',
  settings: null,
  database: { connected: false },
  whatsapp: { status: 'disconnected' },
  wishesSiteUrl: 'http://localhost:5500',
  waPollTimer: null,
};

function showToast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = message;
  root.appendChild(div);
  setTimeout(() => div.remove(), 4500);
}

async function api(url, options = {}) {
  const targetUrl = url.startsWith('http') ? url : `${HOST_API_BASE}${url}`;
  const resp = await fetch(targetUrl, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ==================== TAB SWITCHING ==================== */
function initTabs() {
  const buttons = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-panel');

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      buttons.forEach((b) => b.classList.toggle('active', b === btn));
      panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));

      if (target === 'schedule') loadWishes();
      if (target === 'settings') refreshWhatsAppStatus();
    });
  });
}

/* ==================== HEADER & STATUS ==================== */
async function loadHealthAndSettings() {
  try {
    const data = await api('/api/settings');
    state.settings = data.settings;
    state.database = data.database;
    state.whatsapp = data.whatsapp;
    state.wishesSiteUrl = data.settings?.wishesSiteUrl || 'http://localhost:5500';

    const dbPill = document.getElementById('pill-db');
    const waPill = document.getElementById('pill-wa');
    const mailPill = document.getElementById('pill-mail');
    const istPill = document.getElementById('pill-ist');
    const dbBanner = document.getElementById('db-alert-banner');

    if (data.database?.connected) {
      dbPill.className = 'status-pill ok';
      dbPill.textContent = 'DB: Atlas Connected';
      dbBanner.classList.add('hidden');
    } else {
      dbPill.className = 'status-pill warn';
      dbPill.textContent = 'DB: Needs Atlas URI';
      dbBanner.classList.remove('hidden');
      if (data.database?.lastError) {
        document.getElementById('db-alert-text').textContent = data.database.lastError;
      }
    }

    renderWhatsAppPanel(data.whatsapp);
    if (data.whatsapp?.status === 'connected') {
      waPill.className = 'status-pill ok';
      waPill.textContent = `WhatsApp: +${data.whatsapp.connectedNumber}`;
    } else {
      waPill.className = 'status-pill warn';
      waPill.textContent = `WhatsApp: ${data.whatsapp?.status || 'Not Linked'}`;
    }

    const s = data.settings || {};
    const emailReady =
      (s.emailMode === 'apps_script' && Boolean(s.appsScriptUrl)) ||
      (s.emailMode === 'brevo' && Boolean(s.hasBrevoKey)) ||
      (s.emailMode === 'smtp' && Boolean(s.hostEmail && s.hasSmtpPass)) ||
      Boolean(s.appsScriptUrl);

    if (emailReady) {
      mailPill.className = 'status-pill ok';
      mailPill.textContent = `Mail: ${s.hostEmail || s.emailMode}`;
    } else {
      mailPill.className = 'status-pill warn';
      mailPill.textContent = 'Mail: Setup Relay/SMTP';
    }

    const health = await api('/api/health');
    istPill.textContent = `IST: ${health.todayIST}`;

    fillSettingsForm(data.settings);
    renderScheduleTimes(data.settings, data.scheduler);
  } catch (err) {
    showToast(`Failed loading status: ${err.message}`, 'err');
  }
}

/* ==================== STAFF CRUD ==================== */
async function loadStaff() {
  if (!state.database?.connected) {
    state.staff = [];
    renderStaffTable();
    return;
  }

  try {
    const q = document.getElementById('staff-search').value.trim();
    const url = q ? `/api/staff?q=${encodeURIComponent(q)}` : '/api/staff';
    const data = await api(url);
    state.staff = data.staff || [];
    renderStaffTable();
    populateStudioStaffDropdown();
  } catch (err) {
    showToast(err.message, 'err');
  }
}

function renderStaffTable() {
  const tbody = document.getElementById('staff-table-body');
  const filterMode = document.getElementById('staff-filter').value;

  const filtered = state.staff.filter((s) => {
    if (filterMode === 'upcoming7') {
      const b7 = s.daysUntilBirthday !== null && s.daysUntilBirthday <= 7;
      const a7 = s.daysUntilAnniversary !== null && s.daysUntilAnniversary <= 7;
      return b7 || a7;
    }
    if (filterMode === 'married') {
      return Boolean(s.anniversaryDate);
    }
    return true;
  });

  // Update KPIs
  document.getElementById('kpi-total-staff').textContent = state.staff.length;
  document.getElementById('kpi-upcoming-bday').textContent = state.staff.filter(
    (s) => s.daysUntilBirthday !== null && s.daysUntilBirthday <= 7
  ).length;
  document.getElementById('kpi-upcoming-anni').textContent = state.staff.filter(
    (s) => s.daysUntilAnniversary !== null && s.daysUntilAnniversary <= 7
  ).length;

  if (!state.database?.connected) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">Connect MongoDB Atlas in <code>host-website/.env</code> to store and manage staff records.</td></tr>`;
    return;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">No staff members found. Click <strong>Add New Staff</strong> or <strong>Import Excel</strong> to get started!</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((s) => {
      const roleInfo = [s.designation, s.department].filter(Boolean).join(' | ') || 'Staff Member';
      const nextBday =
        s.daysUntilBirthday === 0
          ? `<span class="badge-pill ruby">Birthday Today</span>`
          : s.daysUntilBirthday === 1
          ? `<span class="badge-pill gold">Birthday Tomorrow</span>`
          : `<span class="badge-pill muted">Birthday in ${s.daysUntilBirthday}d</span>`;

      const nextAnni = s.anniversaryDate
        ? s.daysUntilAnniversary === 0
          ? `<span class="badge-pill ruby">Anniversary Today</span>`
          : `<span class="badge-pill gold">Anniversary in ${s.daysUntilAnniversary}d</span>`
        : '';

      return `
        <tr>
          <td class="staff-name-cell">
            <strong>${escapeHtml(s.name)}</strong>
            <span class="staff-sub">${escapeHtml(roleInfo)}</span>
          </td>
          <td>
            <span class="badge-pill gold">${escapeHtml(s.gender)}</span>
            <div class="staff-sub mt-12">Age: ${s.currentAge ?? '--'} yrs</div>
          </td>
          <td>${escapeHtml(s.dob)}</td>
          <td>${s.anniversaryDate ? escapeHtml(s.anniversaryDate) : '<span class="staff-sub">Not Set</span>'}</td>
          <td>
            <div>${SVG_ICONS.phone} +${escapeHtml(s.whatsappNumber)}</div>
            <div class="staff-sub">${SVG_ICONS.mail} ${escapeHtml(s.email)}</div>
          </td>
          <td>
            <div>${nextBday}</div>
            <div class="mt-12">${nextAnni}</div>
          </td>
          <td class="text-right">
            <div class="row-actions">
              <button class="btn btn-sm btn-outline" onclick="previewStaff('${s._id}', 'birthday')">${SVG_ICONS.eye} Preview</button>
              <button class="btn btn-sm btn-gold" onclick="sendInstant('${s._id}', 'birthday')">${SVG_ICONS.send} Send Bday</button>
              ${
                s.anniversaryDate
                  ? `<button class="btn btn-sm btn-gold" onclick="sendInstant('${s._id}', 'anniversary')">${SVG_ICONS.send} Send Anni</button>`
                  : ''
              }
              <button class="btn btn-sm btn-outline" onclick="openEditStaff('${s._id}')">${SVG_ICONS.edit} Edit</button>
              <button class="btn btn-sm btn-danger-soft" onclick="deleteStaff('${s._id}', '${escapeHtml(s.name)}')" aria-label="Delete">${SVG_ICONS.trash}</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
}

function openAddModal() {
  document.getElementById('modal-title').textContent = 'Add New Staff Member';
  document.getElementById('staff-form').reset();
  document.getElementById('staff-id').value = '';
  document.getElementById('staff-modal').classList.remove('hidden');
}

window.openEditStaff = function (id) {
  const s = state.staff.find((item) => item._id === id);
  if (!s) return;
  document.getElementById('modal-title').textContent = `Edit Staff — ${s.name}`;
  document.getElementById('staff-id').value = s._id;
  document.getElementById('f-name').value = s.name || '';
  document.getElementById('f-gender').value = s.gender || 'Male';
  document.getElementById('f-dob').value = s.dob || '';
  document.getElementById('f-anni').value = s.anniversaryDate || '';
  document.getElementById('f-wa').value = s.whatsappNumber || '';
  document.getElementById('f-email').value = s.email || '';
  document.getElementById('f-desig').value = s.designation || '';
  document.getElementById('f-dept').value = s.department || '';
  document.getElementById('f-joined').value = s.joinedYear || '';
  document.getElementById('f-notes').value = s.notes || '';
  document.getElementById('staff-modal').classList.remove('hidden');
};

window.deleteStaff = async function (id, name) {
  if (!confirm(`Delete ${name} from VEMU staff records?`)) return;
  try {
    await api(`/api/staff/${id}`, { method: 'DELETE' });
    showToast(`Removed ${name}`, 'ok');
    await loadStaff();
  } catch (err) {
    showToast(err.message, 'err');
  }
};

window.sendInstant = async function (staffId, eventType) {
  const label = eventType === 'anniversary' ? 'Anniversary' : 'Birthday';
  if (!confirm(`Generate poster & send instant ${label} wish via WhatsApp and Email right now?`)) return;
  try {
    showToast(`Sending ${label} wish & generating poster...`, 'info');
    const res = await api('/api/wishes/send-instant', {
      method: 'POST',
      body: JSON.stringify({ staffId, eventType }),
    });
    const w = res.wish;
    showToast(
      `Done! WhatsApp: ${w.whatsappStatus}, Email: ${w.emailStatus}`,
      w.status === 'sent' ? 'ok' : 'info'
    );
    await loadWishes();
  } catch (err) {
    showToast(err.message, 'err');
  }
};

window.previewStaff = function (staffId, eventType = 'birthday') {
  const btnStudio = document.querySelector('.tab-btn[data-tab="studio"]');
  btnStudio.click();
  document.getElementById('studio-staff-select').value = staffId;
  document.getElementById('studio-event-type').value = eventType;
  syncStudioFromSelectedStaff();
  generateStudioPreview();
};

function initStaffModal() {
  const modal = document.getElementById('staff-modal');
  document.getElementById('btn-open-add-staff').addEventListener('click', openAddModal);
  document.getElementById('btn-close-modal').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('btn-cancel-modal').addEventListener('click', () => modal.classList.add('hidden'));

  document.getElementById('staff-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('staff-id').value.trim();
    const payload = {
      name: document.getElementById('f-name').value.trim(),
      gender: document.getElementById('f-gender').value,
      dob: document.getElementById('f-dob').value,
      anniversaryDate: document.getElementById('f-anni').value || '',
      whatsappNumber: document.getElementById('f-wa').value.trim(),
      email: document.getElementById('f-email').value.trim(),
      designation: document.getElementById('f-desig').value.trim(),
      department: document.getElementById('f-dept').value.trim(),
      joinedYear: document.getElementById('f-joined').value || null,
      notes: document.getElementById('f-notes').value.trim(),
    };

    try {
      if (id) {
        await api(`/api/staff/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Staff record updated!', 'ok');
      } else {
        await api('/api/staff', { method: 'POST', body: JSON.stringify(payload) });
        showToast('New staff member added!', 'ok');
      }
      modal.classList.add('hidden');
      await loadStaff();
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('staff-search').addEventListener('input', () => loadStaff());
  document.getElementById('staff-filter').addEventListener('change', renderStaffTable);
}

/* ==================== POSTER & MESSAGE STUDIO ==================== */
function formatTime12h(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '--';
  const [h, m] = hhmm.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hr12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm} IST`;
}

function renderScheduleTimes(settings, scheduler) {
  const analysisHHMM = settings?.analysisTime || scheduler?.analysisTime || '20:30';
  const dispatchHHMM = settings?.dispatchTime || scheduler?.dispatchTime || '00:00';
  const aInput = document.getElementById('set-analysis-time');
  const dInput = document.getElementById('set-dispatch-time');
  if (aInput) aInput.value = analysisHHMM;
  if (dInput) dInput.value = dispatchHHMM;

  const badgeA = document.getElementById('badge-analysis-time');
  const badgeD = document.getElementById('badge-dispatch-time');
  const livePill = document.getElementById('schedule-live-cron-pill');
  if (badgeA) badgeA.textContent = formatTime12h(analysisHHMM);
  if (badgeD) badgeD.textContent = formatTime12h(dispatchHHMM);
  if (livePill) livePill.textContent = `Active: ${analysisHHMM} & ${dispatchHHMM} IST`;
}

function populateStudioStaffDropdown() {
  const sel = document.getElementById('studio-staff-select');
  const currentVal = sel.value;
  sel.innerHTML = `<option value="">-- Custom Test Entry Below --</option>`;
  for (const s of state.staff) {
    const opt = document.createElement('option');
    opt.value = s._id;
    opt.textContent = `${s.name} (${s.department || s.gender})`;
    sel.appendChild(opt);
  }
  sel.value = currentVal;

  const qsSel = document.getElementById('qs-staff-select');
  if (qsSel) {
    const prevQs = qsSel.value;
    qsSel.innerHTML =
      state.staff.length === 0
        ? `<option value="">No staff found — add a staff member first</option>`
        : state.staff
            .map((s) => `<option value="${s._id}">${escapeHtml(s.name)} (${escapeHtml(s.department || s.gender)})</option>`)
            .join('');
    if (prevQs && state.staff.some((x) => x._id === prevQs)) {
      qsSel.value = prevQs;
    }
  }
}

function syncStudioFromSelectedStaff() {
  const id = document.getElementById('studio-staff-select').value;
  const sendBtn = document.getElementById('btn-send-instant-from-studio');
  if (!id) {
    sendBtn.classList.add('hidden');
    return;
  }
  const s = state.staff.find((x) => x._id === id);
  if (!s) return;
  document.getElementById('studio-custom-name').value = s.name || '';
  document.getElementById('studio-custom-gender').value = s.gender || 'Male';
  document.getElementById('studio-custom-dob').value = s.dob || '';
  document.getElementById('studio-custom-anni').value = s.anniversaryDate || '';
  document.getElementById('studio-custom-desig').value = s.designation || '';
  document.getElementById('studio-custom-dept').value = s.department || '';
  sendBtn.classList.remove('hidden');
}

async function generateStudioPreview() {
  const staffId = document.getElementById('studio-staff-select').value;
  const eventType = document.getElementById('studio-event-type').value;
  const customStaff = {
    name: document.getElementById('studio-custom-name').value.trim(),
    gender: document.getElementById('studio-custom-gender').value,
    dob: document.getElementById('studio-custom-dob').value,
    anniversaryDate: document.getElementById('studio-custom-anni').value,
    designation: document.getElementById('studio-custom-desig').value.trim(),
    department: document.getElementById('studio-custom-dept').value.trim(),
  };

  try {
    const data = await api('/api/wishes/preview-poster', {
      method: 'POST',
      body: JSON.stringify({
        staffId: staffId || undefined,
        customStaff,
        eventType,
      }),
    });

    const p = data.preview;
    const img = document.getElementById('studio-poster-img');
    img.src = p.posterDataUrl;
    img.classList.remove('hidden');
    document.querySelector('#studio-poster-stage .poster-placeholder')?.classList.add('hidden');

    document.getElementById('studio-age-badge').textContent =
      p.age !== null ? `Predicted Age: ${p.age} yrs` : 'Age: --';
    document.getElementById('studio-tier-badge').textContent = p.profile?.tierLabel || '';
    document.getElementById('studio-whatsapp-text').textContent = p.whatsappText;

    const demoUrl = `${state.wishesSiteUrl.replace(/\/+$/, '')}/?name=${encodeURIComponent(
      customStaff.name
    )}&type=${encodeURIComponent(eventType)}&age=${encodeURIComponent(p.age ?? 25)}`;
    document.getElementById('studio-3d-demo-link').href = demoUrl;

    document.getElementById('studio-message-box').classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'err');
  }
}

function initStudio() {
  document.getElementById('studio-staff-select').addEventListener('change', syncStudioFromSelectedStaff);
  document.getElementById('studio-form').addEventListener('submit', (e) => {
    e.preventDefault();
    generateStudioPreview();
  });
  document.getElementById('btn-send-instant-from-studio').addEventListener('click', () => {
    const id = document.getElementById('studio-staff-select').value;
    const type = document.getElementById('studio-event-type').value;
    if (id) window.sendInstant(id, type);
  });
}

/* ==================== SCHEDULE & DELIVERY LOGS ==================== */
async function loadWishes() {
  try {
    const data = await api('/api/wishes');
    state.wishes = data.wishes || [];
    document.getElementById('kpi-wishes-count').textContent = state.wishes.length;

    const analyzeInput = document.getElementById('manual-analyze-date');
    const dispatchInput = document.getElementById('manual-dispatch-date');
    if (analyzeInput && !analyzeInput.value && data.tomorrowIso) analyzeInput.value = data.tomorrowIso;
    if (dispatchInput && !dispatchInput.value && data.todayIso) dispatchInput.value = data.todayIso;

    const tbody = document.getElementById('wishes-table-body');
    if (state.wishes.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">No scheduled or sent wishes logged yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.wishes
      .map((w) => {
        const waCls = w.whatsappStatus === 'sent' ? 'mint' : w.whatsappStatus === 'failed' ? 'ruby' : 'gold';
        const mailCls = w.emailStatus === 'sent' ? 'mint' : w.emailStatus === 'failed' ? 'ruby' : 'gold';
        const imgCls = w.imageStatus === 'ready' ? 'mint' : w.imageStatus === 'wiped' ? 'muted' : 'gold';
        const imgLabel =
          w.imageStatus === 'ready'
            ? 'Temp Image Active (24h TTL)'
            : w.imageStatus === 'wiped'
            ? 'Wrapped / Wiped (24h Elapsed)'
            : 'Pending';

        return `
          <tr>
            <td><strong>${escapeHtml(w.eventDate)}</strong></td>
            <td>
              <strong>${escapeHtml(w.staffName)}</strong>
              <div class="staff-sub">${w.eventType === 'anniversary' ? 'Anniversary' : 'Birthday'}</div>
            </td>
            <td>${w.age !== null ? `${w.age} yrs` : '--'}</td>
            <td>
              <span class="badge-pill ${waCls}">${escapeHtml(w.whatsappStatus)}</span>
              ${w.whatsappError ? `<div class="staff-sub">${escapeHtml(w.whatsappError)}</div>` : ''}
            </td>
            <td>
              <span class="badge-pill ${mailCls}">${escapeHtml(w.emailStatus)}</span>
              ${w.emailError ? `<div class="staff-sub">${escapeHtml(w.emailError)}</div>` : ''}
            </td>
            <td><span class="badge-pill ${imgCls}">${imgLabel}</span></td>
            <td class="text-right">
              <a class="btn btn-sm btn-outline" href="${escapeHtml(w.wishLink)}" target="_blank" rel="noopener">
                Open 3D Wish
              </a>
            </td>
          </tr>`;
      })
      .join('');
  } catch (err) {
    showToast(err.message, 'err');
  }
}

function initSchedulerControls() {
  document.getElementById('btn-refresh-wishes').addEventListener('click', loadWishes);

  document.getElementById('schedule-time-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const analysisTime = document.getElementById('set-analysis-time').value;
      const dispatchTime = document.getElementById('set-dispatch-time').value;
      const res = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ analysisTime, dispatchTime }),
      });
      renderScheduleTimes(res.settings, res.scheduler);
      showToast(
        `Schedule verified & armed! Analysis: ${formatTime12h(analysisTime)}, Dispatch: ${formatTime12h(dispatchTime)}`,
        'ok'
      );
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-run-analyze').addEventListener('click', async () => {
    const targetDate = document.getElementById('manual-analyze-date').value;
    try {
      const res = await api('/api/wishes/analyze', {
        method: 'POST',
        body: JSON.stringify({ targetDate }),
      });
      showToast(
        `Analysis complete for ${res.summary.targetDate}: ${res.summary.preparedCount} new wish(es) prepared.`,
        'ok'
      );
      await loadWishes();
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-run-dispatch').addEventListener('click', async () => {
    const targetDate = document.getElementById('manual-dispatch-date').value;
    try {
      const res = await api('/api/wishes/dispatch', {
        method: 'POST',
        body: JSON.stringify({ targetDate }),
      });
      showToast(
        `Dispatch processed ${res.summary.dispatchedCount} wish(es) for ${res.summary.targetDate}.`,
        'ok'
      );
      await loadWishes();
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-run-cleanup').addEventListener('click', async () => {
    try {
      const res = await api('/api/wishes/cleanup', { method: 'POST' });
      showToast(
        `Storage cleanup complete: wrapped ${res.result.wipedDbCount} DB image(s), ${res.result.wipedFileCount} temp file(s).`,
        'ok'
      );
      await loadWishes();
    } catch (err) {
      showToast(err.message, 'err');
    }
  });
}

const GMAIL_RELAY_SCRIPT = `function authorizeGmail() {
  var aliases = GmailApp.getAliases();
  var quota = MailApp.getRemainingDailyQuota();
  Logger.log('Gmail authorized! Quota left today: ' + quota + ', aliases: ' + aliases.length);
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.action === 'verify') {
      var quota = MailApp.getRemainingDailyQuota();
      GmailApp.getAliases();
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, fromEmail: Session.getEffectiveUser().getEmail() || 'gmail-relay', quota: quota })
      ).setMimeType(ContentService.MimeType.JSON);
    }
    var inlineImages = {};
    var attachments = [];
    if (data.logoBase64) {
      inlineImages['vemu-college-logo'] = Utilities.newBlob(
        Utilities.base64Decode(data.logoBase64), 'image/jpeg', 'vemu-logo.jpg'
      );
    }
    if (data.posterBase64) {
      var posterBlob = Utilities.newBlob(
        Utilities.base64Decode(data.posterBase64), 'image/png', data.posterFilename || 'VEMU_Poster.png'
      );
      inlineImages['vemu-wish-poster'] = posterBlob;
      attachments.push(posterBlob);
    }
    GmailApp.sendEmail(data.to, data.subject, data.text, {
      name: data.senderName || 'Vemu Institute of Technology Wishes',
      htmlBody: data.html,
      inlineImages: inlineImages,
      attachments: attachments
    });
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, fromEmail: Session.getEffectiveUser().getEmail() || 'gmail-relay' })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}`;

function toggleEmailModeBoxes(mode) {
  document.getElementById('email-mode-apps-script').classList.toggle('hidden', mode !== 'apps_script');
  document.getElementById('email-mode-brevo').classList.toggle('hidden', mode !== 'brevo');
  document.getElementById('email-mode-smtp').classList.toggle('hidden', mode !== 'smtp');
}

/* ==================== HOST WHATSAPP & EMAIL SETTINGS ==================== */
function fillSettingsForm(s) {
  if (!s) return;
  document.getElementById('set-host-wa').value = s.hostWhatsappNumber || '';
  document.getElementById('set-host-email').value = s.hostEmail || '';
  document.getElementById('set-sender-name').value = s.hostSenderName || '';
  const mode = s.emailMode || (s.appsScriptUrl ? 'apps_script' : 'apps_script');
  document.getElementById('set-email-mode').value = mode;
  toggleEmailModeBoxes(mode);
  document.getElementById('set-apps-script-url').value = s.appsScriptUrl || '';
  document.getElementById('brevo-saved-hint').textContent = s.hasBrevoKey ? '(Saved securely)' : '';
  document.getElementById('set-smtp-host').value = s.smtpHost || 'smtp.gmail.com';
  document.getElementById('set-smtp-port').value = s.smtpPort || 465;
  document.getElementById('set-smtp-user').value = s.smtpUser || '';
  document.getElementById('set-smtp-secure').checked = s.smtpSecure !== false;
  document.getElementById('set-wishes-url').value = s.wishesSiteUrl || 'http://localhost:5500';
  document.getElementById('pass-saved-hint').textContent = s.hasSmtpPass ? '(Saved securely)' : '';
}

function renderWhatsAppPanel(wa) {
  if (!wa) return;
  const stateEl = document.getElementById('wa-state-text');
  const infoEl = document.getElementById('wa-connected-info');
  const errEl = document.getElementById('wa-error-info');
  const qrWrap = document.getElementById('wa-qr-wrap');
  const qrImg = document.getElementById('wa-qr-img');
  const pairWrap = document.getElementById('wa-pair-wrap');
  const pairCode = document.getElementById('wa-pair-code');

  stateEl.textContent = (wa.status || 'disconnected').toUpperCase();
  infoEl.textContent =
    wa.status === 'connected'
      ? `Active Linked WhatsApp: +${wa.connectedNumber} (${wa.connectedName || 'Host'})`
      : 'Not linked yet. Save your Host WhatsApp number above and link via QR or Pairing Code.';

  if (wa.lastError) {
    errEl.textContent = wa.lastError;
    errEl.classList.remove('hidden');
  } else {
    errEl.classList.add('hidden');
  }

  if (wa.status === 'qr' && wa.qrDataUrl) {
    qrImg.src = wa.qrDataUrl;
    qrWrap.classList.remove('hidden');
  } else {
    qrWrap.classList.add('hidden');
  }

  if (wa.status === 'pairing' && wa.pairingCode) {
    pairCode.textContent = wa.pairingCode;
    pairWrap.classList.remove('hidden');
  } else {
    pairWrap.classList.add('hidden');
  }
}

async function refreshWhatsAppStatus() {
  try {
    const data = await api('/api/settings/whatsapp/status');
    renderWhatsAppPanel(data.whatsapp);
    const waPill = document.getElementById('pill-wa');
    if (data.whatsapp?.status === 'connected') {
      waPill.className = 'status-pill ok';
      waPill.textContent = `WhatsApp: +${data.whatsapp.connectedNumber}`;
      clearInterval(state.waPollTimer);
      state.waPollTimer = null;
    }
  } catch {
    // ignore transient poll error
  }
}

function startWaPolling() {
  clearInterval(state.waPollTimer);
  state.waPollTimer = setInterval(refreshWhatsAppStatus, 2500);
}

function initSettingsForms() {
  document.getElementById('whatsapp-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const hostWhatsappNumber = document.getElementById('set-host-wa').value.trim();
      await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ hostWhatsappNumber }),
      });
      showToast('Host WhatsApp number saved!', 'ok');
      await loadHealthAndSettings();
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-wa-connect-qr').addEventListener('click', async () => {
    try {
      const phone = document.getElementById('set-host-wa').value.trim();
      if (phone) {
        await api('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({ hostWhatsappNumber: phone }),
        });
      }
      await api('/api/settings/whatsapp/connect', {
        method: 'POST',
        body: JSON.stringify({ mode: 'qr' }),
      });
      showToast('Generating WhatsApp QR Code...', 'info');
      startWaPolling();
      setTimeout(refreshWhatsAppStatus, 1000);
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-wa-connect-pair').addEventListener('click', async () => {
    try {
      const phone = document.getElementById('set-host-wa').value.trim();
      await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ hostWhatsappNumber: phone }),
      });
      await api('/api/settings/whatsapp/connect', {
        method: 'POST',
        body: JSON.stringify({ mode: 'pairing', phoneNumber: phone }),
      });
      showToast('Requesting 8-digit WhatsApp pairing code...', 'info');
      startWaPolling();
      setTimeout(refreshWhatsAppStatus, 2400);
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-wa-reset').addEventListener('click', async () => {
    if (!confirm('Disconnect existing WhatsApp session and generate a fresh QR to link your new number?')) {
      return;
    }
    try {
      const phone = document.getElementById('set-host-wa').value.trim();
      await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ hostWhatsappNumber: phone }),
      });
      await api('/api/settings/whatsapp/reset', {
        method: 'POST',
        body: JSON.stringify({ mode: 'qr', phoneNumber: phone }),
      });
      showToast('Session cleared. Scan new QR with your new Host WhatsApp number!', 'info');
      startWaPolling();
      setTimeout(refreshWhatsAppStatus, 1200);
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('set-email-mode').addEventListener('change', (e) => {
    toggleEmailModeBoxes(e.target.value);
  });

  document.getElementById('btn-copy-gas').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(GMAIL_RELAY_SCRIPT);
      showToast('Gmail Relay Script copied! Paste at script.google.com and deploy as Web App.', 'ok');
    } catch {
      prompt('Copy this Google Apps Script code:', GMAIL_RELAY_SCRIPT);
    }
  });

  document.getElementById('email-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        hostEmail: document.getElementById('set-host-email').value.trim(),
        hostSenderName: document.getElementById('set-sender-name').value.trim(),
        emailMode: document.getElementById('set-email-mode').value,
        appsScriptUrl: document.getElementById('set-apps-script-url').value.trim(),
        smtpHost: document.getElementById('set-smtp-host').value.trim(),
        smtpPort: Number(document.getElementById('set-smtp-port').value) || 465,
        smtpUser: document.getElementById('set-smtp-user').value.trim(),
        smtpSecure: document.getElementById('set-smtp-secure').checked,
        wishesSiteUrl: document.getElementById('set-wishes-url').value.trim(),
      };
      const pass = document.getElementById('set-smtp-pass').value;
      if (pass.trim() !== '') payload.smtpPass = pass.trim();
      const brevoKey = document.getElementById('set-brevo-key').value;
      if (brevoKey.trim() !== '') payload.brevoApiKey = brevoKey.trim();

      await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
      document.getElementById('set-smtp-pass').value = '';
      document.getElementById('set-brevo-key').value = '';
      showToast('Host Email & Wishes Site URL saved!', 'ok');
      await loadHealthAndSettings();
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  document.getElementById('btn-test-smtp').addEventListener('click', async () => {
    try {
      showToast('Verifying Email connection...', 'info');
      const res = await api('/api/settings/test-email', { method: 'POST' });
      showToast(res.message, 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  });
}

function initQuickSendModal() {
  const modal = document.getElementById('quick-send-modal');
  const openModal = () => {
    populateStudioStaffDropdown();
    document.getElementById('qs-result-box').classList.add('hidden');
    modal.classList.remove('hidden');
  };

  document.getElementById('btn-open-quick-send')?.addEventListener('click', openModal);
  document.getElementById('btn-open-quick-send-2')?.addEventListener('click', openModal);
  document.getElementById('btn-close-qs-modal')?.addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('btn-cancel-qs-modal')?.addEventListener('click', () => modal.classList.add('hidden'));

  document.getElementById('quick-send-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const staffId = document.getElementById('qs-staff-select').value;
    const eventType = document.getElementById('qs-event-type').value;
    if (!staffId) {
      showToast('Please add/select a staff member first.', 'err');
      return;
    }

    const btn = document.getElementById('btn-submit-quick-send');
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending...';

    try {
      const res = await api('/api/wishes/send-instant', {
        method: 'POST',
        body: JSON.stringify({ staffId, eventType }),
      });
      const w = res.wish;
      document.getElementById('qs-wa-status').textContent =
        w.whatsappStatus === 'sent' ? 'Sent via WhatsApp' : `Failed: ${w.whatsappStatus}`;
      document.getElementById('qs-wa-detail').textContent =
        w.whatsappStatus === 'sent'
          ? `From +${w.senderWhatsappUsed} to +${w.whatsappNumber}`
          : w.whatsappError || '';

      document.getElementById('qs-mail-status').textContent =
        w.emailStatus === 'sent' ? 'Sent via Email' : `Failed: ${w.emailStatus}`;
      document.getElementById('qs-mail-detail').textContent =
        w.emailStatus === 'sent'
          ? `From ${w.senderEmailUsed} to ${w.email}`
          : w.emailError || '';

      const linkEl = document.getElementById('qs-wish-link');
      linkEl.href = w.wishLink;
      document.getElementById('qs-result-box').classList.remove('hidden');

      showToast(
        `Quick Send done! WhatsApp: ${w.whatsappStatus}, Email: ${w.emailStatus}`,
        w.status === 'sent' ? 'ok' : 'info'
      );
      await loadWishes();
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  });
}

/* ==================== EXCEL / CSV BULK IMPORT WITH INLINE PREVIEW ==================== */
const EXCEL_COL_ALIASES = {
  fullname: 'name',
  staffname: 'name',
  name: 'name',
  employeename: 'name',
  gender: 'gender',
  sex: 'gender',
  dateofbirth: 'dob',
  dob: 'dob',
  birthdate: 'dob',
  birthday: 'dob',
  anniversarydate: 'anniversaryDate',
  anniversary: 'anniversaryDate',
  marriageanniversary: 'anniversaryDate',
  weddingdate: 'anniversaryDate',
  anni: 'anniversaryDate',
  whatsappnumber: 'whatsappNumber',
  whatsapp: 'whatsappNumber',
  phone: 'whatsappNumber',
  phonenumber: 'whatsappNumber',
  mobile: 'whatsappNumber',
  mobilenumber: 'whatsappNumber',
  contact: 'whatsappNumber',
  email: 'email',
  emailid: 'email',
  emailaddress: 'email',
  mail: 'email',
  personalemail: 'email',
  designation: 'designation',
  role: 'designation',
  position: 'designation',
  department: 'department',
  dept: 'department',
  branch: 'department',
  joinedyear: 'joinedYear',
  yearjoined: 'joinedYear',
  joiningyear: 'joinedYear',
  joined: 'joinedYear',
  notes: 'notes',
  note: 'notes',
  achievement: 'notes',
  remarks: 'notes',
  specialnote: 'notes',
};

function normalizeExcelPhone(raw) {
  if (raw === undefined || raw === null) return '';
  let str = String(raw).trim();
  if (/^\d+(\.\d+)?e\+\d+$/i.test(str)) {
    const num = Number(str);
    if (!Number.isNaN(num)) str = String(Math.round(num));
  }
  let digits = str.replace(/[^\d]/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return digits;
}

function normalizeExcelGender(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'male' || s === 'm') return 'Male';
  if (s === 'female' || s === 'f') return 'Female';
  if (s === 'other' || s === 'o') return 'Other';
  return String(raw || '').trim();
}

function parseSpreadsheetDate(val) {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'number' && window.XLSX?.SSF?.parse_date_code) {
    const d = window.XLSX.SSF.parse_date_code(val);
    if (d && d.y >= 1900 && d.m >= 1 && d.d >= 1) {
      return `${String(d.y).padStart(4, '0')}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
    }
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
  }
  const s = String(val).trim();
  if (!s) return '';

  let y;
  let m;
  let d;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]);
    d = Number(iso[3]);
  } else if (dmy) {
    d = Number(dmy[1]);
    m = Number(dmy[2]);
    y = Number(dmy[3]);
  } else {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    }
    return s;
  }

  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return s;
  }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseCsvFallback(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return [];
  const splitCsvLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = vals[i] ?? '';
    });
    return obj;
  });
}

function mapRawRowToStaff(raw, idx) {
  const mapped = {
    uid: `row-${Date.now()}-${idx}`,
    rowNumber: idx + 1,
    name: '',
    gender: 'Male',
    dob: '',
    anniversaryDate: '',
    whatsappNumber: '',
    email: '',
    designation: '',
    department: '',
    joinedYear: '',
    notes: '',
    errors: [],
    fieldErrors: {},
    isExistingMatch: false,
    isSheetDuplicate: false,
  };

  for (const [rawKey, rawVal] of Object.entries(raw || {})) {
    const cleanKey = String(rawKey || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const targetField = EXCEL_COL_ALIASES[cleanKey];
    if (!targetField) continue;

    if (targetField === 'dob' || targetField === 'anniversaryDate') {
      mapped[targetField] = parseSpreadsheetDate(rawVal);
    } else if (targetField === 'whatsappNumber') {
      mapped[targetField] = normalizeExcelPhone(rawVal);
    } else if (targetField === 'gender') {
      mapped[targetField] = normalizeExcelGender(rawVal) || '';
    } else if (targetField === 'email') {
      mapped[targetField] = String(rawVal ?? '').trim().toLowerCase();
    } else {
      mapped[targetField] = String(rawVal ?? '').trim();
    }
  }
  return mapped;
}

function revalidateExcelDataset() {
  const existingEmails = new Set(state.staff.map((s) => String(s.email || '').toLowerCase()).filter(Boolean));
  const existingPhones = new Set(state.staff.map((s) => normalizeExcelPhone(s.whatsappNumber)).filter(Boolean));

  const seenEmailCounts = new Map();
  const seenPhoneCounts = new Map();
  for (const row of state.excelRows) {
    const em = String(row.email || '').trim().toLowerCase();
    const ph = normalizeExcelPhone(row.whatsappNumber);
    if (em) seenEmailCounts.set(em, (seenEmailCounts.get(em) || 0) + 1);
    if (ph) seenPhoneCounts.set(ph, (seenPhoneCounts.get(ph) || 0) + 1);
  }

  for (const row of state.excelRows) {
    const errs = [];
    const fe = {};

    const name = String(row.name || '').trim();
    if (!name) {
      errs.push('Name required');
      fe.name = true;
    }

    if (!['Male', 'Female', 'Other'].includes(row.gender)) {
      errs.push('Gender must be Male/Female/Other');
      fe.gender = true;
    }

    const cleanDob = parseSpreadsheetDate(row.dob);
    if (!cleanDob || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) {
      errs.push('Valid DOB required (YYYY-MM-DD)');
      fe.dob = true;
    } else {
      row.dob = cleanDob;
    }

    const anniRaw = String(row.anniversaryDate || '').trim();
    if (anniRaw) {
      const cleanAnni = parseSpreadsheetDate(anniRaw);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanAnni)) {
        errs.push('Invalid Anniversary date (YYYY-MM-DD)');
        fe.anniversaryDate = true;
      } else {
        row.anniversaryDate = cleanAnni;
      }
    }

    const phone = normalizeExcelPhone(row.whatsappNumber);
    if (!phone || phone.length < 10) {
      errs.push('WhatsApp needs 10+ digits');
      fe.whatsappNumber = true;
    }

    const email = String(row.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.push('Valid Email required');
      fe.email = true;
    }

    const joined = String(row.joinedYear || '').trim();
    if (joined && (!/^\d{4}$/.test(joined) || Number(joined) < 1950 || Number(joined) > 2050)) {
      errs.push('Joined Year must be 4 digits (1950-2050)');
      fe.joinedYear = true;
    }

    const dupEmailInSheet = email && (seenEmailCounts.get(email) || 0) > 1;
    const dupPhoneInSheet = phone && (seenPhoneCounts.get(phone) || 0) > 1;
    row.isSheetDuplicate = Boolean(dupEmailInSheet || dupPhoneInSheet);
    if (dupEmailInSheet) {
      errs.push('Duplicate Email in sheet');
      fe.email = true;
    }
    if (dupPhoneInSheet) {
      errs.push('Duplicate WhatsApp in sheet');
      fe.whatsappNumber = true;
    }

    row.isExistingMatch = Boolean((email && existingEmails.has(email)) || (phone && existingPhones.has(phone)));
    row.errors = errs;
    row.fieldErrors = fe;
  }
}

function updateExcelSummaryUI() {
  const total = state.excelRows.length;
  const errCount = state.excelRows.filter((r) => r.errors.length > 0).length;
  const validCount = total - errCount;
  const dupCount = state.excelRows.filter((r) => r.isExistingMatch).length;
  const dupMode = document.getElementById('xl-dup-mode')?.value || 'skip';
  const importableCount = state.excelRows.filter(
    (r) => r.errors.length === 0 && (dupMode === 'update' || !r.isExistingMatch)
  ).length;

  document.getElementById('xl-stat-file').textContent = `File: ${state.excelFilename || '--'}`;
  document.getElementById('xl-stat-total').textContent = `Total Rows: ${total}`;
  document.getElementById('xl-stat-valid').textContent = `Ready to Import: ${validCount}`;
  document.getElementById('xl-stat-errors').textContent = `Mistakes Found: ${errCount}`;
  document.getElementById('xl-stat-dups').textContent = `Existing Matches: ${dupCount}`;

  const btn = document.getElementById('btn-confirm-excel-import');
  if (btn) {
    btn.disabled = importableCount === 0;
    btn.textContent =
      errCount > 0 && importableCount > 0
        ? `Continue & Import ${importableCount} Valid Row(s) (Skip ${errCount} Error Row)`
        : `Continue & Import Valid Staff (${importableCount})`;
  }
}

function renderExcelRowStatusCell(tr, row) {
  const statusTd = tr.querySelector('[data-col="status"]');
  if (!statusTd) return;
  tr.classList.toggle('excel-row-err', row.errors.length > 0);
  if (row.errors.length > 0) {
    statusTd.innerHTML = `<span class="badge-pill ruby">Mistake</span><div class="xl-err-msg">${escapeHtml(row.errors.join('; '))}</div>`;
  } else if (row.isExistingMatch) {
    const dupMode = document.getElementById('xl-dup-mode')?.value || 'skip';
    statusTd.innerHTML =
      dupMode === 'update'
        ? `<span class="badge-pill gold">Will Update</span>`
        : `<span class="badge-pill muted">Existing (Skip)</span>`;
  } else {
    statusTd.innerHTML = `<span class="badge-pill mint">Ready</span>`;
  }

  tr.querySelectorAll('[data-field]').forEach((el) => {
    const f = el.dataset.field;
    el.classList.toggle('cell-invalid', Boolean(row.fieldErrors[f]));
  });
}

function renderExcelPreviewTable() {
  revalidateExcelDataset();
  updateExcelSummaryUI();

  const filterVal = document.getElementById('xl-view-filter')?.value || 'all';
  const tbody = document.getElementById('excel-preview-tbody');
  const rowsToShow = state.excelRows.filter((r) => {
    if (filterVal === 'errors') return r.errors.length > 0;
    if (filterVal === 'valid') return r.errors.length === 0;
    return true;
  });

  if (rowsToShow.length === 0) {
    tbody.innerHTML = `<tr><td colspan="13" class="empty-cell">No rows match this filter view.</td></tr>`;
    return;
  }

  tbody.innerHTML = rowsToShow
    .map((r) => {
      const genderOpts = ['Male', 'Female', 'Other']
        .map((g) => `<option value="${g}" ${r.gender === g ? 'selected' : ''}>${g}</option>`)
        .join('');
      const badGenderOpt =
        !['Male', 'Female', 'Other'].includes(r.gender)
          ? `<option value="${escapeHtml(r.gender)}" selected>${escapeHtml(r.gender || '(Invalid)')}</option>`
          : '';

      return `
        <tr data-uid="${escapeHtml(r.uid)}" class="${r.errors.length > 0 ? 'excel-row-err' : ''}">
          <td><strong>${r.rowNumber}</strong></td>
          <td data-col="status"></td>
          <td><input class="xl-input" data-field="name" value="${escapeHtml(r.name)}" placeholder="Full Name" /></td>
          <td>
            <select class="xl-input xl-xs" data-field="gender">
              ${badGenderOpt}${genderOpts}
            </select>
          </td>
          <td><input class="xl-input" data-field="dob" value="${escapeHtml(r.dob)}" placeholder="YYYY-MM-DD" /></td>
          <td><input class="xl-input" data-field="anniversaryDate" value="${escapeHtml(r.anniversaryDate)}" placeholder="Optional" /></td>
          <td><input class="xl-input" data-field="whatsappNumber" value="${escapeHtml(r.whatsappNumber)}" placeholder="9198..." /></td>
          <td><input class="xl-input" data-field="email" value="${escapeHtml(r.email)}" placeholder="staff@vemu.org" /></td>
          <td><input class="xl-input" data-field="designation" value="${escapeHtml(r.designation)}" placeholder="Designation" /></td>
          <td><input class="xl-input xl-xs" data-field="department" value="${escapeHtml(r.department)}" placeholder="Dept" /></td>
          <td><input class="xl-input xl-xs" data-field="joinedYear" value="${escapeHtml(r.joinedYear)}" placeholder="2020" /></td>
          <td><input class="xl-input" data-field="notes" value="${escapeHtml(r.notes)}" placeholder="Optional notes" /></td>
          <td>
            <button class="btn btn-sm btn-danger-soft" type="button" data-action="remove-xl-row" title="Remove row">${SVG_ICONS.trash}</button>
          </td>
        </tr>`;
    })
    .join('');

  tbody.querySelectorAll('tr[data-uid]').forEach((tr) => {
    const row = state.excelRows.find((x) => x.uid === tr.dataset.uid);
    if (row) renderExcelRowStatusCell(tr, row);
  });
}

function downloadSampleExcelTemplate() {
  const sampleRows = [
    {
      'Full Name': 'Dr. S. Venkata Rao',
      Gender: 'Male',
      'Date of Birth': '1979-08-15',
      'Anniversary Date': '2008-05-12',
      'WhatsApp Number': '919876543210',
      Email: 'venkatarao.cse@vemu.org',
      Designation: 'Professor',
      Department: 'CSE',
      'Joined Year': 2012,
      Notes: 'Research and NAAC mentor',
    },
    {
      'Full Name': 'P. Ananya',
      Gender: 'Female',
      'Date of Birth': '1999-03-22',
      'Anniversary Date': '',
      'WhatsApp Number': '9876501234',
      Email: 'ananya.ece@vemu.org',
      Designation: 'Assistant Professor',
      Department: 'ECE',
      'Joined Year': 2023,
      Notes: '',
    },
  ];

  if (window.XLSX) {
    const ws = window.XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 24 }, { wch: 10 }, { wch: 14 }, { wch: 16 }, { wch: 18 },
      { wch: 26 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 28 },
    ];
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'VEMU_Staff');
    window.XLSX.writeFile(wb, 'VEMU_Staff_Upload_Template.xlsx');
    showToast('Downloaded VEMU_Staff_Upload_Template.xlsx', 'ok');
  } else {
    const cols = Object.keys(sampleRows[0]);
    const csv = [cols.join(','), ...sampleRows.map((r) => cols.map((c) => `"${r[c]}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'VEMU_Staff_Upload_Template.csv';
    a.click();
    showToast('Downloaded VEMU_Staff_Upload_Template.csv', 'ok');
  }
}

async function handleExcelFileSelected(file) {
  if (!file) return;
  try {
    let rawObjects = [];
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'csv' && !window.XLSX) {
      const txt = await file.text();
      rawObjects = parseCsvFallback(txt);
    } else if (window.XLSX) {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('The uploaded workbook has no sheets.');
      rawObjects = window.XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '', raw: true });
    } else {
      throw new Error('Excel parser library is loading. For offline use, upload a .csv file.');
    }

    const nonEmpty = rawObjects.filter((obj) =>
      Object.values(obj).some((v) => String(v ?? '').trim() !== '')
    );

    if (nonEmpty.length === 0) {
      throw new Error('No staff data rows found in the uploaded sheet.');
    }
    if (nonEmpty.length > 1000) {
      throw new Error('Maximum 1,000 rows supported per import batch.');
    }

    state.excelFilename = file.name;
    state.excelRows = nonEmpty.map((raw, idx) => mapRawRowToStaff(raw, idx));
    document.getElementById('excel-upload-zone').classList.add('hidden');
    document.getElementById('excel-preview-stage').classList.remove('hidden');
    renderExcelPreviewTable();
  } catch (err) {
    showToast(`Excel read failed: ${err.message}`, 'err');
  }
}

function initExcelImportModal() {
  const modal = document.getElementById('excel-modal');
  const fileInput = document.getElementById('excel-file-input');
  const dropZone = document.getElementById('excel-upload-zone');
  const previewStage = document.getElementById('excel-preview-stage');
  const tbody = document.getElementById('excel-preview-tbody');

  const resetModal = () => {
    state.excelRows = [];
    state.excelFilename = '';
    fileInput.value = '';
    dropZone.classList.remove('hidden');
    previewStage.classList.add('hidden');
    tbody.innerHTML = '';
  };

  document.getElementById('btn-open-excel-import')?.addEventListener('click', () => {
    resetModal();
    modal.classList.remove('hidden');
  });
  document.getElementById('btn-close-excel-modal')?.addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('btn-cancel-excel-modal')?.addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('btn-clear-excel-preview')?.addEventListener('click', resetModal);
  document.getElementById('btn-download-excel-template')?.addEventListener('click', downloadSampleExcelTemplate);

  document.getElementById('btn-browse-excel')?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  dropZone?.addEventListener('click', () => fileInput.click());
  dropZone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone?.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files?.[0]) handleExcelFileSelected(e.dataTransfer.files[0]);
  });
  fileInput?.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleExcelFileSelected(e.target.files[0]);
  });

  document.getElementById('xl-view-filter')?.addEventListener('change', renderExcelPreviewTable);
  document.getElementById('xl-dup-mode')?.addEventListener('change', () => {
    updateExcelSummaryUI();
    tbody.querySelectorAll('tr[data-uid]').forEach((tr) => {
      const row = state.excelRows.find((x) => x.uid === tr.dataset.uid);
      if (row) renderExcelRowStatusCell(tr, row);
    });
  });

  const handleCellEdit = (e) => {
    const input = e.target.closest('[data-field]');
    if (!input) return;
    const tr = input.closest('tr[data-uid]');
    const row = state.excelRows.find((x) => x.uid === tr?.dataset.uid);
    if (!row) return;

    row[input.dataset.field] = input.value;
    revalidateExcelDataset();
    updateExcelSummaryUI();
    tbody.querySelectorAll('tr[data-uid]').forEach((rowTr) => {
      const rObj = state.excelRows.find((x) => x.uid === rowTr.dataset.uid);
      if (rObj) renderExcelRowStatusCell(rowTr, rObj);
    });
  };

  tbody?.addEventListener('input', handleCellEdit);
  tbody?.addEventListener('change', handleCellEdit);
  tbody?.addEventListener('click', (e) => {
    const rmBtn = e.target.closest('[data-action="remove-xl-row"]');
    if (!rmBtn) return;
    const tr = rmBtn.closest('tr[data-uid]');
    state.excelRows = state.excelRows.filter((x) => x.uid !== tr?.dataset.uid);
    renderExcelPreviewTable();
  });

  document.getElementById('btn-confirm-excel-import')?.addEventListener('click', async () => {
    revalidateExcelDataset();
    const dupMode = document.getElementById('xl-dup-mode')?.value || 'skip';
    const readyRows = state.excelRows.filter((r) => r.errors.length === 0);
    if (readyRows.length === 0) {
      showToast('No valid rows ready to import. Fix flagged mistakes above.', 'err');
      return;
    }

    const errCount = state.excelRows.length - readyRows.length;
    if (errCount > 0 && !confirm(`${errCount} row(s) still contain mistakes and will be skipped. Continue importing ${readyRows.length} valid row(s)?`)) {
      return;
    }

    const btn = document.getElementById('btn-confirm-excel-import');
    btn.disabled = true;
    btn.textContent = 'Importing Staff...';

    try {
      const res = await api('/api/staff/bulk', {
        method: 'POST',
        body: JSON.stringify({
          duplicateMode: dupMode,
          records: readyRows.map((r) => ({
            _rowNumber: r.rowNumber,
            name: r.name,
            gender: r.gender,
            dob: r.dob,
            anniversaryDate: r.anniversaryDate,
            whatsappNumber: r.whatsappNumber,
            email: r.email,
            designation: r.designation,
            department: r.department,
            joinedYear: r.joinedYear,
            notes: r.notes,
          })),
        }),
      });

      showToast(
        `Import complete! Inserted: ${res.insertedCount}, Updated: ${res.updatedCount}, Skipped: ${res.skippedCount}`,
        'ok'
      );
      modal.classList.add('hidden');
      await loadStaff();
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'err');
      updateExcelSummaryUI();
    }
  });
}

async function init() {
  initTabs();
  initStaffModal();
  initExcelImportModal();
  initQuickSendModal();
  initStudio();
  initSchedulerControls();
  initSettingsForms();

  await loadHealthAndSettings();
  await loadStaff();
  await loadWishes();
}

init();
