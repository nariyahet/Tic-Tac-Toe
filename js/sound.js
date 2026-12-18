(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.TicTacToeSound = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createSoundController() {
    let ctx = null;
    let muted = false;

    function getContext() {
      if (muted) return null;
      if (typeof window === "undefined") return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) {
        try {
          ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function playTone(freq, duration, type, volume, delay) {
      const audio = getContext();
      if (!audio) return;
      const startTime = audio.currentTime + (delay || 0);
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(volume || 0.08, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(audio.destination);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    }

    return {
      isMuted() {
        return muted;
      },
      setMuted(value) {
        muted = Boolean(value);
      },
      playMove(mark) {
        if (mark === "O") {
          playTone(523.25, 0.08, "sine", 0.07, 0);
        } else {
          playTone(440, 0.08, "triangle", 0.07, 0);
        }
      },
      playWin() {
        playTone(523.25, 0.14, "sine", 0.08, 0);
        playTone(659.25, 0.14, "sine", 0.08, 0.09);
        playTone(783.99, 0.24, "sine", 0.09, 0.18);
      },
      playDraw() {
        playTone(392, 0.12, "sine", 0.06, 0);
        playTone(349.23, 0.18, "sine", 0.06, 0.1);
      },
      playReset() {
        playTone(330, 0.06, "sine", 0.04, 0);
      },
    };
  }

  return { createSoundController };
});
