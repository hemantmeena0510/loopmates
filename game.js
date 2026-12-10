(() => {
  'use strict';

  /* ================= CONSTANTS ================= */
  const W = 800, H = 600;                 // logical arena size
  const STEP = 1000 / 60;                 // fixed timestep (ms)
  const FPS = 60;
  const LOOP_FRAMES = 15 * FPS;           // 900 frames = 15 seconds
  const R = 14;                           // orb radius
  const SPEED = 4.2;                      // px per frame
  const SMOOTH = 0.25;                    // velocity smoothing
  const MAX_ECHOES = 10;                  // failed runs also create echoes
  const INTRO_FRAMES = 45;
  const MIN_SKIP_FRAMES = 15;
  const TOUCH_OFFSET_Y = 24;
  const TAU = Math.PI * 2;

  const CORE_R = 11;
  const CORE_PICK = R + CORE_R - 4;       // pickup distance (centre to centre)
  const GATE_RATE = 1 / 16;               // openness change per frame (~0.27s)
  const ECHO_FADE_FRAMES = 45;
  const EXIT_UNLOCK_FRAMES = 32;
  const SPAWN_ANIM_FRAMES = 28;

  // hazards
  const GRACE_FRAMES = 30;                // spawn protection (0.5s)
  const DEATH_FRAMES = 50;                // freeze-frame length after dying
  const HIT_FORGIVE = 3;                  // px of forgiveness on every hazard hit
  const LASER_HALF = 4;                   // half beam thickness for collision
  const HUB_R = 9;                        // laser emitter radius
  const BEAM_LIM2 = (R + LASER_HALF - HIT_FORGIVE) * (R + LASER_HALF - HIT_FORGIVE);
  const HUB_LIM2 = (R + HUB_R - HIT_FORGIVE) * (R + HUB_R - HIT_FORGIVE);

  const ARENA = { x: 20, y: 20, w: 760, h: 560 };
  const AX0 = ARENA.x + R, AX1 = ARENA.x + ARENA.w - R;
  const AY0 = ARENA.y + R, AY1 = ARENA.y + ARENA.h - R;

  const ECHO_COLORS = ['#b388ff', '#ff6ad5', '#7cf0b0', '#ffd166', '#6ea8ff',
                       '#c4f26b', '#f0a6ff', '#ffe08a', '#ffa36b', '#6bf2e8'];
  const PLAYER_COLOR = '#22e6ff';
  const CYAN = '#22e6ff', VIOLET = '#9b5cff', PINK = '#ff4fa3', MINT = '#7cf0b0';
  const HAZ = '#ff5a4a';

  const FONT_BANNER = '800 54px "Segoe UI", system-ui, sans-serif';
  const FONT_DEATH = '800 44px "Segoe UI", system-ui, sans-serif';
  const FONT_SUB = '600 18px "Segoe UI", system-ui, sans-serif';
  const FONT_HINT = '600 15px "Segoe UI", system-ui, sans-serif';
  const FONT_TAG = '700 11px "Segoe UI", system-ui, sans-serif';
  const FONT_EXIT = '700 13px "Segoe UI", system-ui, sans-serif';

  /* ================= LEVEL DATA (data-driven) =================
     Hazards are pure functions of the frame number, so they repeat identically
     every loop (learnable, and fully deterministic).

       drone: { type:'drone', path:[{x,y},...], mode:'pingpong'|'loop', speed (px/frame), r, phase (frames) }
       laser: { type:'laser', x, y, len, speed (rad/frame), angle (rad), phase (frames) }
       gate : { id, x, y, w:20, h, switches:[ids], mode:'any'|'all' }   (gates are vertical)

     vDivider(x, gapY, gapH) builds the two wall pieces of a vertical divider
     that leaves a gap for a gate. */
  function vDivider(x, gy, gh) {
    return [
      { x: x, y: 20, w: 20, h: gy - 20 },
      { x: x, y: gy + gh, w: 20, h: 580 - (gy + gh) }
    ];
  }

  const LEVELS = [
    /* ---------- 1. First Echo (par 2) ----------
       L1: hold S1 to the end.  L2: echo holds S1 -> walk through G1, take cores, exit. */
    {
      name: 'First Echo', par: 2,
      start: { x: 90, y: 300 },
      exit: { x: 710, y: 300, r: 44 },
      walls: vDivider(390, 240, 120),
      cores: [{ x: 560, y: 150 }, { x: 620, y: 300 }, { x: 560, y: 450 }],
      switches: [{ id: 'S1', x: 160, y: 140, r: 28 }],
      gates: [{ id: 'G1', x: 390, y: 240, w: 20, h: 120, switches: ['S1'], mode: 'any' }],
      hazards: [],
      hints: [
        'Stand on the switch and stay there until the loop ends.',
        'Your echo holds the switch. Collect every core, then reach the exit.'
      ]
    },

    /* ---------- 2. Two Keys (par 3) ----------
       G1 needs S1 AND S2.  L1: hold S1.  L2: hold S2.  L3: both echoes hold -> go. */
    {
      name: 'Two Keys', par: 3,
      start: { x: 90, y: 300 },
      exit: { x: 710, y: 300, r: 44 },
      walls: vDivider(400, 240, 120),
      cores: [{ x: 570, y: 130 }, { x: 570, y: 470 }, { x: 630, y: 300 }],
      switches: [{ id: 'S1', x: 150, y: 120, r: 28 }, { id: 'S2', x: 150, y: 480, r: 28 }],
      gates: [{ id: 'G1', x: 400, y: 240, w: 20, h: 120, switches: ['S1', 'S2'], mode: 'all' }],
      hazards: [],
      hints: [
        'This gate needs two switches held at once. Hold S1.',
        'One echo holds S1. Now hold S2.',
        'Both echoes hold the switches. Go through.'
      ]
    },

    /* ---------- 3. Red Sweep (par 2) ----------
       Hold S1 in L1. In L2 weave through the two drone lanes. */
    {
      name: 'Red Sweep', par: 2,
      start: { x: 90, y: 300 },
      exit: { x: 715, y: 300, r: 44 },
      walls: vDivider(380, 240, 120),
      cores: [{ x: 450, y: 150 }, { x: 570, y: 450 }, { x: 670, y: 150 }],
      switches: [{ id: 'S1', x: 160, y: 140, r: 28 }],
      gates: [{ id: 'G1', x: 380, y: 240, w: 20, h: 120, switches: ['S1'], mode: 'any' }],
      hazards: [
        { type: 'drone', path: [{ x: 520, y: 50 }, { x: 520, y: 550 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 0 },
        { type: 'drone', path: [{ x: 620, y: 550 }, { x: 620, y: 50 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 100 }
      ],
      hints: [
        'Red hazards end your loop. Hold S1 until time runs out.',
        'Time your crossing between the red drones.'
      ]
    },

    /* ---------- 4. Chain Reaction (par 3) ----------
       L1: take the core, hold S1.  L2: through G1 (laser detour), take core, hold S2.
       L3: echoes hold both; finish. */
    {
      name: 'Chain Reaction', par: 3,
      start: { x: 80, y: 300 },
      exit: { x: 715, y: 300, r: 44 },
      walls: vDivider(290, 240, 120).concat(vDivider(550, 240, 120)),
      cores: [{ x: 170, y: 470 }, { x: 410, y: 500 }, { x: 680, y: 130 }, { x: 680, y: 470 }],
      switches: [{ id: 'S1', x: 170, y: 120, r: 28 }, { id: 'S2', x: 430, y: 110, r: 28 }],
      gates: [
        { id: 'G1', x: 290, y: 240, w: 20, h: 120, switches: ['S1'], mode: 'any' },
        { id: 'G2', x: 550, y: 240, w: 20, h: 120, switches: ['S2'], mode: 'any' }
      ],
      hazards: [
        { type: 'laser', x: 430, y: 300, len: 85, speed: 0.022, angle: -Math.PI / 2, phase: 0 }
      ],
      hints: [
        'Grab the core, then hold S1 until the loop ends.',
        'Echo 1 opens G1. Go around the laser, then hold S2.',
        'Two echoes open both gates. Finish the run.'
      ]
    },

    /* ---------- 5. Triple Lock (par 4) ----------
       G1 needs S1, S2 and S3.  S3 sits inside a drone loop (safe in the middle).
       L1: S1.  L2: S2.  L3: S3.  L4: pass (go around the drone loop). */
    {
      name: 'Triple Lock', par: 4,
      start: { x: 70, y: 300 },
      exit: { x: 715, y: 300, r: 44 },
      walls: vDivider(400, 240, 120),
      cores: [{ x: 520, y: 140 }, { x: 560, y: 460 }, { x: 670, y: 170 }],
      switches: [
        { id: 'S1', x: 90, y: 100, r: 28 },
        { id: 'S2', x: 90, y: 500, r: 28 },
        { id: 'S3', x: 255, y: 300, r: 28 }
      ],
      gates: [{ id: 'G1', x: 400, y: 240, w: 20, h: 120, switches: ['S1', 'S2', 'S3'], mode: 'all' }],
      hazards: [
        { type: 'drone', path: [{ x: 170, y: 170 }, { x: 340, y: 170 }, { x: 340, y: 430 }, { x: 170, y: 430 }],
          mode: 'loop', speed: 2.2, r: 12, phase: 0 }
      ],
      hints: [
        'This gate needs three switches. Hold S1.',
        'Hold S2. Echo 1 holds S1.',
        'Hold S3: the middle of the drone loop is safe.',
        'Three echoes hold the switches. Go around the loop and finish.'
      ]
    },

    /* ---------- 6. Relay (par 4) ----------
       G1 needs S1 AND S2.  G2 needs S3 (in the middle room, next to a drone lane).
       L1: S1.  L2: S2.  L3: through G1, hold S3.  L4: finish. */
    {
      name: 'Relay', par: 4,
      start: { x: 70, y: 300 },
      exit: { x: 715, y: 300, r: 44 },
      walls: vDivider(290, 240, 120).concat(vDivider(550, 240, 120)),
      cores: [{ x: 107, y: 200 }, { x: 490, y: 470 }, { x: 650, y: 130 }, { x: 650, y: 470 }],
      switches: [
        { id: 'S1', x: 140, y: 110, r: 28 },
        { id: 'S2', x: 140, y: 490, r: 28 },
        { id: 'S3', x: 370, y: 120, r: 28 }
      ],
      gates: [
        { id: 'G1', x: 290, y: 240, w: 20, h: 120, switches: ['S1', 'S2'], mode: 'all' },
        { id: 'G2', x: 550, y: 240, w: 20, h: 120, switches: ['S3'], mode: 'any' }
      ],
      hazards: [
        { type: 'drone', path: [{ x: 430, y: 60 }, { x: 430, y: 540 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 0 }
      ],
      hints: [
        'Hold S1 until the loop ends.',
        'Hold S2. Echo 1 holds S1.',
        'Both echoes open G1. Hold S3 in the next room.',
        'Three echoes work together. Cross the lane and finish.'
      ]
    },

    /* ---------- 7. Orbit Guards (par 3) ----------
       Hold S1 in L1.  Then run the guarded rooms. A failed run still collects its cores. */
    {
      name: 'Orbit Guards', par: 3,
      start: { x: 80, y: 300 },
      exit: { x: 715, y: 300, r: 44 },
      walls: vDivider(400, 240, 120),
      cores: [
        { x: 500, y: 130 }, { x: 500, y: 470 }, { x: 590, y: 300 },
        { x: 710, y: 110 }, { x: 710, y: 490 }
      ],
      switches: [{ id: 'S1', x: 150, y: 130, r: 28 }],
      gates: [{ id: 'G1', x: 400, y: 240, w: 20, h: 120, switches: ['S1'], mode: 'any' }],
      hazards: [
        { type: 'drone', path: [{ x: 230, y: 50 }, { x: 230, y: 550 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 0 },
        { type: 'drone', path: [{ x: 450, y: 80 }, { x: 550, y: 80 }, { x: 550, y: 180 }, { x: 450, y: 180 }],
          mode: 'loop', speed: 2.4, r: 12, phase: 0 },
        { type: 'drone', path: [{ x: 450, y: 420 }, { x: 550, y: 420 }, { x: 550, y: 520 }, { x: 450, y: 520 }],
          mode: 'loop', speed: 2.4, r: 12, phase: 100 },
        { type: 'drone', path: [{ x: 545, y: 255 }, { x: 635, y: 255 }, { x: 635, y: 345 }, { x: 545, y: 345 }],
          mode: 'loop', speed: 2.2, r: 12, phase: 40 },
        { type: 'drone', path: [{ x: 665, y: 50 }, { x: 665, y: 550 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 0 }
      ],
      hints: [
        'Hold S1 until the loop ends.',
        'Step into each orbit ring when the drone is far away.',
        'A failed run still collects its cores as an echo.'
      ]
    },

    /* ---------- 8. Loopmates (par 5) ----------
       G1 needs S1+S2.  G2 needs S3+S4.  L1: S1.  L2: S2.  L3: pass G1, hold S3.
       L4: pass G1, hold S4.  L5: four echoes hold everything; finish. */
    {
      name: 'Loopmates', par: 5,
      start: { x: 70, y: 300 },
      exit: { x: 715, y: 300, r: 44 },
      walls: vDivider(280, 240, 120).concat(vDivider(520, 240, 120)),
      cores: [
        { x: 378, y: 170 }, { x: 378, y: 430 },
        { x: 590, y: 140 }, { x: 590, y: 460 }, { x: 710, y: 130 }
      ],
      switches: [
        { id: 'S1', x: 130, y: 110, r: 28 },
        { id: 'S2', x: 130, y: 490, r: 28 },
        { id: 'S3', x: 410, y: 110, r: 28 },
        { id: 'S4', x: 410, y: 490, r: 28 }
      ],
      gates: [
        { id: 'G1', x: 280, y: 240, w: 20, h: 120, switches: ['S1', 'S2'], mode: 'all' },
        { id: 'G2', x: 520, y: 240, w: 20, h: 120, switches: ['S3', 'S4'], mode: 'all' }
      ],
      hazards: [
        { type: 'drone', path: [{ x: 200, y: 50 }, { x: 200, y: 550 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 0 },
        { type: 'laser', x: 410, y: 300, len: 60, speed: 0.025, angle: -Math.PI / 2, phase: 0 },
        { type: 'drone', path: [{ x: 640, y: 550 }, { x: 640, y: 50 }], mode: 'pingpong', speed: 2.4, r: 12, phase: 100 }
      ],
      hints: [
        'Two double-locked doors. Hold S1 until the loop ends.',
        'Hold S2. Echo 1 holds S1.',
        'Both echoes open G1. Hold S3 in the second room.',
        'Hold S4. Echo 3 holds S3.',
        'Four echoes hold every switch. Finish the run.'
      ]
    }
  ];

  /* ================= DOM ================= */
  const $ = (id) => document.getElementById(id);
  const menuScreen = $('menu');
  const levelsScreen = $('levels');
  const gameScreen = $('game-screen');
  const levelGrid = $('level-grid');
  const canvas = $('game');
  const stage = $('stage');
  const ctx = canvas.getContext('2d');
  const pauseOverlay = $('pause-overlay');
  const winOverlay = $('win-overlay');
  const winTitle = $('win-title');
  const winStars = $('win-stars');
  const btnNext = $('btn-next');
  const hudLoop = $('hud-loop');
  const hudEchoes = $('hud-echoes');
  const hudCores = $('hud-cores');
  const timerText = $('timer-text');
  const timerFill = $('timer-fill');
  const pipsCores = $('pips-cores');
  const pipsSwitches = $('pips-switches');
  const pipsGates = $('pips-gates');
  const coresLeftEl = $('cores-left');
  const deathsEl = $('deaths-count');
  const levelNameEl = $('level-name');
  const winStats = $('win-stats');
  const btnSound = $('btn-sound');
  const levelsProgress = $('levels-progress');
  const winBest = $('win-best');
  const settingsOverlay = $('settings-overlay');
  const setSoundBtn = $('set-sound');
  const setVolumeInput = $('set-volume');
  const setVolumeVal = $('set-volume-val');
  const setHintsBtn = $('set-hints');
  const setMotionBtn = $('set-motion');
  const btnResetProgress = $('btn-reset-progress');

  /* ================= STATE ================= */
  const game = {
    state: 'menu',            // 'menu' (also level select) | 'playing' | 'paused' | 'won'
    frame: 0,
    loop: 1,
    intro: INTRO_FRAMES,
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    rec: new Float32Array(LOOP_FRAMES * 2),
    echoes: [],               // { data: Float32Array, len, color, died }
    flash: 0,
    hurt: 0,
    shake: 0,
    winDelay: 0,
    dead: 0,                  // frames left in the death freeze (0 = alive)
    pending: null,            // echo created by the death, committed when the freeze ends
    deaths: 0,
    exitUnlockAnim: 0,
    spawnAnim: 0
  };

  const keys = new Set();
  const pointer = { active: false, x: 0, y: 0, id: null, isTouch: false };
  function clearPointer() {
    pointer.active = false;
    pointer.id = null;
    pointer.isTouch = false;
  }
  let scale = 1;
  let bgCanvas = null;
  let bgDirty = true;
  let levelIndex = 0;

  /* ----- level runtime state (allocated once per loadLevel) ----- */
  let level = null;
  let nC = 0, nS = 0, nG = 0, nH = 0;
  let coreTaken, swActive, swGlow, swRipple;
  let gateOpen, gateTarget, gateEase, gatePulse;
  let hzX, hzY, hzEx, hzEy, hzA;
  let coresCollected = 0;
  let exitUnlocked = false;
  let lastTickSec = 4;

  /* ================= SAVE & SETTINGS (localStorage) ================= */
  const STORAGE_KEY = 'loopmates_save_v1';
  const DEFAULT_SETTINGS = { muted: false, volume: 0.35, showHints: true, reduceMotion: false };
  const save = {
    settings: { ...DEFAULT_SETTINGS },
    progress: {}              // { [levelIndex]: { completed: true, bestStars, bestLoops, bestDeaths } }
  };
  let resetConfirm = false;

  function loadSave() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const s = parsed.settings;
        if (s && typeof s === 'object') {
          if (typeof s.muted === 'boolean') save.settings.muted = s.muted;
          if (typeof s.volume === 'number' && Number.isFinite(s.volume)) {
            save.settings.volume = Math.max(0, Math.min(1, s.volume));
          }
          if (typeof s.showHints === 'boolean') save.settings.showHints = s.showHints;
          if (typeof s.reduceMotion === 'boolean') save.settings.reduceMotion = s.reduceMotion;
        }
        const p = parsed.progress;
        if (p && typeof p === 'object') {
          for (let i = 0; i < LEVELS.length; i++) {
            const rec = p[String(i)];
            if (rec && rec.completed) {
              save.progress[String(i)] = {
                completed: true,
                bestStars: Math.max(1, Math.min(3, Number(rec.bestStars) || 1)),
                bestLoops: Math.max(1, Number(rec.bestLoops) || 1),
                bestDeaths: Math.max(0, Number(rec.bestDeaths) || 0)
              };
            }
          }
        }
      }
    } catch (_) { /* storage unavailable or corrupted: continue with defaults */ }
  }

  function writeSave() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (_) { /* ignore quota / private-mode errors */ }
  }

  function recordLevelClear(idx, stars, loops, deaths) {
    const key = String(idx);
    const prev = save.progress[key];
    const isNewBest = !prev || stars > prev.bestStars || loops < prev.bestLoops;
    save.progress[key] = {
      completed: true,
      bestStars: prev ? Math.max(prev.bestStars, stars) : stars,
      bestLoops: prev ? Math.min(prev.bestLoops, loops) : loops,
      bestDeaths: prev ? Math.min(prev.bestDeaths, deaths) : deaths
    };
    writeSave();
    return isNewBest;
  }

  function syncSettingsUi() {
    const s = save.settings;
    setSoundBtn.textContent = s.muted ? 'OFF' : 'ON';
    setSoundBtn.classList.toggle('on', !s.muted);
    setSoundBtn.setAttribute('aria-pressed', s.muted ? 'false' : 'true');

    const pct = Math.round(s.volume * 100);
    setVolumeInput.value = String(pct);
    setVolumeVal.textContent = pct + '%';

    setHintsBtn.textContent = s.showHints ? 'ON' : 'OFF';
    setHintsBtn.classList.toggle('on', s.showHints);
    setHintsBtn.setAttribute('aria-pressed', s.showHints ? 'true' : 'false');

    setMotionBtn.textContent = s.reduceMotion ? 'ON' : 'OFF';
    setMotionBtn.classList.toggle('on', s.reduceMotion);
    setMotionBtn.setAttribute('aria-pressed', s.reduceMotion ? 'true' : 'false');
    document.body.classList.toggle('reduce-motion', s.reduceMotion);
  }

  function clearResetConfirm() {
    resetConfirm = false;
    btnResetProgress.textContent = 'Reset Progress';
    btnResetProgress.classList.remove('confirm');
  }

  function openSettings() {
    clearResetConfirm();
    syncSettingsUi();
    settingsOverlay.classList.remove('hidden');
  }

  function closeSettings() {
    clearResetConfirm();
    settingsOverlay.classList.add('hidden');
  }

  function settingsOpen() {
    return !settingsOverlay.classList.contains('hidden');
  }

  /* ================= HELPERS ================= */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function buildHazard(h) {
    if (h.type === 'laser') {
      return {
        type: 'laser', x: h.x, y: h.y, len: h.len, speed: h.speed,
        angle: h.angle || 0, phase: h.phase || 0
      };
    }
    const pts = h.path;
    const closed = h.mode === 'loop';
    const n = closed ? pts.length : pts.length - 1;
    const segs = [];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      segs.push(l);
      total += l;
    }
    return {
      type: 'drone', path: pts, segs, total, closed,
      cycle: closed ? total : total * 2,
      speed: h.speed, r: h.r || 12, phase: h.phase || 0
    };
  }

  function loadLevel(def) {
    level = {
      name: def.name,
      par: def.par || 3,
      start: def.start,
      exit: def.exit,
      walls: def.walls,
      cores: def.cores,
      switches: def.switches,
      hints: def.hints,
      gates: def.gates.map((g) => ({
        id: g.id, x: g.x, y: g.y, w: g.w, h: g.h,
        mode: g.mode || 'any',
        swIdx: g.switches
          .map((id) => def.switches.findIndex((s) => s.id === id))
          .filter((i) => i >= 0)
      })),
      hazards: (def.hazards || []).map(buildHazard)
    };
    nC = level.cores.length;
    nS = level.switches.length;
    nG = level.gates.length;
    nH = level.hazards.length;
    coreTaken = new Uint8Array(nC);
    swActive = new Uint8Array(nS);
    swGlow = new Float32Array(nS);
    swRipple = new Float32Array(nS);
    gateOpen = new Float32Array(nG);
    gateTarget = new Uint8Array(nG);
    gateEase = new Float32Array(nG);
    gatePulse = new Float32Array(nG);
    hzX = new Float32Array(nH);
    hzY = new Float32Array(nH);
    hzEx = new Float32Array(nH);
    hzEy = new Float32Array(nH);
    hzA = new Float32Array(nH);
    pointer.x = level.start.x;
    pointer.y = level.start.y;
    bgDirty = true;
    buildHud();
  }

  function resetLoopState() {
    coreTaken.fill(0);
    coresCollected = 0;
    exitUnlocked = false;
    game.exitUnlockAnim = 0;
    swActive.fill(0);
    swGlow.fill(0);
    swRipple.fill(0);
    gateOpen.fill(0);
    gateTarget.fill(0);
    gateEase.fill(0);
    gatePulse.fill(0);
  }

  function showScreen(name) {
    menuScreen.classList.toggle('active', name === 'menu');
    levelsScreen.classList.toggle('active', name === 'levels');
    gameScreen.classList.toggle('active', name === 'game');
    if (name === 'game') resize();
  }

  function resetLoop() {
    const p = game.player;
    p.x = level.start.x; p.y = level.start.y; p.vx = 0; p.vy = 0;
    clearPointer();
    game.frame = 0;
    game.intro = INTRO_FRAMES;
    lastTickSec = 4;
    game.spawnAnim = SPAWN_ANIM_FRAMES;
    resetLoopState();
    updateHazards(0);
    ring(p.x, p.y, PLAYER_COLOR, R * 3.4, 24);
    if (game.echoes.length > 0) sfxEchoSpawn();
  }

  function startNewGame() {
    game.echoes = [];
    game.loop = 1;
    game.flash = 0;
    game.hurt = 0;
    game.shake = 0;
    game.winDelay = 0;
    game.dead = 0;
    game.pending = null;
    game.deaths = 0;
    keys.clear();
    clearPointer();
    clearEffects();
    resetLoop();
  }

  /* ================= SCREEN FLOW ================= */
  function hideOverlays() {
    pauseOverlay.classList.add('hidden');
    winOverlay.classList.add('hidden');
    $('btn-pause').textContent = 'Pause';
  }

  function startLevel(i) {
    initAudio();
    levelIndex = i;
    loadLevel(LEVELS[i]);
    startNewGame();
    game.state = 'playing';
    hideOverlays();
    showScreen('game');
  }

  function restartLevel() {
    startNewGame();
    game.state = 'playing';
    hideOverlays();
  }

  function nextLevel() {
    if (levelIndex < LEVELS.length - 1) startLevel(levelIndex + 1);
  }

  function setPaused(p) {
    if (game.state !== 'playing' && game.state !== 'paused') return;
    game.state = p ? 'paused' : 'playing';
    if (p) {
      keys.clear();
      clearPointer();
    }
    pauseOverlay.classList.toggle('hidden', !p);
    $('btn-pause').textContent = p ? 'Resume' : 'Pause';
  }

  function goMenu() {
    game.state = 'menu';
    keys.clear();
    clearPointer();
    hideOverlays();
    showScreen('menu');
  }

  function goLevels() {
    game.state = 'menu';
    keys.clear();
    clearPointer();
    hideOverlays();
    buildLevelGrid();
    showScreen('levels');
  }

  function buildLevelGrid() {
    levelGrid.textContent = '';
    let clearedCount = 0;
    let totalStars = 0;
    LEVELS.forEach((lv, i) => {
      const rec = save.progress[String(i)];
      if (rec && rec.completed) {
        clearedCount++;
        totalStars += rec.bestStars;
      }
      const b = document.createElement('button');
      b.className = rec && rec.completed ? 'level-card cleared' : 'level-card';
      const n = document.createElement('span');
      n.className = 'lc-num';
      n.textContent = String(i + 1);
      const t = document.createElement('span');
      t.className = 'lc-name';
      t.textContent = lv.name;
      const st = document.createElement('span');
      if (rec && rec.completed) {
        st.className = 'lc-stars';
        st.textContent = '\u2605'.repeat(rec.bestStars) + '\u2606'.repeat(3 - rec.bestStars);
      } else {
        st.className = 'lc-stars empty';
        st.textContent = '\u2606\u2606\u2606';
      }
      const p = document.createElement('span');
      p.className = 'lc-par';
      p.textContent = rec && rec.completed
        ? 'Best ' + rec.bestLoops + ' \u00B7 Par ' + lv.par
        : 'Par ' + lv.par;
      b.appendChild(n);
      b.appendChild(t);
      b.appendChild(st);
      b.appendChild(p);
      b.addEventListener('click', () => { initAudio(); sfxUiClick(); startLevel(i); });
      levelGrid.appendChild(b);
    });
    if (levelsProgress) {
      levelsProgress.textContent = clearedCount + ' / ' + LEVELS.length + ' Chambers Cleared \u00B7 ' +
        totalStars + ' / ' + (LEVELS.length * 3) + ' \u2605';
    }
  }

  /* ================= PARTICLE + RING POOLS ================= */
  const MAXP = 600;
  const parts = [];
  for (let i = 0; i < MAXP; i++) {
    parts.push({ on: 0, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff' });
  }
  let pIdx = 0;

  function spawn(x, y, vx, vy, life, size, color) {
    const q = parts[pIdx];
    pIdx = (pIdx + 1) % MAXP;
    q.on = 1; q.x = x; q.y = y; q.vx = vx; q.vy = vy;
    q.life = life; q.max = life; q.size = size; q.color = color;
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = (0.3 + Math.random()) * speed;
      spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 36 + Math.random() * 24, 2 + Math.random() * 2.5, color);
    }
  }

  const MAXR = 32;
  const rings = [];
  for (let i = 0; i < MAXR; i++) {
    rings.push({ on: 0, x: 0, y: 0, t: 0, dur: 30, max: 40, color: '#fff' });
  }
  let rIdx = 0;

  function ring(x, y, color, max, dur) {
    const q = rings[rIdx];
    rIdx = (rIdx + 1) % MAXR;
    q.on = 1; q.x = x; q.y = y; q.t = 0; q.dur = dur || 30; q.max = max; q.color = color;
  }

  function clearEffects() {
    for (let i = 0; i < MAXP; i++) parts[i].on = 0;
    for (let i = 0; i < MAXR; i++) rings[i].on = 0;
  }

  function updateParticles() {
    for (let i = 0; i < MAXP; i++) {
      const q = parts[i];
      if (!q.on) continue;
      q.x += q.vx; q.y += q.vy;
      q.vx *= 0.96; q.vy *= 0.96;
      if (--q.life <= 0) q.on = 0;
    }
    for (let i = 0; i < MAXR; i++) {
      const q = rings[i];
      if (!q.on) continue;
      if (++q.t >= q.dur) q.on = 0;
    }
  }

  /* ================= AUDIO (Web Audio, synthesized) ================= */
  const audio = { ctx: null, master: null, muted: false, volume: 0.35 };

  function syncSoundButton() {
    if (btnSound) {
      btnSound.textContent = audio.muted ? 'Sound: OFF' : 'Sound: ON';
      btnSound.classList.toggle('muted', audio.muted);
      btnSound.setAttribute('aria-pressed', audio.muted ? 'false' : 'true');
    }
    if (setSoundBtn) {
      setSoundBtn.textContent = audio.muted ? 'OFF' : 'ON';
      setSoundBtn.classList.toggle('on', !audio.muted);
      setSoundBtn.setAttribute('aria-pressed', audio.muted ? 'false' : 'true');
    }
  }

  function applyMasterGain() {
    if (audio.ctx && audio.master) {
      const now = audio.ctx.currentTime;
      const g = audio.master.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(audio.muted ? 0 : audio.volume, now + 0.04);
    }
  }

  function initAudio() {
    if (audio.muted) return null;
    try {
      if (!audio.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audio.ctx = new AC();
        audio.master = audio.ctx.createGain();
        audio.master.gain.value = audio.muted ? 0 : audio.volume;
        audio.master.connect(audio.ctx.destination);
      }
      if (audio.ctx.state === 'suspended') {
        return audio.ctx.resume().catch(() => {});
      }
    } catch (_) { /* audio unavailable: game still works */ }
    return null;
  }

  function setMuted(m, persist) {
    audio.muted = Boolean(m);
    save.settings.muted = audio.muted;
    syncSoundButton();
    const res = !audio.muted ? initAudio() : null;
    applyMasterGain();
    if (persist !== false) writeSave();
    return res;
  }

  function setVolume(v) {
    audio.volume = clamp(v, 0, 1);
    save.settings.volume = audio.volume;
    if (audio.volume > 0 && audio.muted) setMuted(false, false);
    applyMasterGain();
    writeSave();
  }

  function toggleMute() {
    const res = setMuted(!audio.muted, true);
    if (!audio.muted) {
      if (res && audio.ctx && audio.ctx.state === 'suspended') {
        res.then(() => { if (!audio.muted) sfxUiClick(); });
      } else {
        sfxUiClick();
      }
    }
  }

  function tone(freq, dur, type, vol, endFreq, delay) {
    if (audio.muted) return;
    const a = audio.ctx;
    if (!a || a.state !== 'running') return;
    const t0 = a.currentTime + (delay || 0);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audio.master);
    o.onended = () => {
      try { o.disconnect(); } catch (_) {}
      try { g.disconnect(); } catch (_) {}
    };
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function sfxSwitch(on) {
    if (on) {
      tone(330, 0.12, 'sine', 0.5, 660);
      tone(660, 0.16, 'triangle', 0.3, 990, 0.07);
    } else {
      tone(520, 0.16, 'sine', 0.28, 250);
    }
  }
  function sfxGate(open) {
    if (open) {
      tone(180, 0.36, 'sawtooth', 0.1, 520);
      tone(520, 0.22, 'sine', 0.14, 780, 0.1);
    } else {
      tone(520, 0.3, 'sawtooth', 0.1, 150);
    }
  }
  function sfxCore(n) {
    const f = 520 * Math.pow(1.122, n);
    tone(f, 0.18, 'sine', 0.45, f * 1.5);
    tone(f * 2, 0.12, 'triangle', 0.18, f * 2, 0.05);
  }
  function sfxLoop() { tone(320, 0.28, 'sine', 0.22, 160); }
  function sfxDeath() {
    tone(260, 0.5, 'sawtooth', 0.28, 45);
    tone(130, 0.45, 'square', 0.16, 40, 0.04);
    tone(900, 0.12, 'triangle', 0.2, 200);
  }
  function sfxWin() {
    tone(523, 0.18, 'sine', 0.4, 523);
    tone(659, 0.18, 'sine', 0.4, 659, 0.12);
    tone(784, 0.18, 'sine', 0.4, 784, 0.24);
    tone(1047, 0.5, 'triangle', 0.4, 1047, 0.36);
  }
  function sfxTick(sec) {
    const f = sec === 1 ? 880 : sec === 2 ? 740 : 640;
    tone(f, 0.06, 'sine', 0.16, f * 0.85);
  }
  function sfxExitUnlock() {
    tone(587, 0.16, 'sine', 0.28, 587, 0.08);
    tone(880, 0.22, 'triangle', 0.26, 880, 0.16);
    tone(1175, 0.34, 'sine', 0.24, 1175, 0.24);
  }
  function sfxUiClick() {
    tone(540, 0.055, 'sine', 0.14, 720);
  }
  function sfxEchoSpawn() {
    tone(440, 0.18, 'sine', 0.12, 660, 0.12);
    tone(660, 0.22, 'triangle', 0.09, 990, 0.17);
  }

  /* ================= LOOP LOGIC ================= */
  function commitEcho(e) {
    game.echoes.push(e);
    if (game.echoes.length > MAX_ECHOES) game.echoes.shift();
  }

  function endLoop() {
    const len = game.frame;
    commitEcho({
      data: game.rec.slice(0, len * 2),            // copy of REAL recorded positions
      len,
      color: ECHO_COLORS[(game.loop - 1) % ECHO_COLORS.length],
      died: false
    });

    burst(game.player.x, game.player.y, PLAYER_COLOR, 30, 4);
    ring(game.player.x, game.player.y, PLAYER_COLOR, 60, 30);
    sfxLoop();
    game.loop++;
    game.flash = 1;
    resetLoop();
  }

  function skipLoop() {
    if (game.state !== 'playing' || game.dead > 0 || game.intro > 0) return;
    if (game.frame < MIN_SKIP_FRAMES) return;
    endLoop();
  }

  function killPlayer(f) {
    const p = game.player;
    game.deaths++;
    game.frame = f + 1;
    game.dead = DEATH_FRAMES;
    game.pending = {
      data: game.rec.slice(0, (f + 1) * 2),        // run up to and including the fatal frame
      len: f + 1,
      color: ECHO_COLORS[(game.loop - 1) % ECHO_COLORS.length],
      died: true
    };
    burst(p.x, p.y, PLAYER_COLOR, 34, 4.5);
    burst(p.x, p.y, HAZ, 26, 3.6);
    ring(p.x, p.y, PLAYER_COLOR, 70, 34);
    ring(p.x, p.y, HAZ, 100, 40);
    game.shake = 1;
    game.hurt = 1;
    sfxDeath();
  }

  function finishDeath() {
    if (game.pending) commitEcho(game.pending);
    game.pending = null;
    game.loop++;
    game.flash = 1;
    resetLoop();
  }

  /* ================= COLLISION (walls + gates) ================= */
  function resolveRect(p, rx, ry, rw, rh) {
    const cx = clamp(p.x, rx, rx + rw);
    const cy = clamp(p.y, ry, ry + rh);
    const dx = p.x - cx, dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const k = (R - d) / d;
      p.x += dx * k;
      p.y += dy * k;
    } else {
      // centre inside the rect: push out along the shallowest axis
      const l = p.x - rx, r = rx + rw - p.x, t = p.y - ry, b = ry + rh - p.y;
      const m = Math.min(l, r, t, b);
      if (m === l) p.x = rx - R;
      else if (m === r) p.x = rx + rw + R;
      else if (m === t) p.y = ry - R;
      else p.y = ry + rh + R;
    }
  }

  function collideWorld(p) {
    const walls = level.walls;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      resolveRect(p, w.x, w.y, w.w, w.h);
    }
    for (let i = 0; i < nG; i++) {
      const g = level.gates[i];
      const ph = g.h * 0.5 * (1 - gateEase[i]);      // each panel retracts toward its end
      if (ph > 0.05) {
        resolveRect(p, g.x, g.y, g.w, ph);
        resolveRect(p, g.x, g.y + g.h - ph, g.w, ph);
      }
    }
  }

  function playerNearGate(g) {
    const p = game.player;
    return p.x > g.x - R && p.x < g.x + g.w + R && p.y > g.y - R && p.y < g.y + g.h + R;
  }

  /* ================= HAZARDS ================= */
  // Positions are computed purely from the frame number (deterministic, no state).
  function updateHazards(f) {
    for (let i = 0; i < nH; i++) {
      const h = level.hazards[i];
      if (h.type === 'drone') {
        let d = ((f + h.phase) * h.speed) % h.cycle;
        if (!h.closed && d > h.total) d = h.cycle - d;
        const segs = h.segs, pts = h.path, n = segs.length;
        let k = 0;
        while (k < n - 1 && d > segs[k]) { d -= segs[k]; k++; }
        const a = pts[k], b = pts[(k + 1) % pts.length];
        const u = segs[k] > 0 ? Math.min(1, d / segs[k]) : 0;
        hzX[i] = a.x + (b.x - a.x) * u;
        hzY[i] = a.y + (b.y - a.y) * u;
      } else {
        const ang = h.angle + (f + h.phase) * h.speed;
        hzA[i] = ang;
        hzX[i] = h.x;
        hzY[i] = h.y;
        hzEx[i] = h.x + Math.cos(ang) * h.len;
        hzEy[i] = h.y + Math.sin(ang) * h.len;
      }
    }
  }

  // returns the index of the hazard touching the point (px, py), or -1
  function hazardHit(px, py) {
    for (let i = 0; i < nH; i++) {
      const h = level.hazards[i];
      if (h.type === 'drone') {
        const dx = px - hzX[i], dy = py - hzY[i];
        const lim = R + h.r - HIT_FORGIVE;
        if (dx * dx + dy * dy < lim * lim) return i;
      } else {
        let dx = px - h.x, dy = py - h.y;
        if (dx * dx + dy * dy < HUB_LIM2) return i;
        const sx = hzEx[i] - h.x, sy = hzEy[i] - h.y;
        let u = (dx * sx + dy * sy) / (h.len * h.len);
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        dx = px - (h.x + sx * u);
        dy = py - (h.y + sy * u);
        if (dx * dx + dy * dy < BEAM_LIM2) return i;
      }
    }
    return -1;
  }

  // echoes that died replay a small burst at their final position
  function echoDeathFx(f) {
    const echoes = game.echoes;
    for (let k = 0; k < echoes.length; k++) {
      const e = echoes[k];
      if (e.died && e.len - 1 === f) {
        const x = e.data[f * 2], y = e.data[f * 2 + 1];
        burst(x, y, e.color, 14, 2.6);
        ring(x, y, e.color, 38, 24);
      }
    }
  }

  /* ================= SWITCHES / GATES / CORES ================= */
  function updateSwitches(f) {
    const p = game.player;
    const echoes = game.echoes;
    const ne = echoes.length;
    for (let i = 0; i < nS; i++) {
      const s = level.switches[i];
      const r2 = s.r * s.r;
      let on = false;
      let dx = p.x - s.x, dy = p.y - s.y;
      if (dx * dx + dy * dy <= r2) {
        on = true;
      } else {
        for (let k = 0; k < ne; k++) {
          const e = echoes[k];
          if (f >= e.len) continue;                  // finished echoes are inactive
          dx = e.data[f * 2] - s.x;
          dy = e.data[f * 2 + 1] - s.y;
          if (dx * dx + dy * dy <= r2) { on = true; break; }
        }
      }
      const v = on ? 1 : 0;
      if (v !== swActive[i]) {
        swActive[i] = v;
        swRipple[i] = 1;
        sfxSwitch(on);
        if (on) {
          burst(s.x, s.y, '#c9a6ff', 12, 2.6);
          ring(s.x, s.y, '#c9a6ff', s.r * 2.2, 28);
        }
      }
      swGlow[i] += (v - swGlow[i]) * 0.14;
    }
  }

  function updateGates() {
    for (let i = 0; i < nG; i++) {
      const g = level.gates[i];
      const idx = g.swIdx;
      let t = 0;
      if (idx.length) {
        if (g.mode === 'all') {
          t = 1;
          for (let k = 0; k < idx.length; k++) if (!swActive[idx[k]]) { t = 0; break; }
        } else {
          for (let k = 0; k < idx.length; k++) if (swActive[idx[k]]) { t = 1; break; }
        }
      }
      const blocked = !t && gateOpen[i] > 0 && playerNearGate(g);
      const effTarget = blocked ? 1 : t;
      if (effTarget !== gateTarget[i]) {
        gateTarget[i] = effTarget;
        gatePulse[i] = 1;
        sfxGate(effTarget === 1);
        const cx = g.x + g.w / 2;
        for (let n = 0; n < 12; n++) {
          spawn(cx, g.y + Math.random() * g.h, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4,
            30 + Math.random() * 20, 2 + Math.random() * 2, effTarget ? CYAN : PINK);
        }
      }
      if (t) {
        if (gateOpen[i] < 1) gateOpen[i] = Math.min(1, gateOpen[i] + GATE_RATE);
      } else if (gateOpen[i] > 0 && !blocked) {
        // a gate never closes on top of the player
        gateOpen[i] = Math.max(0, gateOpen[i] - GATE_RATE);
      }
      const o = gateOpen[i];
      gateEase[i] = o * o * (3 - 2 * o);
    }
  }

  function takeCore(i, by) {
    coreTaken[i] = 1;
    coresCollected++;
    const c = level.cores[i];
    const tint = by >= 0 ? game.echoes[by].color : PLAYER_COLOR;
    burst(c.x, c.y, CYAN, 16, 3.4);
    burst(c.x, c.y, tint, 6, 2.2);
    ring(c.x, c.y, CYAN, 48, 28);
    ring(c.x, c.y, '#ffffff', 28, 18);
    sfxCore(coresCollected - 1);
    if (!exitUnlocked && coresCollected >= nC) {
      exitUnlocked = true;
      game.exitUnlockAnim = EXIT_UNLOCK_FRAMES;
      ring(level.exit.x, level.exit.y, MINT, level.exit.r * 2.4, 34);
      sfxExitUnlock();
    }
  }

  function collectCores(f) {
    const p = game.player;
    const echoes = game.echoes;
    const ne = echoes.length;
    const pr2 = CORE_PICK * CORE_PICK;
    for (let i = 0; i < nC; i++) {
      if (coreTaken[i]) continue;                    // no duplicate collection
      const c = level.cores[i];
      let dx = p.x - c.x, dy = p.y - c.y;
      if (dx * dx + dy * dy <= pr2) { takeCore(i, -2); continue; }
      for (let k = 0; k < ne; k++) {
        const e = echoes[k];
        if (f >= e.len) continue;
        dx = e.data[f * 2] - c.x;
        dy = e.data[f * 2 + 1] - c.y;
        if (dx * dx + dy * dy <= pr2) { takeCore(i, k); break; }
      }
    }
  }

  function checkWin() {
    if (coresCollected < nC) return false;
    const e = level.exit, p = game.player;
    const dx = p.x - e.x, dy = p.y - e.y;
    const lim = e.r - 6;
    if (dx * dx + dy * dy > lim * lim) return false;
    game.state = 'won';
    game.winDelay = 55;
    game.flash = 1;
    burst(e.x, e.y, MINT, 40, 5);
    burst(e.x, e.y, CYAN, 30, 4);
    ring(e.x, e.y, MINT, 120, 50);
    ring(e.x, e.y, CYAN, 80, 40);
    sfxWin();

    const loops = game.loop, ec = game.echoes.length, d = game.deaths, par = level.par;
    const stars = loops <= par ? 3 : loops <= par + 1 ? 2 : 1;
    const isNewBest = recordLevelClear(levelIndex, stars, loops, d);
    const last = levelIndex >= LEVELS.length - 1;
    winTitle.textContent = last ? 'All Chambers Cleared' : 'Chamber Cleared';
    winStars.textContent = '\u2605'.repeat(stars) + '\u2606'.repeat(3 - stars);
    if (winBest) winBest.classList.toggle('hidden', !isNewBest);
    winStats.textContent = 'Solved in ' + loops + (loops === 1 ? ' loop' : ' loops') +
      ' (par ' + par + ') with ' + ec + (ec === 1 ? ' echo' : ' echoes') +
      ' and ' + d + (d === 1 ? ' death.' : ' deaths.');
    btnNext.classList.toggle('hidden', last);
    return true;
  }

  /* ================= SIMULATION (fixed 60 Hz) ================= */
  function stepFx() {
    updateParticles();
    game.flash *= 0.9;
    game.hurt *= 0.9;
    game.shake *= 0.86;
    for (let i = 0; i < nS; i++) swRipple[i] *= 0.93;
    for (let i = 0; i < nG; i++) gatePulse[i] *= 0.92;
    if (game.exitUnlockAnim > 0) game.exitUnlockAnim--;
    if (game.spawnAnim > 0) game.spawnAnim--;
    if (game.state === 'won' && game.winDelay > 0) {
      if (--game.winDelay === 0) winOverlay.classList.remove('hidden');
    }
  }

  function step() {
    stepFx();

    // death freeze-frame: the world holds still, then the next loop begins
    if (game.dead > 0) {
      if (--game.dead === 0) finishDeath();
      return;
    }
    if (game.intro > 0) { game.intro--; return; }

    const p = game.player;

    // --- desired velocity from input ---
    const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
               (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) -
               (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    let tvx = 0, tvy = 0;

    if (kx || ky) {
      clearPointer();
      const l = Math.hypot(kx, ky);
      tvx = (kx / l) * SPEED;
      tvy = (ky / l) * SPEED;
    } else if (pointer.active) {
      const dx = pointer.x - p.x, dy = pointer.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        const s = Math.min(SPEED, d);
        tvx = (dx / d) * s;
        tvy = (dy / d) * s;
      }
    }

    p.vx += (tvx - p.vx) * SMOOTH;
    p.vy += (tvy - p.vy) * SMOOTH;
    p.x += p.vx;
    p.y += p.vy;
    collideWorld(p);
    // fround so the live position equals what the Float32 recording stores
    p.x = Math.fround(clamp(p.x, AX0, AX1));
    p.y = Math.fround(clamp(p.y, AY0, AY1));

    // --- record the actual position for this frame ---
    const f = game.frame;
    game.rec[f * 2] = p.x;
    game.rec[f * 2 + 1] = p.y;

    // --- world update for frame f (hazards depend only on f) ---
    updateHazards(f);

    // --- interactions use the real positions of player AND echoes at frame f ---
    updateSwitches(f);
    updateGates();
    collectCores(f);
    echoDeathFx(f);

    // --- hazards kill the player only (echoes are immune); short spawn grace ---
    if (f >= GRACE_FRAMES && hazardHit(p.x, p.y) >= 0) {
      killPlayer(f);
      return;
    }

    game.frame = f + 1;

    // subtle countdown ticks at 3, 2, 1 seconds remaining (once per threshold)
    const remSec = Math.ceil((LOOP_FRAMES - game.frame) / FPS);
    if (remSec >= 1 && remSec <= 3 && remSec < lastTickSec) {
      lastTickSec = remSec;
      sfxTick(remSec);
    }

    // movement sparks
    if (Math.hypot(p.vx, p.vy) > 1 && (game.frame & 1) === 0) {
      spawn(p.x, p.y, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8,
        28, 2 + Math.random() * 2, PLAYER_COLOR);
    }

    // ambient core sparkles
    for (let i = 0; i < nC; i++) {
      if (!coreTaken[i] && Math.random() < 0.03) {
        const c = level.cores[i];
        const a = Math.random() * TAU;
        spawn(c.x + Math.cos(a) * 16, c.y + Math.sin(a) * 16, 0, -0.35, 34, 1.5, CYAN);
      }
    }

    if (checkWin()) return;
    if (game.frame >= LOOP_FRAMES) endLoop();
  }

  /* ================= SPRITES (pre-rendered glows) ================= */
  const SPR = 160;
  const orbSprites = {};
  const glowSprites = {};

  function hexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function makeGlow(color) {
    const c = document.createElement('canvas');
    c.width = c.height = SPR;
    const g = c.getContext('2d');
    const m = SPR / 2;
    const rgb = hexRgb(color);
    const gr = g.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.9)');
    gr.addColorStop(0.35, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.35)');
    gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, SPR, SPR);
    return c;
  }

  function makeOrb(color) {
    const c = makeGlow(color);
    const g = c.getContext('2d');
    const m = SPR / 2, br = SPR * 0.2;
    g.fillStyle = color;
    g.beginPath(); g.arc(m, m, br, 0, TAU); g.fill();
    const hl = g.createRadialGradient(m - br * 0.3, m - br * 0.3, 1, m, m, br);
    hl.addColorStop(0, 'rgba(255,255,255,0.95)');
    hl.addColorStop(0.5, 'rgba(255,255,255,0.15)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl;
    g.beginPath(); g.arc(m, m, br, 0, TAU); g.fill();
    return c;
  }

  // orb body radius r, halo reaches 2.5 * r
  function drawOrb(x, y, r, color, alpha) {
    const s = orbSprites[color] || (orbSprites[color] = makeOrb(color));
    const d = 5 * r;
    ctx.globalAlpha = alpha;
    ctx.drawImage(s, x - d / 2, y - d / 2, d, d);
    ctx.globalAlpha = 1;
  }

  // soft halo only, r = full halo radius
  function drawGlow(x, y, r, color, alpha) {
    const s = glowSprites[color] || (glowSprites[color] = makeGlow(color));
    ctx.globalAlpha = alpha;
    ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  /* ================= RENDERING ================= */
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // static layer: background, grid, hazard tracks, arena border, walls
  function renderBackground() {
    if (!canvas.width || !level) return;
    if (!bgCanvas) bgCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    const b = bgCanvas.getContext('2d');
    b.setTransform(scale, 0, 0, scale, 0, 0);

    const bg = b.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.72);
    bg.addColorStop(0, '#0e1a40');
    bg.addColorStop(1, '#050a1c');
    b.fillStyle = bg;
    b.fillRect(0, 0, W, H);

    b.save();
    roundRectPath(b, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 16);
    b.clip();
    b.strokeStyle = 'rgba(34,230,255,0.07)';
    b.lineWidth = 1;
    b.beginPath();
    for (let x = ARENA.x; x <= ARENA.x + ARENA.w; x += 40) {
      b.moveTo(x, ARENA.y); b.lineTo(x, ARENA.y + ARENA.h);
    }
    for (let y = ARENA.y; y <= ARENA.y + ARENA.h; y += 40) {
      b.moveTo(ARENA.x, y); b.lineTo(ARENA.x + ARENA.w, y);
    }
    b.stroke();
    b.restore();

    // hazard tracks (drone routes, laser sweep zones)
    b.save();
    b.strokeStyle = 'rgba(255,90,74,0.2)';
    b.fillStyle = 'rgba(255,90,74,0.35)';
    b.lineWidth = 2;
    for (let i = 0; i < level.hazards.length; i++) {
      const h = level.hazards[i];
      b.setLineDash([4, 8]);
      b.beginPath();
      if (h.type === 'drone') {
        b.moveTo(h.path[0].x, h.path[0].y);
        for (let k = 1; k < h.path.length; k++) b.lineTo(h.path[k].x, h.path[k].y);
        if (h.closed) b.closePath();
        b.stroke();
        if (!h.closed) {
          b.setLineDash([]);
          const a = h.path[0], z = h.path[h.path.length - 1];
          b.beginPath(); b.arc(a.x, a.y, 4, 0, TAU); b.fill();
          b.beginPath(); b.arc(z.x, z.y, 4, 0, TAU); b.fill();
        }
      } else {
        b.arc(h.x, h.y, h.len, 0, TAU);
        b.stroke();
      }
    }
    b.restore();

    // walls
    b.save();
    b.shadowColor = 'rgba(124,140,255,0.9)';
    b.shadowBlur = 12;
    b.fillStyle = '#0d1838';
    b.strokeStyle = 'rgba(130,150,255,0.85)';
    b.lineWidth = 2;
    for (let i = 0; i < level.walls.length; i++) {
      const w = level.walls[i];
      roundRectPath(b, w.x, w.y, w.w, w.h, 4);
      b.fill();
      b.stroke();
    }
    b.restore();

    // arena border
    b.save();
    b.shadowColor = CYAN;
    b.shadowBlur = 18;
    b.strokeStyle = 'rgba(34,230,255,0.75)';
    b.lineWidth = 2;
    roundRectPath(b, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 16);
    b.stroke();
    b.restore();

    bgDirty = false;
  }

  function drawTrail(data, cur, color, n, baseAlpha) {
    if (cur < 1) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    const first = Math.max(1, cur - n + 1);
    for (let i = first; i <= cur; i++) {
      const a = (i - (cur - n)) / n;
      ctx.globalAlpha = a * baseAlpha;
      ctx.lineWidth = R * 1.1 * a;
      ctx.beginPath();
      ctx.moveTo(data[(i - 1) * 2], data[(i - 1) * 2 + 1]);
      ctx.lineTo(data[i * 2], data[i * 2 + 1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLinks(t) {
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 9]);
    ctx.lineDashOffset = -t * 14;
    for (let i = 0; i < nG; i++) {
      const g = level.gates[i];
      const gx = g.x + g.w / 2, gy = g.y + g.h / 2;
      for (let k = 0; k < g.swIdx.length; k++) {
        const s = level.switches[g.swIdx[k]];
        ctx.strokeStyle = swActive[g.swIdx[k]] ? 'rgba(190,150,255,0.55)' : 'rgba(155,92,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(gx, gy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawExit(t) {
    const e = level.exit;
    const open = coresCollected >= nC;
    const ua = game.exitUnlockAnim > 0 ? Math.sin((1 - game.exitUnlockAnim / EXIT_UNLOCK_FRAMES) * Math.PI) : 0;
    const sc = 1 + 0.22 * ua;
    ctx.save();
    if (open) drawGlow(e.x, e.y, e.r * (2.2 + 0.5 * ua) + 5 * Math.sin(t * 4), MINT, Math.min(0.9, 0.5 + 0.35 * ua));
    else drawGlow(e.x, e.y, e.r * 1.8, VIOLET, 0.14);
    ctx.translate(e.x, e.y);
    if (ua > 0) ctx.scale(sc, sc);
    ctx.globalAlpha = open ? 1 : 0.5;
    ctx.strokeStyle = open ? MINT : '#6a7aa8';
    ctx.lineWidth = 3;
    ctx.save();
    ctx.rotate(t * 0.6);
    ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(-t * 0.9);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.arc(0, 0, e.r * 0.66, 0, TAU); ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = open ? '#d9ffe9' : '#8fa3c7';
    ctx.font = FONT_EXIT;
    ctx.fillText('EXIT', 0, 0);
    ctx.restore();
  }

  function drawGate(i, t) {
    const g = level.gates[i];
    const e = gateEase[i];
    const cx = g.x + g.w / 2;
    const ph = g.h * 0.5 * (1 - e);
    const col = e > 0.5 ? CYAN : PINK;

    if (gatePulse[i] > 0.03) drawGlow(cx, g.y + g.h / 2, 70 + 20 * gatePulse[i], col, gatePulse[i] * 0.7);

    ctx.save();
    // panels
    if (ph > 0.5) {
      // soft outer glow (replaces shadowBlur)
      ctx.strokeStyle = 'rgba(255,79,163,0.22)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.rect(g.x, g.y, g.w, ph); ctx.stroke();
      ctx.beginPath(); ctx.rect(g.x, g.y + g.h - ph, g.w, ph); ctx.stroke();
      // crisp panel body
      ctx.fillStyle = 'rgba(255,79,163,0.22)';
      ctx.strokeStyle = 'rgba(255,79,163,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(g.x, g.y, g.w, ph); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(g.x, g.y + g.h - ph, g.w, ph); ctx.fill(); ctx.stroke();
      // flowing energy line down the panel centre
      ctx.strokeStyle = 'rgba(255,200,230,0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -t * 40;
      ctx.beginPath(); ctx.moveTo(cx, g.y + 2); ctx.lineTo(cx, g.y + ph - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, g.y + g.h - ph + 2); ctx.lineTo(cx, g.y + g.h - 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // emitter posts at both ends
    drawGlow(cx, g.y, 18, col, 0.8);
    drawGlow(cx, g.y + g.h, 18, col, 0.8);
    ctx.fillStyle = e > 0.5 ? '#c6f8ff' : '#ffd0e6';
    ctx.beginPath(); ctx.arc(cx, g.y, 4.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, g.y + g.h, 4.5, 0, TAU); ctx.fill();

    // label
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = FONT_TAG;
    ctx.fillStyle = e > 0.5 ? 'rgba(198,248,255,0.85)' : 'rgba(255,170,210,0.85)';
    ctx.fillText(g.id, cx, g.y - 12);
    ctx.restore();
  }

  function drawSwitch(i, t) {
    const s = level.switches[i];
    const gl = swGlow[i];
    ctx.save();
    if (gl > 0.02) drawGlow(s.x, s.y, s.r * (2.6 + 0.25 * Math.sin(t * 6)), '#b58cff', gl * 0.85);

    // outer segmented ring
    ctx.lineWidth = 3;
    ctx.strokeStyle = gl > 0.5 ? '#e2d0ff' : 'rgba(155,92,255,0.6)';
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = gl > 0.5 ? -t * 30 : 0;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);

    // inner pad
    ctx.fillStyle = 'rgba(10,18,48,0.9)';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.78, 0, TAU); ctx.fill();
    if (gl > 0.02) {
      ctx.globalAlpha = gl * 0.75;
      ctx.fillStyle = VIOLET;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.78, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // centre diamond
    ctx.fillStyle = gl > 0.5 ? '#ffffff' : 'rgba(155,92,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 7);
    ctx.lineTo(s.x + 7, s.y);
    ctx.lineTo(s.x, s.y + 7);
    ctx.lineTo(s.x - 7, s.y);
    ctx.closePath();
    ctx.fill();

    // activation ripple
    if (swRipple[i] > 0.03) {
      ctx.globalAlpha = swRipple[i];
      ctx.strokeStyle = '#d9c2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (1 + (1 - swRipple[i]) * 1.4), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.textAlign = 'center';
    ctx.font = FONT_TAG;
    ctx.fillStyle = 'rgba(200,175,255,0.85)';
    ctx.fillText(s.id, s.x, s.y + s.r + 16);
    ctx.restore();
  }

  function drawCores(t) {
    for (let i = 0; i < nC; i++) {
      const c = level.cores[i];
      if (coreTaken[i]) {
        // faint marker where the core was
        ctx.save();
        ctx.globalAlpha = 0.14;
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.arc(c.x, c.y, CORE_R + 3, 0, TAU); ctx.stroke();
        ctx.restore();
        continue;
      }
      const pulse = 1 + 0.14 * Math.sin(t * 4 + i * 1.3);
      drawGlow(c.x, c.y, CORE_R * 3.4 * pulse, CYAN, 0.5);
      drawOrb(c.x, c.y, CORE_R * pulse, '#7ef3ff', 1);

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(t * 0.8 + i);
      ctx.strokeStyle = 'rgba(126,243,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        const px = Math.cos(a) * (CORE_R + 6), py = Math.sin(a) * (CORE_R + 6);
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // orbiting satellites
      ctx.fillStyle = 'rgba(190,250,255,0.9)';
      for (let k = 0; k < 3; k++) {
        const a = t * 2 + i + (k / 3) * TAU;
        ctx.beginPath();
        ctx.arc(c.x + Math.cos(a) * 19, c.y + Math.sin(a) * 19, 1.8, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawDrone(i, t) {
    const h = level.hazards[i];
    const x = hzX[i], y = hzY[i], r = h.r;
    drawGlow(x, y, r * 3.4, HAZ, 0.55);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 2.6 + i);
    ctx.fillStyle = HAZ;
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      const rr = (k & 1) ? r - 2 : r + 6;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#1a0a10';
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd9d0';
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 9 + i);
    ctx.beginPath(); ctx.arc(x, y, r * 0.28, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawLaser(i, t) {
    const h = level.hazards[i];
    const x = h.x, y = h.y, ex = hzEx[i], ey = hzEy[i];
    const fl = 0.85 + 0.15 * Math.sin(t * 28 + i);
    drawGlow(x, y, HUB_R * 4, HAZ, 0.5);
    drawGlow(ex, ey, 26, HAZ, 0.5 * fl);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,90,74,0.22)';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,120,100,' + fl + ')';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#fff0ea';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    // emitter hub
    ctx.fillStyle = '#1a0a10';
    ctx.strokeStyle = HAZ;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, HUB_R, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd9d0';
    ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawHint(text, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = FONT_HINT;
    const cy = ARENA.y + ARENA.h - 20;
    const ph = 28;
    const pw = Math.min(ARENA.w - 32, ctx.measureText(text).width + 28);
    roundRectPath(ctx, W / 2 - pw / 2, cy - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = 'rgba(5,10,28,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34,230,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#cfe0ff';
    ctx.fillText(text, W / 2, cy + 0.5, pw - 24);
    ctx.restore();
  }

  let bannerCacheKey = '', bannerCacheW = 280;
  function drawBanner(alpha, title, sub, titleFont, titleColor, subColor, glowStroke, minW) {
    const key = title + '|' + sub + '|' + titleFont;
    if (key !== bannerCacheKey) {
      bannerCacheKey = key;
      ctx.font = titleFont;
      const tw = ctx.measureText(title).width;
      ctx.font = FONT_SUB;
      const sw = ctx.measureText(sub).width;
      bannerCacheW = Math.max(minW, Math.max(tw, sw) + 56);
    }
    const bw = bannerCacheW;
    const bh = 104;
    const bx = W / 2 - bw / 2;
    const by = H / 2 - bh / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRectPath(ctx, bx, by, bw, bh, 18);
    ctx.fillStyle = 'rgba(5,10,28,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34,230,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = titleFont;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = glowStroke;
    ctx.lineWidth = 8;
    ctx.strokeText(title, W / 2, H / 2 - 14);
    ctx.fillStyle = titleColor;
    ctx.fillText(title, W / 2, H / 2 - 14);
    ctx.fillStyle = subColor;
    ctx.font = FONT_SUB;
    ctx.fillText(sub, W / 2, H / 2 + 26);
    ctx.restore();
  }

  function render() {
    if (bgDirty) renderBackground();

    const t = performance.now() / 1000;
    const sk = (!save.settings.reduceMotion && game.shake > 0.02) ? game.shake * 7 * scale : 0;
    const sx = sk ? (Math.random() - 0.5) * 2 * sk : 0;
    const sy = sk ? (Math.random() - 0.5) * 2 * sk : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050a1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(1, 0, 0, 1, sx, sy);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, sx, sy);

    const cur = game.frame - 1;
    const alive = game.dead === 0;

    // start pad
    ctx.save();
    ctx.strokeStyle = 'rgba(155,92,255,0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -t * 20;
    ctx.beginPath();
    ctx.arc(level.start.x, level.start.y, 30 + 3 * Math.sin(t * 3), 0, TAU);
    ctx.stroke();
    ctx.restore();

    drawLinks(t);
    drawExit(t);
    for (let i = 0; i < nG; i++) drawGate(i, t);
    for (let i = 0; i < nS; i++) drawSwitch(i, t);
    drawCores(t);

    // hazards
    for (let i = 0; i < nH; i++) {
      if (level.hazards[i].type === 'drone') drawDrone(i, t);
      else drawLaser(i, t);
    }

    // echoes
    for (let k = 0; k < game.echoes.length; k++) {
      const e = game.echoes[k];
      let x, y, a;
      if (cur < 0) {
        x = level.start.x; y = level.start.y; a = 0.85;
      } else if (cur < e.len) {
        x = e.data[cur * 2]; y = e.data[cur * 2 + 1]; a = 0.85;
        drawTrail(e.data, cur, e.color, 22, 0.45);
      } else {
        x = e.data[(e.len - 1) * 2]; y = e.data[(e.len - 1) * 2 + 1];
        a = 0.3 * (1 - (cur - e.len + 1) / ECHO_FADE_FRAMES);
        if (a <= 0.01) continue;
        if (e.died) {
          // small cross where this echo's run ended in a hazard
          ctx.save();
          ctx.globalAlpha = Math.min(1, a * 3);
          ctx.strokeStyle = HAZ;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y + 7);
          ctx.moveTo(x + 7, y - 7); ctx.lineTo(x - 7, y + 7);
          ctx.stroke();
          ctx.restore();
        }
      }
      drawOrb(x, y, R, e.color, a);
      ctx.save();
      ctx.globalAlpha = a * 0.6;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, R + 6 + 2 * Math.sin(t * 4), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // particles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAXP; i++) {
      const q = parts[i];
      if (!q.on) continue;
      ctx.globalAlpha = Math.max(0, q.life / q.max) * 0.8;
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // player (hidden while the death freeze plays)
    if (alive) {
      drawTrail(game.rec, cur, PLAYER_COLOR, 22, 0.6);
      drawOrb(game.player.x, game.player.y, R, PLAYER_COLOR, 1);
      if (game.spawnAnim > 0) {
        const k = game.spawnAnim / SPAWN_ANIM_FRAMES;
        ctx.save();
        ctx.globalAlpha = k * 0.85;
        ctx.strokeStyle = PLAYER_COLOR;
        ctx.lineWidth = 2.5 * k + 0.5;
        ctx.beginPath();
        ctx.arc(game.player.x, game.player.y, R + 4 + (R * 1.9) * k, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (game.intro <= 0 && game.frame < GRACE_FRAMES) {
        const k = 1 - game.frame / GRACE_FRAMES;
        ctx.save();
        ctx.globalAlpha = k * 0.8;
        ctx.strokeStyle = '#bff7ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(game.player.x, game.player.y, R + 9, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (pointer.active && pointer.isTouch && game.state === 'playing') {
        ctx.save();
        ctx.globalAlpha = 0.32;
        ctx.strokeStyle = PLAYER_COLOR;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 10, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // expanding rings
    ctx.save();
    for (let i = 0; i < MAXR; i++) {
      const q = rings[i];
      if (!q.on) continue;
      const k = q.t / q.dur;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = q.color;
      ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 8 + (q.max - 8) * (1 - (1 - k) * (1 - k)), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    // loop-end / win flash
    if (!save.settings.reduceMotion && game.flash > 0.02) {
      ctx.fillStyle = 'rgba(120,240,255,' + (game.flash * 0.25) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // death flash
    if (!save.settings.reduceMotion && game.hurt > 0.02) {
      ctx.fillStyle = 'rgba(255,70,60,' + (game.hurt * 0.22) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // death banner
    if (game.dead > 0) {
      const k = 1 - game.dead / DEATH_FRAMES;
      const a = Math.min(1, k * 4) * Math.min(1, game.dead / 12);
      drawBanner(a, 'SIGNAL LOST', 'Your run becomes an echo', FONT_DEATH, '#ffe3dc', '#ffa496', 'rgba(255,90,74,0.34)', 280);
    }

    // intro banner
    if (game.intro > 0 && game.state !== 'menu') {
      const a = Math.min(1, game.intro / 20);
      const title = 'LOOP ' + game.loop;
      const sub = game.echoes.length === 0
        ? (levelIndex + 1) + ' \u00B7 ' + level.name
        : game.echoes.length + (game.echoes.length === 1 ? ' echo' : ' echoes') + ' replaying';
      drawBanner(a, title, sub, FONT_BANNER, '#e8f1ff', '#9bb0d4', 'rgba(34,230,255,0.32)', 260);
    }

    // contextual hint (first ~4s of each loop)
    if (save.settings.showHints && game.state === 'playing' && alive && game.frame < 260) {
      const hi = Math.min(game.loop - 1, level.hints.length - 1);
      drawHint(level.hints[hi], game.frame < 200 ? 0.85 : 0.85 * (1 - (game.frame - 200) / 60));
    }
  }

  /* ================= HUD ================= */
  let lastLoop = -1, lastEchoes = -1, lastTime = '', lastCores = -1, lastDeaths = -1;
  let corePipEls = [], swPipEls = [], gatePipEls = [];
  let lastSw = [], lastGate = [];

  function buildHud() {
    pipsCores.textContent = '';
    pipsSwitches.textContent = '';
    pipsGates.textContent = '';
    corePipEls = []; swPipEls = []; gatePipEls = [];
    levelNameEl.textContent = (levelIndex + 1) + ' \u00B7 ' + level.name;
    for (let i = 0; i < nC; i++) {
      const s = document.createElement('span');
      s.className = 'pip dot';
      pipsCores.appendChild(s);
      corePipEls.push(s);
    }
    for (let i = 0; i < nS; i++) {
      const s = document.createElement('span');
      s.className = 'pip tag sw';
      s.textContent = level.switches[i].id;
      pipsSwitches.appendChild(s);
      swPipEls.push(s);
    }
    for (let i = 0; i < nG; i++) {
      const s = document.createElement('span');
      s.className = 'pip tag gate';
      s.textContent = level.gates[i].id + ' closed';
      pipsGates.appendChild(s);
      gatePipEls.push(s);
    }
    lastLoop = -1; lastEchoes = -1; lastTime = ''; lastCores = -1; lastDeaths = -1;
    lastSw = new Array(nS).fill(-1);
    lastGate = new Array(nG).fill(-1);
  }

  function updateHud() {
    if (game.loop !== lastLoop) { hudLoop.textContent = game.loop; lastLoop = game.loop; }
    if (game.echoes.length !== lastEchoes) {
      hudEchoes.textContent = game.echoes.length;
      lastEchoes = game.echoes.length;
    }
    if (game.deaths !== lastDeaths) {
      const increased = game.deaths > lastDeaths && lastDeaths >= 0;
      lastDeaths = game.deaths;
      deathsEl.textContent = game.deaths;
      if (increased) {
        deathsEl.classList.remove('pop');
        void deathsEl.offsetWidth;
        deathsEl.classList.add('pop');
      }
    }
    if (coresCollected !== lastCores) {
      const increased = coresCollected > lastCores && lastCores >= 0;
      lastCores = coresCollected;
      hudCores.textContent = coresCollected + '/' + nC;
      coresLeftEl.textContent = (nC - coresCollected) + ' left';
      for (let i = 0; i < nC; i++) corePipEls[i].classList.toggle('on', i < coresCollected);
      if (increased) {
        hudCores.classList.remove('pop');
        void hudCores.offsetWidth;
        hudCores.classList.add('pop');
      }
    }
    for (let i = 0; i < nS; i++) {
      const v = swActive[i];
      if (v !== lastSw[i]) { lastSw[i] = v; swPipEls[i].classList.toggle('on', v === 1); }
    }
    for (let i = 0; i < nG; i++) {
      const v = gateOpen[i] > 0.5 ? 1 : 0;
      if (v !== lastGate[i]) {
        lastGate[i] = v;
        gatePipEls[i].classList.toggle('on', v === 1);
        gatePipEls[i].textContent = level.gates[i].id + (v ? ' open' : ' closed');
      }
    }
    const remaining = (LOOP_FRAMES - game.frame) / FPS;
    const txt = remaining.toFixed(1);
    if (txt !== lastTime) {
      const isLow = remaining <= 3;
      timerText.textContent = txt;
      timerText.classList.toggle('low', isLow);
      timerFill.classList.toggle('low', isLow);
      timerFill.style.width = (remaining / 15 * 100) + '%';
      lastTime = txt;
    }
  }

  /* ================= RESIZE ================= */
  function resize() {
    const rect = stage.getBoundingClientRect();
    const pad = 8;
    const availW = rect.width - pad * 2;
    const availH = rect.height - pad;
    if (availW <= 0 || availH <= 0) return;
    let w = availW, h = (w * H) / W;
    if (h > availH) { h = availH; w = (h * W) / H; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (cw === canvas.width && ch === canvas.height) return;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = cw;
    canvas.height = ch;
    scale = canvas.width / W;
    bgDirty = true;
    renderBackground();
  }

  /* ================= INPUT ================= */
  const GAME_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'
  ]);

  window.addEventListener('keydown', (e) => {
    if (settingsOpen()) {
      if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); closeSettings(); }
      else if (e.code === 'KeyM' && !e.repeat) { e.preventDefault(); toggleMute(); }
      return;
    }
    if (e.code === 'KeyM') {
      if (!e.repeat) { e.preventDefault(); toggleMute(); }
      return;
    }
    if (game.state === 'menu') return;
    initAudio();

    if (game.state === 'won') {
      if (e.repeat) return;
      if (e.code === 'KeyR') { e.preventDefault(); restartLevel(); }
      else if (e.code === 'KeyN' && game.winDelay === 0) { e.preventDefault(); nextLevel(); }
      else if (e.code === 'Enter' && game.winDelay === 0 && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) {
        e.preventDefault();
        nextLevel();
      }
      return;
    }
    if (game.state === 'paused') {
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); setPaused(false); }
      else if (e.code === 'KeyR') { e.preventDefault(); restartLevel(); }
      return;
    }
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) setPaused(true);
      return;
    }
    if (e.code === 'KeyR') { if (!e.repeat) restartLevel(); return; }
    if (e.code === 'Space') { if (!e.repeat) skipLoop(); return; }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    clearPointer();
  });

  function setPointer(e) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const isTouch = e.pointerType === 'touch';
    const x = ((e.clientX - rect.left) * W) / rect.width;
    let y = ((e.clientY - rect.top) * H) / rect.height;
    if (isTouch) y -= TOUCH_OFFSET_Y;
    pointer.x = clamp(x, AX0, AX1);
    pointer.y = clamp(y, AY0, AY1);
    pointer.active = true;
    pointer.isTouch = isTouch;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (game.state !== 'playing') return;
    e.preventDefault();
    initAudio();
    if (e.pointerType === 'touch') {
      if (pointer.id !== null && pointer.id !== e.pointerId) return;
      pointer.id = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    }
    setPointer(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (game.state !== 'playing') return;
    if (e.pointerType === 'touch') {
      if (pointer.active && pointer.id === e.pointerId) setPointer(e);
    } else {
      setPointer(e);
    }
  });
  const endPointer = (e) => {
    if (e.pointerType === 'touch' && e.pointerId === pointer.id) clearPointer();
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch') clearPointer();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ================= BUTTONS ================= */
  $('btn-play').addEventListener('click', () => { initAudio(); sfxUiClick(); goLevels(); });
  $('btn-how').addEventListener('click', () => { initAudio(); sfxUiClick(); $('how').classList.toggle('hidden'); });
  $('btn-levels-back').addEventListener('click', () => { initAudio(); sfxUiClick(); goMenu(); });
  btnSound.addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });
  $('btn-pause').addEventListener('click', (e) => { e.currentTarget.blur(); initAudio(); sfxUiClick(); setPaused(game.state === 'playing'); });
  $('btn-resume').addEventListener('click', () => { initAudio(); sfxUiClick(); setPaused(false); });
  $('btn-restart').addEventListener('click', (e) => { e.currentTarget.blur(); initAudio(); sfxUiClick(); restartLevel(); });
  $('btn-restart2').addEventListener('click', () => { initAudio(); sfxUiClick(); restartLevel(); });
  $('btn-again').addEventListener('click', () => { initAudio(); sfxUiClick(); restartLevel(); });
  $('btn-next').addEventListener('click', () => { initAudio(); sfxUiClick(); nextLevel(); });
  $('btn-skip').addEventListener('click', (e) => { e.currentTarget.blur(); skipLoop(); });
  $('btn-menu').addEventListener('click', () => { initAudio(); sfxUiClick(); goMenu(); });
  $('btn-levels').addEventListener('click', () => { initAudio(); sfxUiClick(); goLevels(); });
  $('btn-levels2').addEventListener('click', () => { initAudio(); sfxUiClick(); goLevels(); });
  $('btn-settings-menu').addEventListener('click', () => { initAudio(); sfxUiClick(); openSettings(); });
  $('btn-settings-pause').addEventListener('click', () => { initAudio(); sfxUiClick(); openSettings(); });
  $('btn-settings-close').addEventListener('click', () => { sfxUiClick(); closeSettings(); });
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettings();
  });
  setSoundBtn.addEventListener('click', () => toggleMute());
  setVolumeInput.addEventListener('input', () => {
    const pct = Number(setVolumeInput.value);
    setVolumeVal.textContent = pct + '%';
    setVolume(pct / 100);
  });
  setHintsBtn.addEventListener('click', () => {
    save.settings.showHints = !save.settings.showHints;
    syncSettingsUi();
    writeSave();
    sfxUiClick();
  });
  setMotionBtn.addEventListener('click', () => {
    save.settings.reduceMotion = !save.settings.reduceMotion;
    syncSettingsUi();
    writeSave();
    sfxUiClick();
  });
  btnResetProgress.addEventListener('click', () => {
    if (!resetConfirm) {
      resetConfirm = true;
      btnResetProgress.textContent = 'Confirm Reset?';
      btnResetProgress.classList.add('confirm');
      sfxUiClick();
      return;
    }
    save.progress = {};
    writeSave();
    buildLevelGrid();
    clearResetConfirm();
    sfxUiClick();
  });

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') setPaused(true);
  });

  /* ================= MAIN LOOP ================= */
  let last = performance.now();
  let acc = 0;

  function frameTick(now) {
    requestAnimationFrame(frameTick);
    let dt = now - last;
    last = now;
    if (dt > 100) dt = 100;

    if (game.state === 'playing') {
      acc += dt;
      while (acc >= STEP) {
        step();
        acc -= STEP;
        if (game.state !== 'playing') break;
      }
    } else if (game.state === 'won') {
      acc += dt;
      while (acc >= STEP) { stepFx(); acc -= STEP; }
    } else {
      acc = 0;
    }

    if (game.state !== 'menu') {
      updateHud();
      render();
    }
  }

  loadSave();
  audio.muted = save.settings.muted;
  audio.volume = save.settings.volume;
  syncSoundButton();
  syncSettingsUi();
  buildLevelGrid();
  loadLevel(LEVELS[0]);
  resetLoop();
  resize();
  requestAnimationFrame(frameTick);
})()