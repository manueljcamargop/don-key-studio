import { WorkletSynthesizer } from 'spessasynth_lib';
import processorSource from 'spessasynth_lib/dist/spessasynth_processor.min.js?raw';

/**
 * Fallback polyphonic Web Audio synthesizer used immediately while a .sf3 file
 * is fetching/decoding or if AudioWorklet is unavailable, plus offline export helper.
 */
export function triggerFallbackVoice(ctx, destNode, {
  pitch,
  velocity = 100,
  startTime = ctx.currentTime,
  duration = null,
  isDrum = false,
  program = 0,
  familyIndex = 0
}) {
  const velGain = Math.max(0.02, (velocity / 127) * 0.42);
  const t0 = Math.max(ctx.currentTime, startTime);

  if (isDrum) {
    return triggerFallbackDrum(ctx, destNode, pitch, velGain, t0);
  }

  const freq = 440 * Math.pow(2, (pitch - 69) / 12);
  const env = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';

  // Timbre heuristic by GM family
  let type1 = 'triangle';
  let type2 = 'sine';
  let detune = 4;
  let attack = 0.008;
  let decay = 0.35;
  let sustain = 0.45;
  let release = 0.25;
  let cutoff = Math.min(9000, freq * 6);

  if (familyIndex === 0) { // Pianos
    type1 = 'triangle'; type2 = 'sawtooth'; detune = 3; attack = 0.005; decay = 0.55; sustain = 0.22; release = 0.3; cutoff = Math.min(6000, freq * 5);
  } else if (familyIndex === 2) { // Órganos
    type1 = 'sine'; type2 = 'triangle'; detune = 2; attack = 0.015; decay = 0.1; sustain = 0.85; release = 0.12; cutoff = 4800;
  } else if (familyIndex === 3) { // Guitarras
    type1 = 'sawtooth'; type2 = 'triangle'; detune = 5; attack = 0.004; decay = 0.4; sustain = 0.18; release = 0.22; cutoff = Math.min(4200, freq * 4.5);
  } else if (familyIndex === 4) { // Bajos
    type1 = 'triangle'; type2 = 'sawtooth'; detune = 2; attack = 0.005; decay = 0.28; sustain = 0.5; release = 0.14; cutoff = Math.min(1800, freq * 4);
  } else if (familyIndex === 5 || familyIndex === 6 || familyIndex === 11) { // Cuerdas / Ensamble / Pads
    type1 = 'sawtooth'; type2 = 'sawtooth'; detune = 12; attack = 0.14; decay = 0.3; sustain = 0.72; release = 0.55; cutoff = 3000;
  } else if (familyIndex === 7 || familyIndex === 8 || familyIndex === 9) { // Metales / Lengüetas / Flautas
    type1 = 'sawtooth'; type2 = 'triangle'; detune = 6; attack = 0.04; decay = 0.2; sustain = 0.68; release = 0.2; cutoff = 3800;
  } else if (familyIndex === 10) { // Synth Lead
    type1 = 'sawtooth'; type2 = 'square'; detune = 9; attack = 0.01; decay = 0.2; sustain = 0.7; release = 0.18; cutoff = 5500;
  } else if (program >= 8 && program <= 15) { // Percusión cromática
    type1 = 'sine'; type2 = 'triangle'; detune = 0; attack = 0.002; decay = 0.35; sustain = 0.05; release = 0.25; cutoff = 7000;
  }

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const mix2 = ctx.createGain();
  osc1.type = type1;
  osc2.type = type2;
  osc1.frequency.setValueAtTime(freq, t0);
  osc2.frequency.setValueAtTime(freq, t0);
  osc2.detune.setValueAtTime(detune, t0);
  mix2.gain.value = 0.32;

  filter.frequency.setValueAtTime(cutoff, t0);
  filter.Q.value = 1.2;

  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(velGain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, velGain * sustain), t0 + attack + decay);

  osc1.connect(filter);
  osc2.connect(mix2);
  mix2.connect(filter);
  filter.connect(env);
  env.connect(destNode);

  osc1.start(t0);
  osc2.start(t0);

  let stopped = false;
  const stopAt = (endTime) => {
    if (stopped) return;
    stopped = true;
    const te = Math.max(t0 + 0.01, endTime);
    try {
      env.gain.cancelScheduledValues(te);
      env.gain.setValueAtTime(Math.max(0.0001, env.gain.value || velGain * sustain), te);
      env.gain.exponentialRampToValueAtTime(0.0001, te + release);
      osc1.stop(te + release + 0.03);
      osc2.stop(te + release + 0.03);
    } catch (_) {
      // ignore if already stopped
    }
  };

  if (duration !== null && duration !== undefined) {
    stopAt(t0 + Math.max(0.04, duration));
  }

  return { stop: stopAt };
}

function triggerFallbackDrum(ctx, destNode, pitch, velGain, t0) {
  const g = ctx.createGain();
  g.connect(destNode);

  // Kick (35, 36)
  if (pitch === 35 || pitch === 36) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t0);
    osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.12);
    g.gain.setValueAtTime(velGain * 1.4, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + 0.3);
    return { stop() {} };
  }

  // Snare / Clap (37, 38, 39, 40)
  if (pitch >= 37 && pitch <= 40) {
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = pitch === 39 ? 1100 : 800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(velGain * 0.9, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(destNode);
    noise.start(t0);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t0);
    osc.frequency.exponentialRampToValueAtTime(110, t0 + 0.08);
    g.gain.setValueAtTime(velGain * 0.7, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + 0.16);
    return { stop() {} };
  }

  // Hi-hat / Cymbals (42, 44, 46, 49, 51, 52, 55, 57, 59)
  if ([42, 44, 46, 49, 51, 52, 53, 55, 57, 59].includes(pitch)) {
    const isOpen = [46, 49, 51, 52, 55, 57, 59].includes(pitch);
    const dur = isOpen ? 0.45 : 0.08;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = isOpen ? 5200 : 7200;
    g.gain.setValueAtTime(velGain * 0.55, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    noise.connect(hp);
    hp.connect(g);
    noise.start(t0);
    return { stop() {} };
  }

  // Toms / Congas / Bongos / Other percussion
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  const baseF = 85 + ((pitch - 41) * 14);
  osc.frequency.setValueAtTime(Math.max(70, baseF * 1.4), t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(55, baseF * 0.7), t0 + 0.18);
  g.gain.setValueAtTime(velGain * 0.9, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + 0.24);
  return { stop() {} };
}

/**
 * SpessaSynth WorkletSynthesizer manager for on-demand .sf3 soundfonts + custom .sf2/.sf3
 */
export class SF3Engine {
  constructor() {
    this.ctx = null;
    this.synth = null;
    this.ready = false;
    this.initializing = null;
    this.workletFailed = false;
    this.loadedFiles = new Set(); // file keys loaded into soundBankManager
    this.loadingPromises = new Map(); // file -> Promise<boolean>
    this.customBanks = new Map(); // trackId -> { id, bankOffset, name, presetProgram, isDrum }
    this.customCounter = 1;
    this.channelConnections = new Map(); // ch -> AudioNode
    this.activeFallbackVoices = new Map(); // `${trackId}:${pitch}` -> { stop }
    this.onStatusChange = null;
    this.soundStatus = new Map(); // file -> 'loading' | 'ready' | 'error'
    this.bankQueue = Promise.resolve();
  }

  enqueueBankOp(fn) {
    const run = this.bankQueue.then(fn, fn);
    this.bankQueue = run.catch(() => {});
    return run;
  }

  async init(audioContext) {
    if (this.ready && this.ctx === audioContext) return true;
    if (this.initializing) return this.initializing;

    this.ctx = audioContext;
    this.initializing = (async () => {
      try {
        if (!audioContext.audioWorklet) {
          throw new Error('AudioWorklet no disponible en este navegador');
        }
        const blob = new Blob([processorSource], { type: 'application/javascript' });
        const blobUrl = URL.createObjectURL(blob);
        try {
          await audioContext.audioWorklet.addModule(blobUrl);
        } finally {
          URL.revokeObjectURL(blobUrl);
        }

        this.synth = new WorkletSynthesizer(audioContext, {
          eventsEnabled: true,
          convolverMode: false
        });
        await this.synth.isReady;

        // Keep main output connected to a silent sink so Chromium always pulls the worklet
        // while audible per-channel audio flows through connectChannel(trackStripInput, ch).
        const silentSink = audioContext.createGain();
        silentSink.gain.value = 0;
        this.synth.connect(silentSink);
        silentSink.connect(audioContext.destination);

        // Disable internal synth reverb/chorus so MJ Reverb controls ambience cleanly
        for (let ch = 0; ch < 16; ch++) {
          this.synth.controllerChange(ch, 91, 0);
          this.synth.controllerChange(ch, 93, 0);
          this.synth.controllerChange(ch, 7, 127);
          this.synth.controllerChange(ch, 10, 64);
        }

        this.ready = true;
        this.workletFailed = false;
        this.lastError = null;
        return true;
      } catch (err) {
        this.lastError = String(err?.message || err);
        console.error('[Don-Key Studio] SF3 WorkletSynthesizer fallback activado:', err);
        this.workletFailed = true;
        this.ready = false;
        return false;
      } finally {
        this.initializing = null;
      }
    })();

    return this.initializing;
  }

  connectChannelTo(channel, targetNode) {
    if (!this.ready || !this.synth || channel < 0 || channel > 15) return;
    const prev = this.channelConnections.get(channel);
    if (prev === targetNode) return;
    if (prev) {
      try {
        this.synth.disconnectChannel(prev, channel);
      } catch (_) {}
    }
    try {
      this.synth.connectChannel(targetNode, channel);
      this.channelConnections.set(channel, targetNode);
    } catch (err) {
      console.warn('[SF3Engine] connectChannel error:', err);
    }
  }

  getFileStatus(file) {
    if (this.loadedFiles.has(file)) return 'ready';
    return this.soundStatus.get(file) || 'idle';
  }

  async ensureSoundLoaded(sound) {
    if (!sound || !sound.file) return false;
    const file = sound.file;
    if (this.loadedFiles.has(file)) return true;
    if (this.workletFailed) return false;

    if (this.loadingPromises.has(file)) {
      return this.loadingPromises.get(file);
    }

    const promise = (async () => {
      this.soundStatus.set(file, 'loading');
      this.onStatusChange?.(file, 'loading');
      try {
        if (!this.ready && this.ctx) {
          const ok = await this.init(this.ctx);
          if (!ok) {
            this.soundStatus.set(file, 'error');
            this.onStatusChange?.(file, 'error');
            return false;
          }
        }
        if (!this.ready || !this.synth) {
          this.soundStatus.set(file, 'error');
          this.onStatusChange?.(file, 'error');
          return false;
        }

        const resp = await fetch(`./sounds/${file}`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} al cargar ${file}`);
        const buf = await resp.arrayBuffer();
        await this.enqueueBankOp(() => this.synth.soundBankManager.addSoundBank(buf, file, 0));
        this.loadedFiles.add(file);
        this.soundStatus.set(file, 'ready');
        this.lastError = null;
        this.onStatusChange?.(file, 'ready');
        return true;
      } catch (err) {
        this.lastError = String(err?.message || err);
        console.error(`[SF3Engine] Error cargando ${file}:`, err);
        this.soundStatus.set(file, 'error');
        this.onStatusChange?.(file, 'error');
        return false;
      } finally {
        this.loadingPromises.delete(file);
      }
    })();

    this.loadingPromises.set(file, promise);
    return promise;
  }

  async loadCustomSoundFont(trackId, channel, file) {
    if (!this.ready && this.ctx) {
      await this.init(this.ctx);
    }
    if (!this.ready || !this.synth) {
      throw new Error('El motor SF3 aún no está inicializado. Reproduce una nota primero.');
    }
    const buf = await file.arrayBuffer();
    const prev = this.customBanks.get(trackId);
    if (prev) {
      try {
        await this.enqueueBankOp(() => this.synth.soundBankManager.deleteSoundBank(prev.id));
      } catch (_) {}
    }

    const bankOffset = 20 + this.customCounter++;
    const id = `custom-${trackId}-${this.customCounter}`;
    await this.enqueueBankOp(() => this.synth.soundBankManager.addSoundBank(buf, id, bankOffset));

    // Inspect available presets from this soundbank if exposed, else default to (bankOffset, 0)
    let presetBank = bankOffset;
    let presetProgram = 0;
    let isDrum = false;
    try {
      const list = this.synth.presetList || [];
      const found = list.find((p) => p.bankMSB === bankOffset || p.bank === bankOffset);
      if (found) {
        presetProgram = found.program ?? 0;
        isDrum = Boolean(found.isAnyDrums);
      }
    } catch (_) {}

    const meta = { id, bankOffset: presetBank, presetProgram, isDrum, name: file.name };
    this.customBanks.set(trackId, meta);
    this.configureChannelForCustom(channel, meta);
    return meta;
  }

  clearCustomSoundFont(trackId) {
    const prev = this.customBanks.get(trackId);
    if (prev && this.synth) {
      this.synth.soundBankManager.deleteSoundBank(prev.id).catch(() => {});
    }
    this.customBanks.delete(trackId);
  }

  configureChannelForCustom(channel, meta) {
    if (!this.ready || !this.synth || channel < 0 || channel > 15) return;
    try {
      const chObj = this.synth.midiChannels?.[channel];
      if (chObj?.setDrums) chObj.setDrums(Boolean(meta.isDrum));
      this.synth.controllerChange(channel, 0, meta.bankOffset & 0x7f);
      this.synth.controllerChange(channel, 32, 0);
      this.synth.programChange(channel, meta.presetProgram & 0x7f);
      this.synth.controllerChange(channel, 91, 0);
      this.synth.controllerChange(channel, 93, 0);
    } catch (err) {
      console.warn('[SF3Engine] configureChannelForCustom error:', err);
    }
  }

  configureChannel(channel, sound, trackId = null) {
    if (!this.ready || !this.synth || channel < 0 || channel > 15) return;
    const custom = trackId ? this.customBanks.get(trackId) : null;
    if (custom) {
      this.configureChannelForCustom(channel, custom);
      return;
    }
    if (!sound) return;
    const isDrum = sound.bank === 128;
    try {
      const chObj = this.synth.midiChannels?.[channel];
      if (chObj?.setDrums) chObj.setDrums(isDrum);
      if (!isDrum) {
        this.synth.controllerChange(channel, 0, sound.bank & 0x7f);
        this.synth.controllerChange(channel, 32, 0);
      }
      this.synth.programChange(channel, sound.program & 0x7f);
      this.synth.controllerChange(channel, 91, 0);
      this.synth.controllerChange(channel, 93, 0);
    } catch (err) {
      console.warn('[SF3Engine] configureChannel error:', err);
    }
  }

  isSoundReadyForTrack(track, sound) {
    if (!this.ready || !this.synth) return false;
    if (this.customBanks.has(track.id)) return true;
    return Boolean(sound && this.loadedFiles.has(sound.file));
  }

  noteOn(track, sound, destNode, pitch, velocity = 100) {
    const clampedPitch = Math.max(0, Math.min(127, Math.round(pitch)));
    const clampedVel = Math.max(1, Math.min(127, Math.round(velocity)));

    if (this.isSoundReadyForTrack(track, sound)) {
      const ch = track.midiChannel;
      this.configureChannel(ch, sound, track.id);
      this.synth.noteOn(ch, clampedPitch, clampedVel);
      return { engine: 'sf3' };
    }

    // Trigger on-demand .sf3 load in background while playing instant Web Audio fallback
    if (sound && !this.workletFailed && this.ctx) {
      this.ensureSoundLoaded(sound);
    }
    if (this.ctx && destNode) {
      const key = `${track.id}:${clampedPitch}`;
      const prev = this.activeFallbackVoices.get(key);
      if (prev) prev.stop(this.ctx.currentTime);
      const voice = triggerFallbackVoice(this.ctx, destNode, {
        pitch: clampedPitch,
        velocity: clampedVel,
        isDrum: sound?.bank === 128,
        program: sound?.program ?? 0,
        familyIndex: sound?.familyIndex ?? 0
      });
      this.activeFallbackVoices.set(key, voice);
    }
    return { engine: 'fallback' };
  }

  noteOff(track, pitch) {
    const clampedPitch = Math.max(0, Math.min(127, Math.round(pitch)));
    if (this.ready && this.synth && track.midiChannel >= 0) {
      try {
        this.synth.noteOff(track.midiChannel, clampedPitch);
      } catch (_) {}
    }
    const key = `${track.id}:${clampedPitch}`;
    const v = this.activeFallbackVoices.get(key);
    if (v && this.ctx) {
      v.stop(this.ctx.currentTime);
      this.activeFallbackVoices.delete(key);
    }
  }

  stopAll() {
    if (this.ready && this.synth) {
      try {
        this.synth.stopAll(true);
      } catch (_) {}
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const v of this.activeFallbackVoices.values()) {
        v.stop(now);
      }
    }
    this.activeFallbackVoices.clear();
  }
}

export default SF3Engine;
