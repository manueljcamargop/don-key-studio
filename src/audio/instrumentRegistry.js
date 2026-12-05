import { INSTRUMENT_ENGINES } from '../state/constants.js';

/**
 * Modular Instrument Engine Registry.
 * - 'don-key-gm': Active SF3 SoundFont engine (136 MuseScore General 0.2 sounds + custom SF2/SF3).
 * - 'mj-synth': Modular slot ready for manueljcamargop/MJ-Synth integration.
 *   Provides a clean subtractive dual-oscillator Web Audio preview synth so tracks
 *   switched to the MJ-Synth slot remain playable while clearly indicating modular slot readiness.
 */
export class MJSynthSlotEngine {
  constructor() {
    this.id = 'mj-synth';
    this.name = 'MJ-Synth (Slot modular)';
    this.voices = new Map();
    this.params = {
      waveform: 'sawtooth',
      cutoff: 2400,
      resonance: 3.2,
      attack: 0.015,
      release: 0.35,
      detune: 10
    };
  }

  noteOn(ctx, destNode, track, pitch, velocity = 100) {
    if (!ctx || !destNode) return;
    const key = `${track.id}:${pitch}`;
    this.noteOff(ctx, track, pitch);

    const freq = 440 * Math.pow(2, (pitch - 69) / 12);
    const now = ctx.currentTime;
    const gainVal = Math.max(0.02, (velocity / 127) * 0.36);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc1.type = this.params.waveform;
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 0.5, now);
    osc1.detune.setValueAtTime(this.params.detune, now);
    osc2.detune.setValueAtTime(-this.params.detune, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(12000, this.params.cutoff), now);
    filter.Q.setValueAtTime(this.params.resonance, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainVal, now + this.params.attack);
    env.gain.exponentialRampToValueAtTime(gainVal * 0.65, now + this.params.attack + 0.18);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    env.connect(destNode);

    osc1.start(now);
    osc2.start(now);

    this.voices.set(key, {
      stop: (t) => {
        const te = Math.max(now + 0.01, t);
        try {
          env.gain.cancelScheduledValues(te);
          env.gain.setValueAtTime(Math.max(0.0001, env.gain.value || gainVal * 0.5), te);
          env.gain.exponentialRampToValueAtTime(0.0001, te + this.params.release);
          osc1.stop(te + this.params.release + 0.03);
          osc2.stop(te + this.params.release + 0.03);
        } catch (_) {}
      }
    });
  }

  noteOff(ctx, track, pitch) {
    const key = `${track.id}:${pitch}`;
    const v = this.voices.get(key);
    if (v && ctx) {
      v.stop(ctx.currentTime);
      this.voices.delete(key);
    }
  }

  stopAll(ctx) {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const v of this.voices.values()) v.stop(now);
    this.voices.clear();
  }
}

export class InstrumentRegistry {
  constructor(sf3Engine) {
    this.sf3Engine = sf3Engine;
    this.mjSynthSlot = new MJSynthSlotEngine();
    this.engines = new Map([
      ['don-key-gm', { meta: INSTRUMENT_ENGINES[0], instance: sf3Engine }],
      ['mj-synth', { meta: INSTRUMENT_ENGINES[1], instance: this.mjSynthSlot }]
    ]);
  }

  list() {
    return Array.from(this.engines.values()).map((e) => e.meta);
  }

  /** Hook allowing future drop-in registration of manueljcamargop/MJ-Synth */
  registerEngine(id, meta, instance) {
    this.engines.set(id, { meta, instance });
  }
}

export default InstrumentRegistry;
