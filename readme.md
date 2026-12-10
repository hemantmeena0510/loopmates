&lt;div align=&quot;center&quot;&gt;

# ⚡ LOOPMATES

### *Your past is your greatest teammate.*

A fast-paced **2D neon time-loop arcade puzzle game** built from scratch with **pure HTML5, CSS3, Vanilla JavaScript, Canvas 2D, and Web Audio API** — zero frameworks, zero external assets, ~100 KB total.

[](#)
[](#)
[](#)
[](#)

&lt;!-- Replace # with your live links once published --&gt;
**[▶ Play on itch.io](#)** &nbsp;•&nbsp; **[🌐 Play on GitHub Pages](#)** &nbsp;•&nbsp; **[🎮 Play on CrazyGames](#)**

&lt;/div&gt;

---

## 🧠 What Is Loopmates?

Every loop in **Loopmates** lasts **15 seconds** (`900` frames at a fixed `60 Hz` tick).

When the timer hits `0.0` — or when you touch a red hazard — your exact movement path is locked in and replayed in the next loop as a glowing **Echo**. Echoes hold switches, open gates, and collect energy cores alongside you. Even a failed run becomes a useful echo.

Team up with up to **10 past versions of yourself**, solve multi-switch logic gates, dodge deterministic patrol drones and rotating lasers, and clear all **8 handcrafted chambers** in as few loops as possible to earn **3-star ratings**.

---

## 🎮 How to Play

1. **Record Your First Loop:** Move to a switch (e.g., `S1`) and hold it until the 15-second loop ends (or press `Space` to end the loop early once you're in position).
2. **Cooperate with Your Echoes:** On the next loop, your previous run replays frame-for-frame as a colored echo. While your echo holds the switch open, walk through the unlocked gate!
3. **Collect Every Core:** Grab all cyan **Energy Cores** in a single loop (you and your echoes share the collection).
4. **Reach the Exit:** Once every core is collected, the green **EXIT** portal unlocks — step inside before the 15-second timer runs out!
5. **Beat the Par:** Finish in `<= Par` loops for **★★★**, `Par + 1` for **★★☆**, or more for **★☆☆**.

### Pro Tips
- **Failed runs aren't wasted:** If a red drone or laser hits you, your run up to the fatal frame still becomes an echo — and **echoes are immune to hazards**.
- **Anti-trap gates:** Gates will never crush or close on top of you while you're standing in the doorway.
- **Spawn grace:** You get `0.5s` (`30 frames`) of spawn protection at the start of every loop.

---

## 🕹️ Controls

| Action | Desktop (Keyboard) | Mouse / Touch |
| :--- | :--- | :--- |
| **Move** | `W A S D` or `Arrow Keys` | Cursor follow / Touch-drag |
| **End Loop Early** | `Space` | **Skip** HUD button |
| **Restart Chamber** | `R` | **Restart** HUD button |
| **Pause / Resume** | `P` or `Esc` | **Pause** HUD button |
| **Mute / Unmute** | `M` | **Sound** HUD button |
| **Next Level (Win Screen)** | `Enter` or `N` | **Next level** button |

---

## 🗺️ The 8 Chambers

| # | Chamber | Par | Core Mechanics |
| :-: | :--- | :-: | :--- |
| **1** | **First Echo** | `2` | Single switch (`any`), first gate, 3 cores |
| **2** | **Two Keys** | `3` | Dual-switch `all` gate — coordinate 2 echoes |
| **3** | **Red Sweep** | `2` | Ping-pong patrol drones + timed crossing |
| **4** | **Chain Reaction** | `3` | Two sequential rooms + rotating red laser |
| **5** | **Triple Lock** | `4` | 3-switch `all` gate with a safe-center drone loop |
| **6** | **Relay** | `4` | Combined `all` + `any` multi-room relay |
| **7** | **Orbit Guards** | `3` | 5 cores guarded by looping & sweeping drones |
| **8** | **Loopmates** | `5` | Finale: two double-locked `all` gates, 4 switches, drones & laser |

---

## ⚙️ Technical Architecture & Engineering Highlights

Loopmates is engineered for **deterministic simulation**, **zero-GC gameplay loops**, and **instant loading**:

- **Fixed-Timestep 60 Hz Simulation (`STEP = 1000 / 60`):** Frame-rate independent accumulator with `dt` clamped at `100 ms` so physics, timers, and collisions behave identically on 60 Hz, 120 Hz, and 144 Hz displays.
- **Bit-Exact Echo Recording:** Player coordinates are clamped and quantized with `Math.fround()` into a pre-allocated `Float32Array(1800)` (`900 frames × 2` axes), guaranteeing live runs and echo replays match pixel-for-pixel. Up to `MAX_ECHOES = 10` echoes replay simultaneously in a FIFO queue.
- **Deterministic Stateless Hazards:** Patrol drones (`pingpong` and closed `loop` paths) and rotating lasers compute their exact position purely as a function of the current frame number `f` — meaning every loop is 100% learnable and reproducible.
- **Zero-Allocation Render Loop:**
  - Static arena grid, hazard tracks, walls, and borders are cached on an offscreen `bgCanvas` and only redrawn on level change or resize.
  - Glow halos and orb bodies are pre-rendered into offscreen sprite caches (`orbSprites`, `glowSprites`) — avoiding expensive per-frame `shadowBlur` calls during active gameplay.
  - Particles (`600` slots) and expanding shockwave rings (`32` slots) use pre-allocated ring buffers.
  - HUD DOM updates are dirty-checked so text nodes and classes only mutate when values change.
- **Procedural Web Audio Synthesizer:** 100% synthesized sound effects (switch clicks, harmonic core pickups, gate hums, 3/2/1s countdown ticks, echo spawn shimmer, death crunch, and win fanfare) with smooth `linearRampToValueAtTime` master gain ramping and `onended` node cleanup.
- **Resilient Persistence:** Settings (mute, volume, in-game hints, reduced effects) and per-chamber records (stars, best loops, best deaths) are stored in `localStorage` (`loopmates_save_v1`) with full `try/catch` protection for private browsing and corrupted payloads.
- **Mobile-First Responsive Layout:** Dynamic `devicePixelRatio` scaling (capped at `2x`), `touch-action: none`, vertical touch-drag offset (`24 px`) so your finger never hides the orb, and tailored media queries for narrow portrait (`<= 560px`) and short landscape (`max-height: 500px`) screens.

---

## 📁 Project Structure

```text
loopmates/
├── index.html   # App shell, HUD, level select, pause/win/settings modals
├── style.css    # Neon theme, responsive portrait/landscape layouts, animations
├── game.js      # Fixed-60Hz engine, 8 level definitions, renderer, Web Audio synth
└── README.md    # Project documentation
```

---

## 🚀 Run Locally

No build step or package manager required — just clone and open:

```bash
git clone https://github.com/<your-username>/loopmates.git
cd loopmates
# Open index.html directly in any modern browser, or serve locally:
npx serve .
```

*(Note: Running via a local server like `npx serve .` or `python3 -m http.server` is recommended so `localStorage` works consistently across all browsers.)*

---

## 🛠️ Built With

- **HTML5** & **Canvas 2D API**
- **CSS3** (Flexbox, Grid, Custom Properties, `dvh` / `env(safe-area-inset-*)`)
- **Vanilla JavaScript** (`Float32Array`, `requestAnimationFrame`, Pointer Events)
- **Web Audio API**
- **LocalStorage API**

---

&lt;div align=&quot;center&quot;&gt;

If you enjoyed **Loopmates**, consider giving the repo a ⭐!

&lt;/div&gt;
