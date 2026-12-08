// Synthesised sound only: every effect is built with WebAudio oscillators and
// filtered noise, so the game ships no audio files and makes no network request.
// Audio starts only after a user gesture (the start press), as browsers require.

export function createAudio() {
  let context = null;
  let muted = false;
  let crowdGain = null;
  let crowdSource = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, vol, filterFreq) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    /** Call from a user gesture so the browser unlocks audio. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (muted && crowdGain !== null) crowdGain.gain.value = 0;
      else if (crowdGain !== null) crowdGain.gain.value = 0.035;
    },
    isMuted() {
      return muted;
    },
    kick() {
      tone(150, 0.12, 'sine', 0.5, 45);
      noise(0.06, 0.25, 900);
    },
    pass() {
      tone(320, 0.07, 'triangle', 0.22, 220);
    },
    click() {
      tone(660, 0.05, 'square', 0.12);
    },
    whistle(long) {
      const ctx = ensure();
      if (ctx === null || muted) return;
      tone(2350, long ? 0.7 : 0.28, 'square', 0.1);
      setTimeout(() => tone(2350, long ? 0.7 : 0.28, 'square', 0.1), long ? 750 : 320);
    },
    goalCheer() {
      noise(1.6, 0.5, 1200);
      tone(523, 0.5, 'triangle', 0.16, 784);
      tone(659, 0.5, 'triangle', 0.14, 988);
    },
    startCrowd() {
      const ctx = ensure();
      if (ctx === null || muted || crowdSource !== null) return;
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
      crowdSource = ctx.createBufferSource();
      crowdSource.buffer = buffer;
      crowdSource.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.035;
      crowdSource.connect(filter).connect(crowdGain).connect(ctx.destination);
      crowdSource.start();
    },
    cheerBurst() {
      const ctx = ensure();
      if (ctx === null || muted || crowdGain === null) return;
      crowdGain.gain.setValueAtTime(0.16, ctx.currentTime);
      crowdGain.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 1.8);
    },
  };
}
