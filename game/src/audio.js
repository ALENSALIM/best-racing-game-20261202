// audio.js — every sound in Cliffside Circuit is synthesized with WebAudio:
// engine hum pitched by speed, boost whoosh, checkpoint chime, lap jingle,
// wall thud, overtake blip, countdown beeps, GO tone and finish fanfare.
// No audio files. Audio starts only after the first user gesture; M mutes.
export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    engineFilter: null,
    master: null,
  };

  audio.ensure = () => {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(audio.ctx.destination);
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 55;
      audio.engineFilter = audio.ctx.createBiquadFilter();
      audio.engineFilter.type = 'lowpass';
      audio.engineFilter.frequency.value = 420;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(audio.engineFilter);
      audio.engineFilter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
    } catch (err) {
      audio.ctx = null;
    }
  };

  audio.setMuted = (muted) => {
    audio.muted = muted;
    if (audio.master && audio.ctx) {
      audio.master.gain.setTargetAtTime(muted ? 0 : 0.5, audio.ctx.currentTime, 0.02);
    }
  };

  audio.engine = (speed01, boosting, racing) => {
    if (!audio.ctx || !audio.engineGain) return;
    const target = racing ? 0.05 + speed01 * 0.075 : 0;
    audio.engineGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
    const freq = 52 + speed01 * 165 + (boosting ? 45 : 0);
    audio.engineOsc.frequency.setTargetAtTime(freq, audio.ctx.currentTime, 0.06);
    audio.engineFilter.frequency.setTargetAtTime(380 + speed01 * 900, audio.ctx.currentTime, 0.08);
  };

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.22, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
    const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 900;
    const gain = audio.ctx.createGain();
    gain.gain.value = vol || 0.25;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t0);
  }

  audio.beep = (freq = 440, dur = 0.12) => tone(freq, dur, 'square', 0.16);
  audio.goTone = () => tone(880, 0.4, 'square', 0.2, 0, 1320);
  // Short ascending arpeggio when the lights go out and the race starts.
  audio.startJingle = () => { tone(392, 0.1, 'triangle', 0.2); tone(523, 0.1, 'triangle', 0.2, 0.09); tone(659, 0.16, 'triangle', 0.22, 0.18); };
  audio.chime = () => { tone(660, 0.12, 'sine', 0.2); tone(990, 0.18, 'sine', 0.18, 0.09); };
  audio.jingle = () => { tone(523, 0.12, 'triangle', 0.22); tone(659, 0.12, 'triangle', 0.22, 0.11); tone(784, 0.22, 'triangle', 0.24, 0.22); };
  audio.thud = () => noise(0.16, 0.5, 220);
  audio.whoosh = () => noise(0.7, 0.3, 1400);
  audio.blip = () => tone(1150, 0.09, 'sine', 0.18, 0, 1600);
  audio.fanfare = () => {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((n, i) => tone(n, 0.22, 'triangle', 0.22, i * 0.14));
  };

  return audio;
}
