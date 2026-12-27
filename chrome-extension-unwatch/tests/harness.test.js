// Headless behavioral test for Shorts Rot.
//
// There's no real Chrome here, so we load the ACTUAL content.js into a Node vm
// sandbox backed by a mock DOM, mock chrome.storage, a fake clock, and a fake
// Date — then drive realistic Shorts navigation and assert the observable
// behavior (count, daily reset, effect classes, --rot value, quality messages).
//
// Run: node tests/harness.test.js

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

// ---- assertions ----------------------------------------------------------
let passed = 0;
const failures = [];
function check(name, cond) {
  if (cond) {
    passed++;
    console.log("  ✓ " + name);
  } else {
    failures.push(name);
    console.log("  ✗ " + name);
  }
}

// ---- fake clock ----------------------------------------------------------
let now = 0;
let seq = 0;
let timers = []; // {id, due, cb, interval}
function setTimeoutMock(cb, ms) {
  const id = ++seq;
  timers.push({ id, due: now + (ms || 0), cb, interval: null });
  return id;
}
function setIntervalMock(cb, ms) {
  const id = ++seq;
  timers.push({ id, due: now + (ms || 0), cb, interval: ms || 1 });
  return id;
}
function clearMock(id) {
  timers = timers.filter((t) => t.id !== id);
}
// Advance virtual time, firing due callbacks (rescheduling intervals).
function tick(ms) {
  const target = now + ms;
  let guard = 0;
  while (true) {
    const next = timers
      .filter((t) => t.due <= target)
      .sort((a, b) => a.due - b.due)[0];
    if (!next) break;
    if (++guard > 100000) throw new Error("timer storm");
    now = next.due;
    if (next.interval) {
      next.due = now + next.interval; // reschedule before firing
    } else {
      timers = timers.filter((t) => t.id !== next.id);
    }
    try {
      next.cb();
    } catch (e) {
      failures.push("timer threw: " + e.message);
    }
  }
  now = target;
}

// ---- fake Date (controls the "day") --------------------------------------
let FAKE_DAY = "2026-06-27";
function FakeDate() {
  return { toLocaleDateString: () => FAKE_DAY };
}

// ---- mock DOM ------------------------------------------------------------
function makeClassList() {
  const set = new Set();
  return {
    add: (...c) => c.forEach((x) => set.add(x)),
    remove: (...c) => c.forEach((x) => set.delete(x)),
    contains: (x) => set.has(x),
    _set: set,
  };
}
const video = {
  paused: false,
  style: { transform: "" },
  pause() {
    this.paused = true;
  },
  play() {
    this.paused = false;
    return Promise.resolve();
  },
  querySelector: () => null,
};
const container = {
  classList: makeClassList(),
  style: {
    _props: {},
    position: "",
    setProperty(k, v) {
      this._props[k] = v;
    },
    removeProperty(k) {
      delete this._props[k];
    },
  },
  children: [],
  appendChild(el) {
    if (el.parentNode) el.parentNode.removeChild(el);
    el.parentNode = container;
    container.children.push(el);
    return el;
  },
  removeChild(el) {
    container.children = container.children.filter((c) => c !== el);
    el.parentNode = null;
    return el;
  },
  querySelector: (sel) => (sel.includes("video") ? video : null),
};

// Fake <canvas> for the Perlin overlay.
function makeCanvas() {
  return {
    className: "",
    width: 0,
    height: 0,
    style: {},
    parentNode: null,
    getContext: (type) =>
      type === "2d"
        ? {
            createImageData: (w, h) => ({
              data: new Uint8ClampedArray(w * h * 4),
              width: w,
              height: h,
            }),
            putImageData: () => {},
          }
        : null,
  };
}

const documentMock = {
  addEventListener: () => {},
  createElement: (tag) => (tag === "canvas" ? makeCanvas() : { style: {} }),
  querySelector: (sel) => {
    if (sel.includes("video")) return video;
    // any player-container selector resolves to our container
    return container;
  },
};

// ---- fake requestAnimationFrame (drives the noise loop on the fake clock) -
function rafMock(cb) {
  return setTimeoutMock(() => cb(now), 16);
}

// ---- fake Web Audio (records nodes so we can assert muffle/neutralize) ----
const mockAudio = { sources: 0, lowpass: null, gain: null, shaper: null };
function makeParam(v) {
  return {
    value: v,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    cancelScheduledValues() {},
  };
}
function FakeAudioContext() {
  this.state = "running";
  this.currentTime = 0;
  this.destination = { connect() {} };
  this.resume = () => {};
  this.createMediaElementSource = () => {
    mockAudio.sources++;
    return { connect() {} };
  };
  this.createBiquadFilter = () => {
    const node = { type: "", frequency: makeParam(22000), connect() {} };
    mockAudio.lowpass = node;
    return node;
  };
  this.createWaveShaper = () => {
    const node = { curve: null, oversample: "", connect() {} };
    mockAudio.shaper = node;
    return node;
  };
  this.createGain = () => {
    const node = { gain: makeParam(1), connect() {} };
    mockAudio.gain = node;
    return node;
  };
}

// ---- mock chrome.storage -------------------------------------------------
let store = {};
const lastSet = { value: null };
const chromeMock = {
  storage: {
    local: {
      get: (keys, cb) => {
        const out = {};
        (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
          if (k in store) out[k] = store[k];
        });
        cb(out); // synchronous for determinism
      },
      set: (obj) => {
        Object.assign(store, obj);
        lastSet.value = Object.assign({}, store);
      },
    },
    onChanged: { addListener: () => {} },
  },
};

// ---- window --------------------------------------------------------------
const postedMessages = [];
const location = { pathname: "/", href: "https://www.youtube.com/" };
function nav(pathname) {
  location.pathname = pathname;
  location.href = "https://www.youtube.com" + pathname;
}

const windowMock = {
  addEventListener: () => {},
  postMessage: (msg) => postedMessages.push(msg),
  AudioContext: FakeAudioContext,
};

const sandbox = {
  chrome: chromeMock,
  window: windowMock,
  document: documentMock,
  location,
  setTimeout: setTimeoutMock,
  clearTimeout: clearMock,
  setInterval: setIntervalMock,
  clearInterval: clearMock,
  requestAnimationFrame: rafMock,
  cancelAnimationFrame: clearMock,
  getComputedStyle: () => ({ position: "static" }),
  Math,
  Date: FakeDate,
  console: { log: () => {}, warn: () => {}, error: () => {} },
};
windowMock.location = location;

// ---- load the real content.js -------------------------------------------
vm.createContext(sandbox);
vm.runInContext(SRC, sandbox);

function rot() {
  return parseFloat(container.style._props["--rot"] || "0");
}
function over() {
  return parseFloat(container.style._props["--over"] || "0");
}
function degrading() {
  return container.classList.contains("shorts-rot");
}
function countNow() {
  return store.count;
}
function noiseInDom() {
  return container.children.some((c) => c.className === "shorts-rot-noise");
}

// Drive watching one short to completion (poll detects it, dwell counts it).
let idn = 0;
function watchOneShort() {
  nav("/shorts/vid" + ++idn);
  tick(300); // poll interval fires onLocationCheck -> new id -> dwell starts
  tick(850); // dwell elapses -> increment
}

// ==========================================================================
console.log("\nShorts Rot — behavioral tests\n");

// Initial load already ran onLocationCheck on "/", so we start clean.
console.log("counting + daily reset:");
check("starts at count 0 after load", store.count === 0);

for (let i = 0; i < 5; i++) watchOneShort();
check("5 shorts counted", countNow() === 5);
check("no degradation at 5 (clean threshold)", degrading() === false && rot() === 0);

watchOneShort(); // 6th
check("6 shorts counted", countNow() === 6);
check("degradation active after 5", degrading() === true);
check("rot ~0.1 at 6 shorts (steeper ramp)", Math.abs(rot() - 0.1) < 1e-6);
check("no overdrive yet at 6 (over=0)", over() === 0);

console.log("\nnew curve: max-feel at 15, overdrive 15→25:");
while (countNow() < 15) watchOneShort();
check("reaches 15", countNow() === 15);
check("rot maxed at 1.0 by 15 (old max hits earlier)", Math.abs(rot() - 1) < 1e-6);
check("over still 0 at 15 (overdrive not begun)", Math.abs(over()) < 1e-6);

while (countNow() < 20) watchOneShort();
check("over ~0.4 at 20 (mid overdrive)", Math.abs(over() - 0.4) < 1e-6);
check("rot stays capped at 1.0 in overdrive", Math.abs(rot() - 1) < 1e-6);

while (countNow() < 25) watchOneShort();
check("reaches 25", countNow() === 25);
check("over maxed ~0.8 at 25 (severity 1.8)", Math.abs(over() - 0.8) < 1e-6);

watchOneShort(); // try to exceed
check("count never exceeds 25", countNow() === 25);
check("over stays ~0.8 past 25", Math.abs(over() - 0.8) < 1e-6);

console.log("\nPerlin noise overlay + audio degradation engaged:");
check("noise canvas present while degrading", noiseInDom() === true);
check("audio graph was tapped (MediaElementSource created)", mockAudio.sources === 1);
check(
  "audio is muffled (lowpass well below 22kHz)",
  mockAudio.lowpass && mockAudio.lowpass.frequency.value < 1000
);
check("distortion curve applied", mockAudio.shaper && mockAudio.shaper.curve !== null);

console.log("\nreal quality forcing (MAIN-world bridge):");
const fq = postedMessages.filter(
  (m) => m && m.source === "shorts-rot" && m.type === "force-quality"
);
check("force-quality messages were posted at high intensity", fq.length > 0);
check("force-quality carries a level 0..1", fq.every((m) => m.level > 0.25 && m.level <= 1));

console.log("\nShorts-only: leaving a short tears effects down + restores audio:");
nav("/watch?v=abc123");
tick(300); // poll detects we left shorts
check("no degradation on /watch", degrading() === false);
check("--rot cleared on /watch", container.style._props["--rot"] === undefined);
check("--over cleared on /watch", container.style._props["--over"] === undefined);
check("video transform cleared on /watch", video.style.transform === "");
check("noise canvas removed on /watch", noiseInDom() === false);
check(
  "audio neutralized on /watch (lowpass back to 22kHz)",
  mockAudio.lowpass && mockAudio.lowpass.frequency.value === 22000
);

console.log("\ndaily reset:");
FAKE_DAY = "2026-06-28"; // next day
nav("/shorts/newday1");
tick(300); // poll -> rollDayIfNeeded resets to 0
check("count resets to 0 on a new day", countNow() === 0);
tick(850); // dwell -> first short of new day
check("new day counts from 1", countNow() === 1);
check("clean again at start of new day", degrading() === false);

console.log("\nfast-skip is not counted (dwell):");
const before = countNow();
nav("/shorts/flick1");
tick(300); // poll sees it, dwell starts
nav("/shorts/flick2"); // navigate away BEFORE dwell completes
tick(300);
nav("/shorts/flick3");
tick(100); // still under dwell for flick3
check("flicked-past shorts before dwell not counted", countNow() === before);

// ==========================================================================
console.log("\n----------------------------------------");
if (failures.length === 0) {
  console.log(`ALL PASSED (${passed} checks)`);
  process.exit(0);
} else {
  console.log(`${passed} passed, ${failures.length} FAILED:`);
  failures.forEach((f) => console.log("  - " + f));
  process.exit(1);
}
