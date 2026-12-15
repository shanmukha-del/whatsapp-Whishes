/**
 * VEMU 3D Golden Wishes Experience
 * - Pure Vanilla JS + Three.js WebGL 3D Party Bombs / Confetti / Floating Hearts & Stars
 * - Automatic 2D/3D software fallback if WebGL or Three.js CDN is unavailable
 * - Web Audio celebratory fanfare chime on user toggle
 */

const DEFAULT_DEMO_WISH = {
  wishId: 'demo-preview',
  staffName: 'K. Shanmukhaswaroop',
  displayName: 'Mr. K. Shanmukhaswaroop',
  salutationLine: 'Dear Mr. K. Shanmukhaswaroop,',
  eventType: 'birthday',
  age: 20,
  milestoneYears: null,
  headline: 'Happy 20th Birthday, K. Shanmukhaswaroop!',
  profile: {
    tierKey: 'youthful_torchbearer',
    tierLabel: 'Youthful Torchbearer & Emerging Achiever',
    badgeText: 'Milestone 20 — Fresh Brilliance',
    pedharikamLine:
      'At 20, your vibrant energy, sharp curiosity, and humble respect for seniors bring a refreshing spark to the entire VEMU campus.',
    workImpactLine:
      'Your enthusiastic dedication as a valued contributor in CSE strengthens VEMU Institute of Technology\'s spirit of excellence.',
    encouragementLine:
      'Keep dreaming bold, embracing every challenge with courage, and turning every moment into a stepping stone toward greatness.',
  },
  webMessage: [
    'Dear Mr. K. Shanmukhaswaroop,',
    'Warmest 20th Birthday Greetings from the entire VEMU Institute of Technology family!',
    'At 20, your vibrant energy, sharp curiosity, and humble respect for seniors bring a refreshing spark to the entire VEMU campus. Your enthusiastic dedication strengthens VEMU Institute of Technology\'s spirit of excellence.',
    'Keep dreaming bold, embracing every challenge with courage, and turning every moment into a stepping stone toward greatness.',
    'Wishing you good health, boundless happiness, and enduring success in every chapter ahead!',
  ].join('\n\n'),
  imageAvailable: false,
  imageUrl: null,
};

const els = {
  loadingCard: document.getElementById('loading-card'),
  content: document.getElementById('celebration-content'),
  heroTiltCard: document.getElementById('hero-tilt-card'),
  eventBadge: document.getElementById('event-badge'),
  milestoneBadge: document.getElementById('milestone-badge'),
  salutation: document.getElementById('salutation-text'),
  nameShadow: document.getElementById('golden-name-shadow'),
  nameFace: document.getElementById('golden-name-face'),
  headlineSub: document.getElementById('headline-sub'),
  tierPill: document.getElementById('age-tier-pill'),
  card1Title: document.getElementById('card1-title'),
  pedharikamText: document.getElementById('pedharikam-text'),
  impactText: document.getElementById('impact-text'),
  encouragementText: document.getElementById('encouragement-text'),
  fullMessageBody: document.getElementById('full-message-body'),
  posterImg: document.getElementById('poster-img'),
  posterExpiredNote: document.getElementById('poster-expired-note'),
  downloadPosterBtn: document.getElementById('btn-download-poster'),
  popBombsBtn: document.getElementById('btn-pop-bombs'),
  leftCannonBtn: document.getElementById('btn-left-cannon'),
  rightCannonBtn: document.getElementById('btn-right-cannon'),
  celebrateAgainBtn: document.getElementById('btn-celebrate-again'),
  chimeBtn: document.getElementById('btn-chime'),
  chimeLabel: document.getElementById('chime-label'),
};

function ordinal(n) {
  if (!n || Number.isNaN(Number(n))) return '';
  const num = Number(n);
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  switch (num % 10) {
    case 1: return `${num}st`;
    case 2: return `${num}nd`;
    case 3: return `${num}rd`;
    default: return `${num}th`;
  }
}

/**
 * Fetches wish record from the Host Backend API, or uses query parameters / demo fallback.
 */
async function loadWishData() {
  const params = new URLSearchParams(window.location.search);
  const wishId = params.get('id');
  const apiBase = (window.WISHES_CONFIG?.HOST_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

  if (wishId && wishId !== 'demo') {
    try {
      const resp = await fetch(`${apiBase}/api/wishes/public/${encodeURIComponent(wishId)}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.wish) {
          return {
            ...data.wish,
            apiBase,
          };
        }
      }
    } catch (err) {
      console.warn('[Wishes] Failed to reach backend API, falling back to URL params/demo:', err.message);
    }
  }

  // Query param preview support (e.g. ?name=K.+Shanmukhaswaroop&type=birthday&age=20)
  const qName = params.get('name');
  if (qName) {
    const qType = params.get('type') === 'anniversary' ? 'anniversary' : 'birthday';
    const qAge = params.get('age') ? Number(params.get('age')) : 25;
    return {
      ...DEFAULT_DEMO_WISH,
      staffName: qName,
      displayName: qName,
      salutationLine: `Dear ${qName},`,
      eventType: qType,
      age: qAge,
      headline:
        qType === 'birthday'
          ? `Happy ${ordinal(qAge)} Birthday, ${qName}!`
          : `Happy Wedding Anniversary, ${qName}!`,
      profile: {
        ...DEFAULT_DEMO_WISH.profile,
        badgeText: qType === 'birthday' ? `Milestone ${qAge} Celebration` : 'Cherished Togetherness',
      },
      apiBase,
    };
  }

  return { ...DEFAULT_DEMO_WISH, apiBase };
}

function renderWish(wish) {
  const isAnniversary = wish.eventType === 'anniversary';

  document.title = `${wish.staffName} - VEMU Golden ${isAnniversary ? 'Anniversary' : 'Birthday'} Wishes`;
  els.eventBadge.textContent = isAnniversary
    ? 'GOLDEN ANNIVERSARY CELEBRATION'
    : 'GOLDEN BIRTHDAY CELEBRATION';

  if (isAnniversary && wish.milestoneYears) {
    els.milestoneBadge.textContent = `${ordinal(wish.milestoneYears)} Wedding Milestone`;
  } else if (wish.age) {
    els.milestoneBadge.textContent = `${ordinal(wish.age)} Year Milestone`;
  } else {
    els.milestoneBadge.textContent = `${wish.profile?.badgeText || 'Special Day'}`;
  }

  els.salutation.textContent = wish.salutationLine || `Dear ${wish.staffName},`;
  els.nameShadow.textContent = wish.staffName;
  els.nameFace.textContent = wish.staffName;
  els.headlineSub.textContent = wish.headline;
  els.tierPill.textContent = wish.profile?.tierLabel || 'Honored VEMU Contributor';

  els.card1Title.textContent = isAnniversary
    ? 'Blessings of Togetherness & Grace'
    : 'Respect & Life Milestone';

  els.pedharikamText.textContent = wish.profile?.pedharikamLine || '';
  els.impactText.textContent = wish.profile?.workImpactLine || '';
  els.encouragementText.textContent = wish.profile?.encouragementLine || '';

  els.fullMessageBody.innerHTML = '';
  for (const para of String(wish.webMessage || '').split(/\n\n+/)) {
    const p = document.createElement('p');
    p.textContent = para;
    els.fullMessageBody.appendChild(p);
  }

  if (wish.imageAvailable && wish.imageUrl) {
    const fullImgUrl = wish.imageUrl.startsWith('http')
      ? wish.imageUrl
      : `${wish.apiBase}${wish.imageUrl}`;
    els.posterImg.src = fullImgUrl;
    els.posterImg.classList.remove('hidden');
    els.posterExpiredNote.classList.add('hidden');
    els.downloadPosterBtn.href = fullImgUrl;
    els.downloadPosterBtn.classList.remove('hidden');
  } else {
    els.posterImg.classList.add('hidden');
    els.downloadPosterBtn.classList.add('hidden');
    els.posterExpiredNote.classList.remove('hidden');
  }

  els.loadingCard.classList.add('hidden');
  els.content.classList.remove('hidden');
}

/**
 * Interactive 3D mouse/touch perspective tilt on the golden name hero card
 */
function initHeroTilt() {
  const card = els.heroTiltCard;
  if (!card) return;
  card.addEventListener('pointermove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `perspective(1200px) rotateY(${(x * 7).toFixed(2)}deg) rotateX(${(-y * 6).toFixed(2)}deg)`;
  });
  card.addEventListener('pointerleave', () => {
    card.style.transform = 'perspective(1200px) rotateY(0deg) rotateX(0deg)';
  });
}

/**
 * Single-instance Background Music Controller:
 * - Birthday: audio/birthday-bg.mp3
 * - Anniversary: audio/anniversary-bg.mp3
 * - Hardware-decoded streaming (no main-thread stutter), mutex play lock (zero overlap),
 *   smooth fade-in, tab-visibility auto-pause, and seamless first-touch fallback.
 */
function createBackgroundMusicController() {
  const TARGET_VOLUME = 0.36;
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  audio.playsInline = true;
  audio.volume = 0;

  let currentTrackKey = '';
  let fadeRafId = null;
  let isTransitioning = false;
  let targetPlayingState = false;
  let userPausedManually = false;
  let startedOnce = false;
  let gestureArmed = false;

  const updateButtonUI = (playing) => {
    if (!els.chimeBtn) return;
    els.chimeBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    if (els.chimeLabel) {
      els.chimeLabel.textContent = playing ? 'Pause Music' : 'Play Music';
    }
  };

  const cancelFade = () => {
    if (fadeRafId !== null) {
      cancelAnimationFrame(fadeRafId);
      fadeRafId = null;
    }
  };

  const fadeVolume = (toVol, durationMs, onComplete) => {
    cancelFade();
    const fromVol = audio.volume;
    const startAt = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startAt) / Math.max(1, durationMs));
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      try {
        audio.volume = Math.max(0, Math.min(1, fromVol + (toVol - fromVol) * eased));
      } catch {
        // Ignore read-only volume properties on platforms like iOS Safari
      }
      if (t < 1) {
        fadeRafId = requestAnimationFrame(step);
      } else {
        fadeRafId = null;
        if (onComplete) onComplete();
      }
    };

    fadeRafId = requestAnimationFrame(step);
  };

  const removeGestureListeners = () => {
    if (!gestureArmed) return;
    gestureArmed = false;
    document.removeEventListener('pointerdown', onFirstGesture, true);
    document.removeEventListener('keydown', onFirstGesture, true);
  };

  const onFirstGesture = (e) => {
    if (e?.target?.closest && e.target.closest('#btn-chime')) return;
    removeGestureListeners();
    if (!userPausedManually && audio.paused) {
      startPlayback();
    }
  };

  const armFirstGestureFallback = () => {
    if (gestureArmed || userPausedManually) return;
    gestureArmed = true;
    document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    document.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  };

  function initTrack(eventType = 'birthday') {
    const key = eventType === 'anniversary' ? 'anniversary' : 'birthday';
    if (currentTrackKey === key && audio.src) return;

    currentTrackKey = key;
    targetPlayingState = false;
    cancelFade();
    audio.pause();
    audio.currentTime = 0;
    audio.volume = 0;
    audio.src = key === 'anniversary' ? 'audio/anniversary-bg.mp3' : 'audio/birthday-bg.mp3';
    audio.load();
    updateButtonUI(false);
  }

  async function startPlayback({ isAutoAttempt = false } = {}) {
    if (!currentTrackKey) initTrack('birthday');
    if (isTransitioning) return true;

    targetPlayingState = true;
    userPausedManually = false;
    removeGestureListeners();

    if (!audio.paused) {
      updateButtonUI(true);
      fadeVolume(TARGET_VOLUME, 900);
      return true;
    }

    isTransitioning = true;
    try {
      audio.volume = 0;
      await audio.play();
      startedOnce = true;
      updateButtonUI(true);
      fadeVolume(TARGET_VOLUME, 1400);
      return true;
    } catch {
      targetPlayingState = false;
      updateButtonUI(false);
      if (isAutoAttempt) {
        armFirstGestureFallback();
      }
      return false;
    } finally {
      isTransitioning = false;
    }
  }

  function pausePlayback({ manual = true } = {}) {
    targetPlayingState = false;
    if (manual) {
      userPausedManually = true;
      removeGestureListeners();
    }
    updateButtonUI(false);
    if (audio.paused) {
      cancelFade();
      return;
    }
    fadeVolume(0, 350, () => {
      if (!targetPlayingState) audio.pause();
    });
  }

  function togglePlayback() {
    if (targetPlayingState) {
      pausePlayback({ manual: true });
    } else {
      startPlayback({ isAutoAttempt: false });
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (targetPlayingState) pausePlayback({ manual: false });
    } else if (startedOnce && !userPausedManually && !targetPlayingState) {
      startPlayback({ isAutoAttempt: true });
    }
  });

  window.addEventListener('pagehide', () => {
    cancelFade();
    audio.pause();
  });

  audio.addEventListener('error', () => {
    cancelFade();
    updateButtonUI(false);
  });

  return {
    initTrack,
    tryAutoStart: () => startPlayback({ isAutoAttempt: true }),
    togglePlayback,
  };
}

/**
 * Real 3D Party Bombs, Tumbling Metallic Confetti & Floating Golden Ornaments (Three.js + Canvas Fallback)
 */
async function createParty3DEngine(eventType = 'birthday') {
  const canvas = document.getElementById('party-3d-canvas');
  const palette =
    eventType === 'anniversary'
      ? [0xf59e0b, 0xfbbf24, 0xe11d48, 0xfb7185, 0xd97706, 0xfef08a]
      : [0xf59e0b, 0xfbbf24, 0xb51226, 0xf43f5e, 0x3b82f6, 0x10b981, 0xfecdd3];

  try {
    const THREE = await import('three');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.z = 16;

    const ambient = new THREE.AmbientLight(0xffffff, 1.45);
    scene.add(ambient);

    const sunLight = new THREE.DirectionalLight(0xfff3c4, 1.8);
    sunLight.position.set(6, 10, 12);
    scene.add(sunLight);

    const rimLight = new THREE.PointLight(0xffd700, 2.2, 40);
    rimLight.position.set(-6, -4, 10);
    scene.add(rimLight);

    // Reusable geometries for high-FPS 3D confetti ribbons, octahedron sparkles, and golden stars
    const ribbonGeo = new THREE.BoxGeometry(0.28, 0.12, 0.02);
    const curlGeo = new THREE.TorusGeometry(0.14, 0.038, 6, 14, Math.PI * 1.3);
    const gemGeo = new THREE.OctahedronGeometry(0.13, 0);

    const particles = [];

    // Gentle continuous floating 3D golden ambient sparkles
    const ambientGems = [];
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xfbbf24 : 0xfb7185,
        metalness: 0.75,
        roughness: 0.22,
        transparent: true,
        opacity: 0.7,
      });
      const mesh = new THREE.Mesh(gemGeo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 24,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 6
      );
      scene.add(mesh);
      ambientGems.push({
        mesh,
        speed: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
      });
    }

    function launchCannon(side = 'both', originXNorm = null, originYNorm = null) {
      const spawnFrom = (originX, originY, dirX) => {
        const count = 68;
        for (let i = 0; i < count; i++) {
          const geo = i % 5 === 0 ? curlGeo : i % 4 === 0 ? gemGeo : ribbonGeo;
          const color = palette[Math.floor(Math.random() * palette.length)];
          const mat = new THREE.MeshStandardMaterial({
            color,
            metalness: 0.65,
            roughness: 0.25,
            transparent: true,
            opacity: 1,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(originX, originY, (Math.random() - 0.5) * 3);
          const scale = 0.75 + Math.random() * 0.9;
          mesh.scale.setScalar(scale);

          const speed = 0.24 + Math.random() * 0.28;
          const spreadAngle = (Math.random() - 0.5) * 0.9;
          const vx = dirX * (0.08 + Math.random() * 0.22) + Math.sin(spreadAngle) * 0.14;
          const vy = speed + Math.random() * 0.14;
          const vz = (Math.random() - 0.5) * 0.16;

          scene.add(mesh);
          particles.push({
            mesh,
            vx,
            vy,
            vz,
            rx: (Math.random() - 0.5) * 0.24,
            ry: (Math.random() - 0.5) * 0.24,
            rz: (Math.random() - 0.5) * 0.24,
            life: 1.0,
            decay: 0.0055 + Math.random() * 0.004,
          });
        }
      };

      if (originXNorm !== null && originYNorm !== null) {
        const worldX = (originXNorm - 0.5) * 20;
        const worldY = (0.5 - originYNorm) * 12;
        spawnFrom(worldX, worldY, 0);
        return;
      }

      if (side === 'left' || side === 'both') {
        spawnFrom(-9.5, -7.2, 1);
      }
      if (side === 'right' || side === 'both') {
        spawnFrom(9.5, -7.2, -1);
      }
    }

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    function animate() {
      requestAnimationFrame(animate);
      const t = performance.now() * 0.001;

      for (const g of ambientGems) {
        g.mesh.rotation.y += 0.014;
        g.mesh.rotation.x += 0.008;
        g.mesh.position.y += Math.sin(t * g.speed + g.phase) * 0.006;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.mesh.position.x += p.vx;
        p.mesh.position.y += p.vy;
        p.mesh.position.z += p.vz;
        p.vy -= 0.0068; // 3D gravity arc
        p.vx *= 0.992;
        p.mesh.rotation.x += p.rx;
        p.mesh.rotation.y += p.ry;
        p.mesh.rotation.z += p.rz;
        p.life -= p.decay;
        p.mesh.material.opacity = Math.max(0, Math.min(1, p.life * 1.25));

        if (p.life <= 0 || p.mesh.position.y < -11) {
          scene.remove(p.mesh);
          p.mesh.material.dispose();
          particles.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    }

    animate();
    return { launchCannon };
  } catch (err) {
    // Graceful 2D Canvas 3D-projected fallback
    console.warn('[3D Engine] Using built-in 2D fallback:', err.message);
    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const bits = [];
    const hexPalette = ['#f59e0b', '#fbbf24', '#b51226', '#fb7185', '#3b82f6', '#10b981'];

    function launchCannon(side = 'both', ox = null, oy = null) {
      const addBurst = (x, y, dir) => {
        for (let i = 0; i < 65; i++) {
          bits.push({
            x,
            y,
            vx: dir * (2 + Math.random() * 8) + (Math.random() - 0.5) * 6,
            vy: -(9 + Math.random() * 10),
            w: 8 + Math.random() * 7,
            h: 5 + Math.random() * 5,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.28,
            color: hexPalette[Math.floor(Math.random() * hexPalette.length)],
            life: 1,
          });
        }
      };
      if (ox !== null && oy !== null) {
        addBurst(ox * canvas.width, oy * canvas.height, 0);
        return;
      }
      if (side === 'left' || side === 'both') addBurst(30, canvas.height - 20, 1);
      if (side === 'right' || side === 'both') addBurst(canvas.width - 30, canvas.height - 20, -1);
    }

    function loop() {
      requestAnimationFrame(loop);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.28;
        b.rot += b.vr;
        b.life -= 0.008;
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.life);
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
        if (b.life <= 0 || b.y > canvas.height + 40) bits.splice(i, 1);
      }
    }
    loop();
    return { launchCannon };
  }
}

async function boot() {
  initHeroTilt();
  const wish = await loadWishData();
  renderWish(wish);

  const bgMusic = createBackgroundMusicController();
  bgMusic.initTrack(wish.eventType);

  const engine = await createParty3DEngine(wish.eventType);

  // Grand opening 3D Party Bomb burst!
  engine.launchCannon('both');
  setTimeout(() => engine.launchCannon('both'), 650);
  // Defer audio decode/fade slightly so first 3D frame renders smoothly with zero stutter
  setTimeout(() => bgMusic.tryAutoStart(), 320);

  els.popBombsBtn?.addEventListener('click', () => engine.launchCannon('both'));
  els.celebrateAgainBtn?.addEventListener('click', () => engine.launchCannon('both'));
  els.leftCannonBtn?.addEventListener('click', () => engine.launchCannon('left'));
  els.rightCannonBtn?.addEventListener('click', () => engine.launchCannon('right'));

  // Tap anywhere in empty space to launch mini sparkle burst at cursor
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    engine.launchCannon('point', e.clientX / window.innerWidth, e.clientY / window.innerHeight);
  });

  els.chimeBtn?.addEventListener('click', () => {
    bgMusic.togglePlayback();
  });
}

boot();
