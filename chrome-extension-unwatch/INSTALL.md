# Installing Shorts Rot

Shorts Rot is an **unpacked** Chrome extension — there's no Web Store listing, so you load the folder directly in Developer mode. It works in any Chromium-based browser (Chrome, Edge, Brave, Arc, Opera). It takes about a minute.

---

## 1. Get the files

Make sure you have this whole folder on your computer. It must contain at least these files (all at the top level — don't nest them):

```
chrome-extension-unwatch/
├── manifest.json      ← Chrome reads this first
├── content.js
├── player-bridge.js
├── styles.css
├── README.md
└── INSTALL.md
```

> If you downloaded a ZIP, **unzip it first**. Chrome cannot load a `.zip` directly — it needs the extracted folder.

---

## 2. Open the Extensions page

In Chrome, do **one** of:

- Type `chrome://extensions` in the address bar and press Enter, **or**
- Menu (⋮, top-right) → **Extensions** → **Manage Extensions**.

> Other browsers: Edge → `edge://extensions`, Brave → `brave://extensions`. Same steps from there.

---

## 3. Turn on Developer mode

Flip the **Developer mode** toggle in the **top-right corner** of the Extensions page. New buttons appear once it's on.

---

## 4. Load the extension

1. Click **Load unpacked** (top-left).
2. In the file picker, select the **`chrome-extension-unwatch` folder itself** (the folder that contains `manifest.json`) — not a file inside it, and not its parent.
3. Click **Select / Open**.

You should now see a **Shorts Rot** card on the Extensions page with version `1.0.0`. That's it — it's live.

> There is intentionally **no toolbar icon, popup, or badge** — the extension runs silently. The card on the Extensions page is the only sign it's installed.

---

## 5. Confirm it's working

1. Open **https://www.youtube.com** and play a normal video (`/watch?...`). It should look and **sound completely normal** — Shorts Rot never touches regular videos.
2. Open **Shorts** and scroll through them. The first **5 are clean**. From the **6th onward** the picture starts to subtly blur/glitch. By around **15** it's heavily corrupted (heavy blur, frequent glitch flashes, jitter, forced low resolution, animated noise overlay, and muffled/distorted audio), and from 15 to **25** it pushes into **overdrive** — even worse — before topping out at 25.
3. It **resets to clean every day** (your local clock).

### Don't want to watch 25 Shorts to test it?

You can jump the counter straight to a high value:

1. While on a YouTube tab, open DevTools (`F12` or `Cmd/Ctrl+Shift+I`) → **Console**.
2. Paste and run:
   ```js
   chrome.storage.local.set({ day: new Date().toLocaleDateString('en-CA'), count: 24 });
   ```
3. Open a Short — it should be heavily corrupted almost immediately.

Useful values:
- `count: 15` → heavy corruption (blur, glitch, jitter, low-res, noise overlay, muffled+distorted audio)
- `count: 20` → into overdrive
- `count: 25` → full overdrive (maximum intensity, harsh stuttering audio)
- `count: 8`  → mild, early-stage degradation
- `count: 0`  → back to clean

To simulate the **daily reset**, set `day` to a past date and reload:
```js
chrome.storage.local.set({ day: '2000-01-01', count: 20 });  // then reload — next short resets to 0
```

---

## Updating the extension after editing files

If you change any of the source files, go back to `chrome://extensions` and click the **circular reload arrow** ⟳ on the Shorts Rot card. Then **refresh** any open YouTube tab so the new content scripts inject.

---

## Removing it

On `chrome://extensions`, click **Remove** on the Shorts Rot card. To also wipe the saved counter, that's automatic — uninstalling clears the extension's storage.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| **"Manifest file is missing or unreadable"** | You selected the wrong folder. Pick the folder that *directly contains* `manifest.json`. |
| **Nothing happens on Shorts** | (a) You may be under 6 Shorts today — it's clean until 5. (b) Reload the extension (⟳) and **refresh the YouTube tab** — content scripts only inject on fresh page loads. |
| **Effects appear on normal videos** | They shouldn't. Make sure you're actually on a `/shorts/...` URL; the `/watch` page is excluded by design. If you just navigated from a Short, give it a moment — effects tear down on navigation. |
| **Quality doesn't drop to 144p** | YouTube can re-upgrade the real stream; the extension re-forces it every few seconds, and the CSS blur guarantees a low-quality *look* regardless. This is expected best-effort behavior. |
| **Audio isn't degrading** | The audio tap is best-effort. If the browser blocks it (rare cross-origin cases) it's skipped silently and the visuals still degrade. The audio also needs the tab to have been interacted with (autoplay policy). |
| **Audio sounds wrong on normal videos** | It shouldn't — the audio graph is neutralized off Shorts. If you ever notice it, refresh the tab; the tap resets to transparent. |
| **Counter won't reset / stuck** | Run `chrome.storage.local.set({ day: new Date().toLocaleDateString('en-CA'), count: 0 })` in the Console on a YouTube tab, then reload. |
| **Edited files but no change** | You must click the reload ⟳ on the extension card **and** refresh the YouTube tab. |

---

## What it can and can't see (privacy)

- It requests a single permission: **`storage`** (to remember today's count). No network/host data permissions beyond running its scripts on `www.youtube.com`.
- It makes **no network requests**, sends **no analytics**, and stores only `{ day, count }` locally on your machine.
- The audio degradation processes sound locally in your browser via the Web Audio API — nothing is recorded, captured, or sent anywhere.
