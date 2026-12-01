// Synthesized sounds only (WebAudio, no audio files): short oscillator notes
// for planting, watering, harvesting and coins, and a little arpeggio when a
// new season arrives. The context is created on the first user gesture, and
// M toggles mute.

export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function note(freq, start, length, type, volume) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + length + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    click() {
      note(660, 0, 0.07, 'sine', 0.12);
    },
    plant() {
      note(392, 0, 0.1, 'triangle', 0.16);
      note(523, 0.07, 0.12, 'triangle', 0.14);
    },
    water() {
      note(880, 0, 0.09, 'sine', 0.08);
      note(740, 0.08, 0.09, 'sine', 0.08);
      note(620, 0.16, 0.12, 'sine', 0.08);
    },
    harvest() {
      note(523, 0, 0.1, 'triangle', 0.16);
      note(659, 0.08, 0.1, 'triangle', 0.16);
      note(784, 0.16, 0.16, 'triangle', 0.16);
    },
    coin() {
      note(988, 0, 0.09, 'sine', 0.14);
      note(1319, 0.07, 0.14, 'sine', 0.12);
    },
    buy() {
      note(784, 0, 0.08, 'sine', 0.12);
      note(1047, 0.06, 0.12, 'sine', 0.12);
    },
    error() {
      note(180, 0, 0.14, 'square', 0.06);
    },
    weed() {
      note(300, 0, 0.08, 'triangle', 0.1);
      note(240, 0.07, 0.1, 'triangle', 0.1);
    },
    dayEnd() {
      note(440, 0, 0.1, 'sine', 0.1);
      note(554, 0.09, 0.1, 'sine', 0.1);
    },
    season() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => note(freq, i * 0.11, 0.18, 'triangle', 0.15));
    },
    rain() {
      note(1200, 0, 0.1, 'sine', 0.05);
      note(1500, 0.1, 0.1, 'sine', 0.05);
      note(1800, 0.2, 0.14, 'sine', 0.05);
    },
  };
}
