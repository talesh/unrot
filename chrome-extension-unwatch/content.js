// content.js — Shorts Rot brain (isolated world).
//
// Responsibilities:
//   1. Detect when a YouTube Short is being watched (SPA-aware).
//   2. Count distinct Shorts you actually look at, with a daily reset.
//   3. Apply progressively worse visual / audio / playback degradation as the
//      count climbs.
//
// Effects are Shorts-only: regular /watch pages are never touched, and all
// timers/overlays/audio are torn down or neutralized the moment you leave the
// Shorts feed.

(function () {
  "use strict";

  // ----- Tuning ------------------------------------------------------------
  const CLEAN_UNTIL = 5; // no effects at or below this many shorts
  const MAX_FEEL_AT = 15; // severity reaches 1.0 (old "max") here
  const MAX_COUNT = 25; // overdrive cap (severity maxes out here)
  const SEV_CAP = 1.8; // severity at MAX_COUNT (1.0 + overdrive)
  const DWELL_MS = 800; // a short must stay this long before it counts
  const POLL_MS = 300; // URL polling cadence (SPA scroll detection)
  const JITTER_MS = 90; // how often the random jitter jump fires
  const QUALITY_REFRESH_MS = 4000; // re-force low quality (YT re-upgrades)

  const hasRAF = typeof requestAnimationFrame === "function";

  // ----- State -------------------------------------------------------------
  let count = 0;
  let day = todayStr();
  let storageReady = false;

  let lastShortId = null; // id currently on screen
  let pendingShortId = null; // id waiting out its dwell timer
  let dwellTimer = null;

  let isDegrading = false;
  let container = null; // player container we decorate
  let jitterTimer = null;
  let burstTimer = null;
  let microPauseTimer = null;
  let qualityTimer = null;

  // ----- Date / storage ----------------------------------------------------
  function todayStr() {
    // Local date (en-CA gives YYYY-MM-DD) so "daily" matches the user's clock.
    return new Date().toLocaleDateString("en-CA");
  }

  function loadState() {
    try {
      chrome.storage.local.get(["day", "count"], (data) => {
        const today = todayStr();
        if (data && data.day === today && typeof data.count === "number") {
          count = data.count;
          day = today;
        } else {
          count = 0;
          day = today;
          persist();
        }
        storageReady = true;
        // Re-evaluate now that we know the real count.
        evaluate();
      });
    } catch (e) {
      storageReady = true;
    }
  }

  function persist() {
    try {
      chrome.storage.local.set({ day: day, count: count });
    } catch (e) {
      /* storage may be unavailable on teardown; ignore */
    }
  }

  function rollDayIfNeeded() {
    const today = todayStr();
    if (today !== day) {
      day = today;
      count = 0;
      persist();
    }
  }

  // ----- Severity ----------------------------------------------------------
  // 0 (clean) → 1.0 at MAX_FEEL_AT (≈ the old v1 max) → SEV_CAP at MAX_COUNT
  // (overdrive: keeps getting worse past the old ceiling).
  function severity() {
    if (count <= CLEAN_UNTIL) return 0;
    if (count <= MAX_FEEL_AT) {
      return (count - CLEAN_UNTIL) / (MAX_FEEL_AT - CLEAN_UNTIL); // 0 → 1
    }
    const over =
      ((count - MAX_FEEL_AT) / (MAX_COUNT - MAX_FEEL_AT)) * (SEV_CAP - 1); // 0 → 0.8
    return Math.min(SEV_CAP, 1 + over);
  }

  // ----- Short detection ---------------------------------------------------
  function currentShortId() {
    if (!location.pathname.startsWith("/shorts/")) return null;
    const parts = location.pathname.split("/").filter(Boolean); // ["shorts", "<id>"]
    return parts.length >= 2 ? parts[1] : null;
  }

  // Called whenever the URL might have changed.
  function onLocationCheck() {
    rollDayIfNeeded();
    const id = currentShortId();

    if (id === null) {
      // Not on a short — make sure nothing lingers.
      if (lastShortId !== null || pendingShortId !== null) {
        lastShortId = null;
        pendingShortId = null;
        clearTimeout(dwellTimer);
      }
      stopDegrading();
      return;
    }

    if (id !== lastShortId) {
      lastShortId = id;
      // Start (or restart) the dwell timer for this new short.
      pendingShortId = id;
      clearTimeout(dwellTimer);
      dwellTimer = setTimeout(() => {
        // Only count if we're still on the same short after the dwell.
        if (currentShortId() === pendingShortId && storageReady) {
          rollDayIfNeeded();
          if (count < MAX_COUNT) {
            count += 1;
            persist();
          }
          evaluate();
        }
      }, DWELL_MS);
    }

    // Apply current degradation state to whatever short is showing.
    evaluate();
  }

  // ----- Effect orchestration ----------------------------------------------
  function findContainer() {
    return (
      document.querySelector("#shorts-player") ||
      document.querySelector("ytd-shorts .html5-video-player") ||
      document.querySelector(".html5-video-player") ||
      document.querySelector("ytd-reel-video-renderer")
    );
  }

  function findVideo() {
    return (
      document.querySelector("video.html5-main-video") ||
      document.querySelector("video")
    );
  }

  function evaluate() {
    const onShort = currentShortId() !== null;
    const sev = severity();

    if (!onShort || sev <= 0) {
      stopDegrading();
      return;
    }
    startDegrading(sev);
  }

  function startDegrading(sev) {
    const el = findContainer();
    if (!el) {
      // Player not in DOM yet — retry shortly.
      setTimeout(() => evaluate(), 250);
      return;
    }

    if (container && container !== el) {
      // Player container was replaced (navigation within feed); clean old one.
      cleanupContainer(container);
    }
    container = el;
    // The ::after overlay + noise canvas need a positioned ancestor.
    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    container.classList.add("shorts-rot");
    // Two vars so CSS durations (which must stay > 0) key off the capped --rot,
    // while amplitudes/opacity add --over on top to push past the old max.
    const rot = Math.min(sev, 1);
    const over = Math.max(sev - 1, 0); // 0 → 0.8
    container.style.setProperty("--rot", rot.toFixed(3));
    container.style.setProperty("--over", over.toFixed(3));

    // Keep the noise canvas parented to the live container.
    if (noiseCanvas && noiseCanvas.parentNode !== container) {
      container.appendChild(noiseCanvas);
    }

    if (!isDegrading) {
      isDegrading = true;
      startJitter();
      startBursts();
      startMicroPauses();
      startQualityForcing();
      startNoise();
    } else {
      // Already running — just refresh the rate-dependent loops for new sev.
      restartBursts();
    }

    updateAudio(sev);

    // Push real low quality immediately on (re)start.
    forceQuality(sev);
  }

  function stopDegrading() {
    if (!isDegrading && !container) return;
    isDegrading = false;
    clearInterval(jitterTimer);
    clearTimeout(burstTimer);
    clearTimeout(microPauseTimer);
    clearInterval(qualityTimer);
    jitterTimer = burstTimer = microPauseTimer = qualityTimer = null;
    stopNoise();
    neutralizeAudio();
    if (container) {
      cleanupContainer(container);
      container = null;
    }
  }

  function cleanupContainer(el) {
    el.classList.remove("shorts-rot", "rot-burst");
    el.style.removeProperty("--rot");
    el.style.removeProperty("--over");
    const v = el.querySelector("video");
    if (v) v.style.transform = "";
  }

  // Random jitter: nudges the video by a random offset on top of the CSS jitter.
  function startJitter() {
    clearInterval(jitterTimer);
    jitterTimer = setInterval(() => {
      const sev = severity();
      const v = findVideo();
      if (!v || sev <= 0) return;
      const amp = 6 * sev; // grows past old max in overdrive
      const x = (Math.random() * 2 - 1) * amp;
      const y = (Math.random() * 2 - 1) * amp;
      const r = (Math.random() * 2 - 1) * sev * 1.4;
      v.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(
        1
      )}px) rotate(${r.toFixed(2)}deg)`;
    }, JITTER_MS);
  }

  // Glitch bursts: brief hard tearing flashes, more frequent as severity rises.
  function startBursts() {
    scheduleBurst();
  }
  function restartBursts() {
    clearTimeout(burstTimer);
    scheduleBurst();
  }
  function burstDelay(sev) {
    // ~4000ms (sev→0) → ~600ms (sev=1) → ~180ms (sev=1.8 overdrive).
    let base;
    if (sev <= 1) base = 600 + (1 - sev) * 3400;
    else base = 600 - ((sev - 1) / (SEV_CAP - 1)) * (600 - 180);
    base = Math.max(120, base);
    return base * (0.6 + Math.random() * 0.8);
  }
  function scheduleBurst() {
    const sev = severity();
    if (sev <= 0) return;
    burstTimer = setTimeout(() => {
      if (container && severity() > 0) {
        container.classList.add("rot-burst");
        setTimeout(() => {
          if (container) container.classList.remove("rot-burst");
        }, 120);
      }
      scheduleBurst();
    }, burstDelay(sev));
  }

  // Micro-pauses: stutter playback by briefly pausing; engages past mid severity
  // and gets more frequent / longer in overdrive.
  function startMicroPauses() {
    scheduleMicroPause();
  }
  function scheduleMicroPause() {
    const sev = severity();
    if (sev < 0.45) {
      // Below this, no playback stutter — check back later.
      microPauseTimer = setTimeout(scheduleMicroPause, 1500);
      return;
    }
    // ~3000ms (sev≈0.5) → ~600ms (overdrive).
    let base = 1200 + (1 - Math.min(sev, 1)) * 3600;
    if (sev > 1) base = Math.max(500, base - (sev - 1) * 1500);
    const delay = base * (0.6 + Math.random() * 0.9);
    microPauseTimer = setTimeout(() => {
      const v = findVideo();
      const sevNow = severity();
      if (v && sevNow >= 0.45 && !v.paused && currentShortId() !== null) {
        try {
          v.pause();
          setTimeout(() => {
            // Don't fight the user if they paused in the meantime.
            if (v && currentShortId() !== null) v.play().catch(() => {});
          }, 60 + Math.min(sevNow, SEV_CAP) * 70);
        } catch (e) {
          /* ignore */
        }
      }
      scheduleMicroPause();
    }, delay);
  }

  // Real low quality via the MAIN-world bridge; re-applied because YT re-upgrades.
  function startQualityForcing() {
    clearInterval(qualityTimer);
    qualityTimer = setInterval(() => {
      const sev = severity();
      if (sev > 0.25 && currentShortId() !== null) forceQuality(sev);
    }, QUALITY_REFRESH_MS);
  }

  function forceQuality(sev) {
    if (sev <= 0.25) return; // leave quality alone in the gentle range
    window.postMessage(
      { source: "shorts-rot", type: "force-quality", level: Math.min(sev, 1) },
      "*"
    );
  }

  // ======================================================================
  // Perlin-noise glitch overlay
  // ======================================================================
  // Classic improved-Perlin noise with a deterministic permutation table
  // (seeded LCG shuffle — no big literal, no reliance on a global seed).
  const perm = (function () {
    const p = new Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = 1337;
    const rnd = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    const perm512 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm512[i] = p[i & 255];
    return perm512;
  })();

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a, b, t) {
    return a + t * (b - a);
  }
  function grad(h, x, y, z) {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }
  function noise3(x, y, z) {
    const X = Math.floor(x) & 255,
      Y = Math.floor(y) & 255,
      Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x),
      v = fade(y),
      w = fade(z);
    const A = perm[X] + Y,
      AA = perm[A] + Z,
      AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y,
      BA = perm[B] + Z,
      BB = perm[B + 1] + Z;
    return lerp(
      lerp(
        lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
        lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u),
        v
      ),
      lerp(
        lerp(
          grad(perm[AA + 1], x, y, z - 1),
          grad(perm[BA + 1], x - 1, y, z - 1),
          u
        ),
        lerp(
          grad(perm[AB + 1], x, y - 1, z - 1),
          grad(perm[BB + 1], x - 1, y - 1, z - 1),
          u
        ),
        v
      ),
      w
    );
  }

  const NW = 110; // low internal resolution (CSS scales it up) for performance
  const NH = 196;
  let noiseCanvas = null;
  let noiseCtx = null;
  let noiseImg = null;
  let noiseRAF = null;
  let noiseLast = 0;
  let noiseZ = 0;

  function startNoise() {
    if (noiseCanvas || !container || !hasRAF) return;
    try {
      noiseCanvas = document.createElement("canvas");
      noiseCanvas.className = "shorts-rot-noise";
      noiseCanvas.width = NW;
      noiseCanvas.height = NH;
      container.appendChild(noiseCanvas);
      noiseCtx = noiseCanvas.getContext("2d");
      if (!noiseCtx) {
        stopNoise();
        return;
      }
      noiseImg = noiseCtx.createImageData(NW, NH);
      noiseLast = 0;
      noiseRAF = requestAnimationFrame(loopNoise);
    } catch (e) {
      stopNoise();
    }
  }

  function loopNoise(ts) {
    noiseRAF = requestAnimationFrame(loopNoise);
    if (typeof ts !== "number") ts = 0;
    if (ts - noiseLast < 50) return; // throttle to ~20fps
    noiseLast = ts;
    const sev = severity();
    if (sev <= 0 || !noiseCanvas || !noiseCtx) return;
    renderNoiseFrame(sev);
  }

  function renderNoiseFrame(sev) {
    const data = noiseImg.data;
    noiseZ += 0.02 + sev * 0.07; // animate flow faster at higher severity
    const scale = 0.05;
    const contrast = 0.5 + sev * 0.7; // crunchier at high severity

    // Random horizontal tear bands (glitch displacement), count ∝ severity.
    const bands = [];
    const nb = Math.floor(sev * 4);
    for (let i = 0; i < nb; i++) {
      bands.push({
        y0: Math.random() * NH,
        h: 3 + Math.random() * 22,
        dx: (Math.random() * 2 - 1) * 40 * sev,
      });
    }

    for (let y = 0; y < NH; y++) {
      let off = 0;
      for (let b = 0; b < bands.length; b++) {
        if (y >= bands[b].y0 && y < bands[b].y0 + bands[b].h) {
          off = bands[b].dx;
          break;
        }
      }
      for (let x = 0; x < NW; x++) {
        let n = noise3((x + off) * scale, y * scale, noiseZ); // ~ -1..1
        n = (n + 1) * 0.5; // 0..1
        n = (n - 0.5) * contrast + 0.5;
        let val = n * 255;
        if (val < 0) val = 0;
        else if (val > 255) val = 255;
        const idx = (y * NW + x) * 4;
        data[idx] = data[idx + 1] = data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    noiseCtx.putImageData(noiseImg, 0, 0);
    // Subtle when severity is low, strong (but never fully opaque) in overdrive.
    noiseCanvas.style.opacity = Math.min(0.85, 0.1 + sev * 0.42).toFixed(3);
  }

  function stopNoise() {
    if (noiseRAF && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(noiseRAF);
    }
    noiseRAF = null;
    if (noiseCanvas && noiseCanvas.parentNode) {
      noiseCanvas.parentNode.removeChild(noiseCanvas);
    }
    noiseCanvas = null;
    noiseCtx = null;
    noiseImg = null;
  }

  // ======================================================================
  // Audio degradation (Web Audio tap on the player video)
  // ======================================================================
  let audioCtx = null;
  let audioSource = null;
  let lowpass = null;
  let shaper = null;
  let dropoutGain = null;
  let audioReady = false;
  let audioGaveUp = false; // Web Audio unavailable — stop trying
  let dropoutTimer = null;

  function makeDistortionCurve(amount) {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = amount * 90; // higher = harsher clipping
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    return curve;
  }

  function ensureAudioGraph() {
    if (audioReady || audioGaveUp) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      audioGaveUp = true;
      return;
    }
    const v = findVideo();
    if (!v) return; // no video yet — retry on the next severity update
    try {
      audioCtx = new AC();
      // Only ONE MediaElementSource is allowed per element, ever.
      audioSource = audioCtx.createMediaElementSource(v);
      lowpass = audioCtx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 22000;
      shaper = audioCtx.createWaveShaper();
      shaper.curve = makeDistortionCurve(0);
      if ("oversample" in shaper) shaper.oversample = "2x";
      dropoutGain = audioCtx.createGain();
      dropoutGain.gain.value = 1;
      audioSource.connect(lowpass);
      lowpass.connect(shaper);
      shaper.connect(dropoutGain);
      dropoutGain.connect(audioCtx.destination);
      audioReady = true;
    } catch (e) {
      // Cross-origin tainting or other failure — give up silently so we never
      // accidentally mute the user's audio. Visuals still degrade.
      audioGaveUp = true;
      audioReady = false;
    }
  }

  function updateAudio(sev) {
    ensureAudioGraph();
    if (!audioReady) return;
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {
      /* ignore */
    }
    try {
      // Muffle: 22kHz (clean) → ~700Hz (sev 1) → ~380Hz (overdrive).
      let freq;
      if (sev <= 1) freq = 22000 - sev * (22000 - 700);
      else freq = 700 - ((sev - 1) / (SEV_CAP - 1)) * (700 - 380);
      lowpass.frequency.value = Math.max(300, freq);
      // Distortion grows with severity.
      shaper.curve = makeDistortionCurve(Math.min(sev, SEV_CAP) * 0.85);
    } catch (e) {
      /* ignore */
    }
    if (!dropoutTimer) scheduleDropout();
  }

  // Rhythmic gain dropouts → audible stutter that quickens with severity.
  function scheduleDropout() {
    const sev = severity();
    if (!audioReady || sev < 0.4) {
      dropoutTimer = setTimeout(scheduleDropout, 700);
      return;
    }
    const base = Math.max(120, 1400 - Math.min(sev, SEV_CAP) * 600);
    const delay = base * (0.5 + Math.random());
    dropoutTimer = setTimeout(() => {
      const sevNow = severity();
      if (audioReady && sevNow >= 0.4 && currentShortId() !== null) {
        try {
          const t = audioCtx.currentTime;
          const depth = Math.min(0.95, 0.3 + sevNow * 0.4);
          const g = dropoutGain.gain;
          g.cancelScheduledValues(t);
          g.setValueAtTime(1, t);
          g.linearRampToValueAtTime(1 - depth, t + 0.01);
          g.linearRampToValueAtTime(1, t + 0.01 + (0.03 + Math.random() * 0.07));
        } catch (e) {
          /* ignore */
        }
      }
      scheduleDropout();
    }, delay);
  }

  // Make the audio graph transparent again (off Shorts / on /watch). The source
  // node can't be recreated for the same element, so we neutralize rather than
  // tear down.
  function neutralizeAudio() {
    if (dropoutTimer) {
      clearTimeout(dropoutTimer);
      dropoutTimer = null;
    }
    if (!audioReady) return;
    try {
      lowpass.frequency.value = 22000;
      shaper.curve = makeDistortionCurve(0);
      const t = audioCtx.currentTime || 0;
      dropoutGain.gain.cancelScheduledValues(t);
      dropoutGain.gain.setValueAtTime(1, t);
    } catch (e) {
      /* ignore */
    }
  }

  // ----- Wiring ------------------------------------------------------------
  loadState();

  // SPA navigation: YouTube fires yt-navigate-finish; also poll as a backstop
  // since scrolling the Shorts feed rewrites the URL via history.replaceState.
  window.addEventListener("yt-navigate-finish", onLocationCheck);
  document.addEventListener("yt-navigate-finish", onLocationCheck);
  setInterval(onLocationCheck, POLL_MS);

  // Reset count visibly if storage is changed elsewhere (e.g. a new day in
  // another tab), so all open tabs stay in sync.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (changes.count) count = changes.count.newValue || 0;
      if (changes.day) day = changes.day.newValue || day;
      evaluate();
    });
  } catch (e) {
    /* ignore */
  }

  // First check on load.
  onLocationCheck();
})();
