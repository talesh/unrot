// player-bridge.js — runs in the page's MAIN world so it can call YouTube's
// internal player methods (which only exist on the real page objects, not in
// the content script's isolated world).
//
// It listens for messages from content.js and forces the player to a low
// quality level. YouTube may re-upgrade quality on its own, so content.js
// re-sends this on every new short / interval tick while degradation is active.
(function () {
  "use strict";

  // Quality identifiers YouTube understands, from worst to best.
  // We pick one based on how corrupted things should be.
  function qualityForLevel(level) {
    // level is 0..1 (the "rot" intensity).
    if (level >= 0.75) return "tiny"; // 144p
    if (level >= 0.4) return "small"; // 240p
    return "medium"; // 360p
  }

  function forceQuality(level) {
    var player = document.getElementById("movie_player");
    if (!player) return;
    // content.js sends min(severity, 1); clamp defensively.
    level = Math.max(0, Math.min(1, level));
    var q = qualityForLevel(level);
    try {
      if (typeof player.setPlaybackQualityRange === "function") {
        player.setPlaybackQualityRange(q, q);
      }
      if (typeof player.setPlaybackQuality === "function") {
        player.setPlaybackQuality(q);
      }
    } catch (e) {
      // Player API shape can change; degrade silently — the CSS fallback
      // in styles.css still guarantees a visible quality drop.
    }
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.source !== "shorts-rot") return;
    if (data.type === "force-quality") {
      forceQuality(typeof data.level === "number" ? data.level : 1);
    }
  });
})();
