# Shorts Rot

A Chrome extension that **progressively degrades your YouTube Shorts experience the more Shorts you watch** — a self-imposed deterrent against doom-scrolling. Regular videos (`/watch`) are never touched. Shorts only.

## How it works

- Counts the Shorts you actually look at (a short must stay on screen ~0.8s before it counts, so fast skips don't inflate the tally).
- **Clean until 5** Shorts. From the 6th onward the experience gets progressively worse. It reaches heavy corruption by **15**, then keeps escalating into **overdrive** all the way to **25**, where it tops out (it never gets worse than that).
- **Resets daily** — every new day (your local clock) starts fresh at 0.
- Runs **silently** — no popup, no badge, no UI. Only the `storage` permission, no network calls.

As your count climbs, it ramps up five kinds of degradation:

1. **Quality reduction** — forces the player to real low resolution (down to 144p) *and* layers a CSS blur/desaturate on top so the low-quality look is guaranteed even when YouTube tries to re-upgrade the stream.
2. **Glitch** — RGB color split, slice/tearing displacement, scanline veil, and random hard glitch *bursts* that get more frequent as the count rises.
3. **Jitter** — constant micro-shaking of the video plus occasional playback micro-stutters (brief pauses) at higher counts.
4. **Perlin-noise overlay** — an animated, flowing noise/static layer (with random horizontal tear bands) that fades in over the video and intensifies as the count climbs.
5. **Audio degradation** — taps the audio through Web Audio and progressively muffles it (lowpass), distorts/clips it, and adds rhythmic dropouts/stutter. It fully restores to normal the moment you leave Shorts.

### The intensity curve

```
severity
1.8 |              ___/25  (overdrive — even worse than before)
1.0 |        __/15        (heavy corruption — the "old max")
    |     _/
0.0 |___/5________________________
     5    10    15    20    25  shorts
```

## Install (load unpacked)

1. Open `chrome://extensions` in Chrome.
2. Toggle **Developer mode** on (top right).
3. Click **Load unpacked** and select this folder.
4. Open YouTube and watch some Shorts.

See **[INSTALL.md](INSTALL.md)** for a full step-by-step guide, screenshots-worth of detail, testing shortcuts, and troubleshooting.

## Files

- `manifest.json` — MV3 config; injects the two content scripts on `www.youtube.com`.
- `content.js` — the brain: short detection, daily-reset counting, and all effect orchestration including the Perlin-noise overlay and the Web Audio degradation graph (isolated world).
- `player-bridge.js` — tiny MAIN-world bridge that forces real low quality via YouTube's internal player API.
- `styles.css` — the glitch / jitter / pixelation / noise styling, scaled by the `--rot` and `--over` CSS variables.

## Testing tips

You don't have to watch 25 Shorts to see the effect. Open the YouTube DevTools console and set the count directly:

```js
chrome.storage.local.set({ day: new Date().toLocaleDateString('en-CA'), count: 20 });
```

Then open a Short. Useful values:
- `count: 10` — clearly degraded (about half the ramp).
- `count: 15` — heavy corruption: blur, glitch, jitter, forced low-res, muffled/distorted audio, visible noise.
- `count: 25` — full **overdrive**: even heavier everything, frequent glitch bursts, strong noise, harsh stuttering audio.
- `count: 0` — back to clean.

Changing your system date to the next day (or editing the stored `day`) triggers the daily reset.

## Tests

The core logic (counting, daily reset, the new overdrive curve, Shorts-only teardown, quality forcing, dwell-based fast-skip filtering, plus the Perlin-noise overlay and audio-graph build/neutralize lifecycle) has a headless behavioral test that runs the real `content.js` in a Node sandbox with a mock DOM, fake clock, and mock Web Audio/canvas — no browser required:

```sh
node tests/harness.test.js
```

## Notes

- Forcing *real* low quality is best-effort: YouTube can override it, which is exactly why the always-works CSS blur is layered on top.
- The audio degradation is a best-effort Web Audio tap on the player; in the rare case YouTube taints the stream it's skipped silently (visuals still degrade). It's **neutralized**, not torn down, when you leave Shorts (a media source node can't be recreated for the same element), so `/watch` audio returns to normal.
- All timers, the noise overlay, and visual effects are torn down the moment you navigate away from a Short, so regular videos stay pristine.
