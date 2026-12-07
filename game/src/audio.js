// All sound is synthesised with WebAudio: no audio files, nothing fetched. The
// audio context is created lazily on the first user gesture (browsers block sound
// before one), and every effect is a short envelope over an oscillator or filtered
// noise. Muted state lives here so the menu, the loop and the pause screen agree.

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
      // A low looped noise bed for the crowd, kept quiet until a goal lifts it.
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      crowdSource = context.createBufferSource();
      crowdSource.buffer = buffer;
      crowdSource.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.012;
      crowdSource.connect(filter).connect(crowdGain).connect(context.destination);
      crowdSource.start();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, vol, freq) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    /** Call from any user gesture so the browser lets sound start. */
    unlock() {
      ensure();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.012;
      return muted;
    },
    /** The crowd bed swells for `seconds` after a goal, then settles back. */
    cheer(seconds) {
      if (muted || !crowdGain || !context) return;
      const now = context.currentTime;
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
      crowdGain.gain.linearRampToValueAtTime(0.09, now + 0.15);
      crowdGain.gain.linearRampToValueAtTime(0.012, now + seconds);
    },
    kick(power) {
      tone(150 + power * 60, 0.09, 'sine', 0.5, 60);
      noise(0.06, 0.25, 900);
    },
    pass() {
      tone(220, 0.06, 'sine', 0.3, 140);
    },
    tackle() {
      noise(0.1, 0.3, 500);
      tone(90, 0.08, 'square', 0.12, 50);
    },
    whistle(blasts) {
      for (let i = 0; i < blasts; i += 1) {
        const at = i * 0.28;
        window.setTimeout(() => tone(2350, 0.22, 'square', 0.12), at * 1000);
      }
    },
    goalHorn() {
      tone(392, 0.7, 'sawtooth', 0.16, 392);
      tone(523, 0.7, 'sawtooth', 0.12, 523);
      noise(0.9, 0.35, 1200);
    },
    post() {
      tone(620, 0.16, 'triangle', 0.4, 380);
    },
    click() {
      tone(660, 0.05, 'sine', 0.18);
    },
  };
}
