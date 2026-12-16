import { MJReverb } from './mjreverb-core.js';
import { SF3Engine, triggerFallbackVoice } from './sf3Engine.js';
import { InstrumentRegistry } from './instrumentRegistry.js';
import { store, nextId } from '../state/store.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.masterAnalyserL = null;
    this.masterAnalyserR = null;
    this.masterSplitter = null;
    this.reverbBusInput = null;
    this.reverbNode = null;
    this.reverbFallbackCore = null;
    this.trackNodes = new Map(); // trackId -> { input, gain, pan, reverbSend, analyser, dataArray }
    this.sf3 = new SF3Engine();
    this.registry = new InstrumentRegistry(this.sf3);

    // Transport & scheduler state
    this.schedulerTimer = null;
    this.rafId = null;
    this.playStartCtxTime = 0;
    this.playStartBeat = 0;
    this.lastScheduledBeat = 0;
    this.activeAudioSources = new Set();
    this.scheduledNoteOffTimers = new Set();
    this.lastMetronomeBeat = -1;

    // Recording state
    this.mediaStream = null;
    this.mediaRecorder = null;
    this.recordChunks = [];
    this.recordTrackId = null;
    this.recordStartBeat = 0;
    this.micAnalyser = null;
    this.micSource = null;
    this.midiRecording = null;

    // Meter values cache
    this.meterLevels = new Map();
    this.masterLevels = { l: 0, r: 0 };

    this.sf3.onStatusChange = (file, status) => {
      store.emit('soundStatusChanged', { file, status });
    };
  }

  async ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: store.state.lowLatencyMode ? 0 : 'interactive' });

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = store.state.masterVolume;

      // Master stereo metering
      this.masterSplitter = this.ctx.createChannelSplitter(2);
      this.masterAnalyserL = this.ctx.createAnalyser();
      this.masterAnalyserR = this.ctx.createAnalyser();
      this.masterAnalyserL.fftSize = 256;
      this.masterAnalyserR.fftSize = 256;

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.masterSplitter);
      this.masterSplitter.connect(this.masterAnalyserL, 0);
      this.masterSplitter.connect(this.masterAnalyserR, 1);

      // MJ Reverb shared auxiliary bus
      this.reverbBusInput = this.ctx.createGain();
      this.reverbBusInput.gain.value = 1.0;
      await this.initMJReverb();

      // Initialize SF3 WorkletSynthesizer
      await this.sf3.init(this.ctx);

      this.syncTracksGraph();
      this.startMeterLoop();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  async initMJReverb() {
    const revState = store.state.mjReverb;
    const initParams = revState.bypass
      ? { ...revState.params, mixPct: 0 }
      : { ...revState.params, mixPct: 100 }; // Aux send bus runs 100% wet, scaled by master mix knob

    const wetReturn = this.ctx.createGain();
    wetReturn.gain.value = revState.bypass ? 0 : (revState.params.mixPct / 100);
    this.reverbReturnGain = wetReturn;

    try {
      if (!this.ctx.audioWorklet) throw new Error('AudioWorklet unavailable');
      const url = URL.createObjectURL(new Blob([MJReverb.workletSource()], { type: 'application/javascript' }));
      try {
        await this.ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      this.reverbNode = new AudioWorkletNode(this.ctx, 'mjreverb', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { params: initParams }
      });
    } catch (err) {
      console.warn('[MJ Reverb] Fallback ScriptProcessor:', err);
      this.reverbFallbackCore = new MJReverb.ReverbCore();
      this.reverbFallbackCore.setParams(initParams);
      this.reverbFallbackCore.prepare(this.ctx.sampleRate);
      const sp = this.ctx.createScriptProcessor(1024, 2, 2);
      sp.onaudioprocess = (e) => {
        const inL = e.inputBuffer.getChannelData(0);
        const inR = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : inL;
        this.reverbFallbackCore.process(
          inL,
          inR,
          e.outputBuffer.getChannelData(0),
          e.outputBuffer.getChannelData(1),
          inL.length
        );
      };
      this.reverbNode = sp;
    }

    this.reverbBusInput.connect(this.reverbNode);
    this.reverbNode.connect(wetReturn);
    wetReturn.connect(this.masterGain);
  }

  updateMJReverb() {
    if (!this.ctx) return;
    const rev = store.state.mjReverb;
    const sendParams = { ...rev.params, mixPct: 100 };
    if (this.reverbReturnGain) {
      const target = rev.bypass ? 0 : (rev.params.mixPct / 100) * 1.15;
      this.reverbReturnGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
    if (this.reverbFallbackCore) {
      this.reverbFallbackCore.setParams(sendParams);
    } else if (this.reverbNode?.port) {
      this.reverbNode.port.postMessage({ params: sendParams });
    }
  }

  updateMasterVolume(val) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.015);
    }
  }

  ensureTrackNode(track) {
    if (!this.ctx) return null;
    let strip = this.trackNodes.get(track.id);
    if (!strip) {
      const input = this.ctx.createGain();
      const gain = this.ctx.createGain();
      const pan = this.ctx.createStereoPanner();
      const reverbSend = this.ctx.createGain();
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;

      input.connect(gain);
      gain.connect(pan);
      pan.connect(analyser);
      analyser.connect(this.masterGain);
      gain.connect(reverbSend);
      reverbSend.connect(this.reverbBusInput);

      strip = {
        input,
        gain,
        pan,
        reverbSend,
        analyser,
        dataArray: new Uint8Array(analyser.fftSize)
      };
      this.trackNodes.set(track.id, strip);
    }

    if (track.type === 'midi' && track.midiChannel >= 0) {
      this.sf3.connectChannelTo(track.midiChannel, strip.input);
    }
    return strip;
  }

  syncTracksGraph() {
    if (!this.ctx) return;
    const tracks = store.state.tracks;
    const anySolo = tracks.some((t) => t.solo);
    const activeIds = new Set(tracks.map((t) => t.id));

    for (const [id, strip] of this.trackNodes.entries()) {
      if (!activeIds.has(id)) {
        try {
          strip.input.disconnect();
          strip.gain.disconnect();
          strip.pan.disconnect();
          strip.reverbSend.disconnect();
          strip.analyser.disconnect();
        } catch (_) {}
        this.trackNodes.delete(id);
      }
    }

    for (const track of tracks) {
      const strip = this.ensureTrackNode(track);
      if (!strip) continue;
      const audible = !track.mute && (!anySolo || track.solo);
      const targetGain = audible ? track.volume : 0;
      strip.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.015);
      strip.pan.pan.setTargetAtTime(track.pan, this.ctx.currentTime, 0.015);
      strip.reverbSend.gain.setTargetAtTime(audible ? track.reverbSend : 0, this.ctx.currentTime, 0.02);
    }
  }

  async preloadTrackSound(track) {
    if (!track || track.type !== 'midi' || track.engine !== 'don-key-gm') return false;
    await this.ensureContext();
    const sound = store.getSound(track.soundIndex);
    const ok = await this.sf3.ensureSoundLoaded(sound);
    if (ok) {
      this.sf3.configureChannel(track.midiChannel, sound, track.id);
    }
    return ok;
  }

  async playNoteLive(track, rawPitch, velocity = 100) {
    if (!track || track.type !== 'midi') return;
    if (!this.livePressedKeys) this.livePressedKeys = new Set();
    const key = `${track.id}:${rawPitch}`;
    this.livePressedKeys.add(key);
    store.emit('noteActivity', { trackId: track.id, pitch: rawPitch, on: true });

    await this.ensureContext();
    const strip = this.ensureTrackNode(track);
    const sound = store.getSound(track.soundIndex);
    const isDrum = sound?.bank === 128;
    const pitch = isDrum ? rawPitch : Math.max(0, Math.min(127, rawPitch + (track.transpose || 0)));

    if (track.engine === 'mj-synth') {
      this.registry.mjSynthSlot.noteOn(this.ctx, strip.input, track, pitch, velocity);
    } else {
      this.sf3.noteOn(track, sound, strip.input, pitch, velocity);
    }

    // If user already released key while AudioContext/Worklet was initializing, auto-release cleanly
    if (!this.livePressedKeys.has(key)) {
      setTimeout(() => {
        if (!this.livePressedKeys.has(key)) {
          if (track.engine === 'mj-synth') this.registry.mjSynthSlot.noteOff(this.ctx, track, pitch);
          else this.sf3.noteOff(track, pitch);
        }
      }, 220);
    }
  }

  stopNoteLive(track, rawPitch) {
    if (!track || track.type !== 'midi') return;
    if (!this.livePressedKeys) this.livePressedKeys = new Set();
    const key = `${track.id}:${rawPitch}`;
    this.livePressedKeys.delete(key);
    store.emit('noteActivity', { trackId: track.id, pitch: rawPitch, on: false });

    if (!this.ctx) return;
    const sound = store.getSound(track.soundIndex);
    const isDrum = sound?.bank === 128;
    const pitch = isDrum ? rawPitch : Math.max(0, Math.min(127, rawPitch + (track.transpose || 0)));

    if (track.engine === 'mj-synth') {
      this.registry.mjSynthSlot.noteOff(this.ctx, track, pitch);
    } else {
      this.sf3.noteOff(track, pitch);
    }
  }

  async play() {
    await this.ensureContext();
    if (store.state.isPlaying) return;

    // Kick off non-blocking preload of sounds used by active MIDI tracks
    for (const track of store.state.tracks) {
      if (track.type === 'midi' && track.engine === 'don-key-gm') {
        const sound = store.getSound(track.soundIndex);
        this.sf3.ensureSoundLoaded(sound).then((ok) => {
          if (ok) this.sf3.configureChannel(track.midiChannel, sound, track.id);
        });
      }
    }

    this.syncTracksGraph();
    store.state.isPlaying = true;
    this.playStartBeat = store.state.playheadBeat;
    this.playStartCtxTime = this.ctx.currentTime + 0.03;
    this.lastScheduledBeat = this.playStartBeat - 0.0001;
    this.lastMetronomeBeat = Math.floor(this.playStartBeat) - 1;

    // Schedule currently overlapping audio clips right away
    this.scheduleAudioClipsFrom(this.playStartBeat, this.playStartCtxTime);

    store.emit('transportChanged');

    this.schedulerTimer = setInterval(() => this.schedulerTick(), store.state.lowLatencyMode ? 10 : 25);
    this.schedulerTick(); // Pre-schedule initial lookahead immediately
    const updatePlayhead = () => {
      if (!store.state.isPlaying) return;
      const elapsedSec = Math.max(0, this.ctx.currentTime - this.playStartCtxTime);
      let beat = store.secondsToBeat(store.beatToSeconds(this.playStartBeat) + elapsedSec);

      if (store.state.loopEnabled && store.state.loopEndBeat > store.state.loopStartBeat) {
        const loopLen = store.state.loopEndBeat - store.state.loopStartBeat;
        if (beat >= store.state.loopEndBeat) {
          const overshoot = beat - store.state.loopStartBeat;
          beat = store.state.loopStartBeat + (overshoot % loopLen);
        }
      }

      store.setPlayhead(beat);
      this.rafId = requestAnimationFrame(updatePlayhead);
    };
    this.rafId = requestAnimationFrame(updatePlayhead);
  }

  pause() {
    if (!store.state.isPlaying) return;
    store.state.isPlaying = false;
    this.clearSchedulers();
    this.stopAllVoices();
    store.emit('transportChanged');
  }

  stop() {
    if (store.state.isRecording) {
      this.stopRecording();
    }
    store.state.isPlaying = false;
    this.clearSchedulers();
    this.stopAllVoices();
    store.setPlayhead(store.state.loopEnabled ? store.state.loopStartBeat : 0);
    store.emit('transportChanged');
  }

  seek(beat) {
    const clamped = Math.max(0, beat);
    store.setPlayhead(clamped);
    if (store.state.isPlaying && this.ctx) {
      this.stopAllVoices();
      this.playStartBeat = clamped;
      this.playStartCtxTime = this.ctx.currentTime + 0.015;
      this.lastScheduledBeat = clamped - 0.0001;
      this.lastMetronomeBeat = Math.floor(clamped) - 1;
      this.scheduleAudioClipsFrom(clamped, this.playStartCtxTime);
    }
  }

  clearSchedulers() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const id of this.scheduledNoteOffTimers) clearTimeout(id);
    this.scheduledNoteOffTimers.clear();
  }

  stopActiveAudioSources() {
    for (const src of this.activeAudioSources) {
      try {
        src.stop();
      } catch (_) {}
    }
    this.activeAudioSources.clear();
  }

  stopAllVoices() {
    this.stopActiveAudioSources();
    this.sf3.stopAll();
    if (this.ctx) this.registry.mjSynthSlot.stopAll(this.ctx);
  }

  schedulerTick() {
    if (!store.state.isPlaying || !this.ctx) return;
    const lookaheadSec = store.state.lowLatencyMode ? 0.025 : 0.14;
    const nowCtx = this.ctx.currentTime;
    const playStartSec = store.beatToSeconds(this.playStartBeat);
    const curSec = playStartSec + Math.max(0, nowCtx - this.playStartCtxTime);
    const rawWindowEnd = store.secondsToBeat(curSec + lookaheadSec);
    const fromBeat = this.lastScheduledBeat;

    if (rawWindowEnd <= fromBeat) return;

    const loopActive = store.state.loopEnabled && store.state.loopEndBeat > store.state.loopStartBeat;
    if (loopActive && rawWindowEnd >= store.state.loopEndBeat) {
      const loopStart = store.state.loopStartBeat;
      const loopEnd = store.state.loopEndBeat;
      const loopLen = loopEnd - loopStart;

      // 1. Schedule tail up to loopEnd
      if (loopEnd > fromBeat) {
        this.scheduleRange(fromBeat, loopEnd, this.playStartBeat, this.playStartCtxTime);
      }

      // 2. Advance transport anchor cleanly to loopStart at exact AudioContext wrap time
      const wrapCtxTime = this.playStartCtxTime + (store.beatToSeconds(loopEnd) - playStartSec);
      const remainderBeats = (rawWindowEnd - loopEnd) % loopLen;
      this.playStartBeat = loopStart;
      this.playStartCtxTime = wrapCtxTime;
      this.lastMetronomeBeat = Math.floor(loopStart) - 1;

      // 3. Pre-schedule wrapped head starting at loopStart (including beat 0 downbeat)
      const wrappedFrom = loopStart - 0.0001;
      const wrappedTo = loopStart + remainderBeats;
      this.scheduleRange(wrappedFrom, wrappedTo, loopStart, wrapCtxTime);
      this.lastScheduledBeat = wrappedTo;
      return;
    }

    this.scheduleRange(fromBeat, rawWindowEnd, this.playStartBeat, this.playStartCtxTime);
    this.lastScheduledBeat = rawWindowEnd;
  }

  scheduleRange(fromBeat, windowEndBeat, originBeat, originCtxTime) {
    if (windowEndBeat <= fromBeat) return;
    const originSec = store.beatToSeconds(originBeat);

    // 1. Metronome clicks
    if (store.state.metronomeEnabled) {
      const startInt = Math.ceil(fromBeat);
      const endInt = Math.floor(windowEndBeat);
      for (let b = startInt; b <= endInt; b++) {
        if (b > this.lastMetronomeBeat && b >= 0) {
          this.lastMetronomeBeat = b;
          const when = originCtxTime + (store.beatToSeconds(b) - originSec);
          const isDownbeat = store.beatToBarBeatTick(b).beatInBar === 1;
          this.scheduleMetronomeClick(when, isDownbeat);
        }
      }
    }

    // 2. MIDI track notes & Audio clips starting within window
    const anySolo = store.state.tracks.some((t) => t.solo);
    for (const track of store.state.tracks) {
      const audible = !track.mute && (!anySolo || track.solo);
      if (!audible) continue;

      const strip = this.ensureTrackNode(track);
      if (!strip) continue;

      if (track.type === 'midi') {
        const sound = store.getSound(track.soundIndex);
        const isDrum = sound?.bank === 128;

        for (const clip of track.clips) {
          const clipEnd = clip.startBeat + clip.lengthBeats;
          if (clipEnd < fromBeat || clip.startBeat > windowEndBeat) continue;

          for (const note of clip.notes) {
            const absStart = clip.startBeat + note.start;
            if (absStart > fromBeat && absStart <= windowEndBeat && absStart < clipEnd) {
              const absStartSec = store.beatToSeconds(absStart);
              const absEndSec = store.beatToSeconds(Math.min(absStart + note.duration, clipEnd));
              const whenSec = originCtxTime + (absStartSec - originSec);
              const durSec = Math.max(0.04, absEndSec - absStartSec);
              const delayMs = Math.max(0, (whenSec - this.ctx.currentTime) * 1000);
              const pitch = isDrum ? note.pitch : Math.max(0, Math.min(127, note.pitch + (track.transpose || 0)));

              const onTimer = setTimeout(() => {
                this.scheduledNoteOffTimers.delete(onTimer);
                if (!store.state.isPlaying) return;
                if (track.engine === 'mj-synth') {
                  this.registry.mjSynthSlot.noteOn(this.ctx, strip.input, track, pitch, note.velocity);
                } else {
                  this.sf3.noteOn(track, sound, strip.input, pitch, note.velocity);
                }
              }, delayMs);
              this.scheduledNoteOffTimers.add(onTimer);

              const offTimer = setTimeout(() => {
                this.scheduledNoteOffTimers.delete(offTimer);
                if (track.engine === 'mj-synth') {
                  this.registry.mjSynthSlot.noteOff(this.ctx, track, pitch);
                } else {
                  this.sf3.noteOff(track, pitch);
                }
              }, delayMs + durSec * 1000);
              this.scheduledNoteOffTimers.add(offTimer);
            }
          }
        }
      } else if (track.type === 'audio') {
        for (const clip of track.clips) {
          if (clip.startBeat > fromBeat && clip.startBeat <= windowEndBeat) {
            const whenSec = originCtxTime + (store.beatToSeconds(clip.startBeat) - originSec);
            this.startAudioClipNode(track, clip, strip.input, whenSec, 0);
          }
        }
      }
    }
  }

  scheduleAudioClipsFrom(beatPos, ctxStartTime) {
    const anySolo = store.state.tracks.some((t) => t.solo);
    const posSec = store.beatToSeconds(beatPos);
    for (const track of store.state.tracks) {
      if (track.type !== 'audio') continue;
      const audible = !track.mute && (!anySolo || track.solo);
      if (!audible) continue;
      const strip = this.ensureTrackNode(track);
      if (!strip) continue;

      for (const clip of track.clips) {
        const clipEnd = clip.startBeat + clip.lengthBeats;
        if (clip.startBeat <= beatPos && clipEnd > beatPos) {
          const skipSec = Math.max(0, posSec - store.beatToSeconds(clip.startBeat));
          this.startAudioClipNode(track, clip, strip.input, ctxStartTime, skipSec);
        }
      }
    }
  }

  startAudioClipNode(track, clip, destNode, whenSec, skipSec = 0) {
    const buf = store.audioBuffers.get(clip.id);
    if (!buf || !this.ctx) return;

    const totalClipSec = Math.max(
      0.01,
      store.beatToSeconds(clip.startBeat + clip.lengthBeats) - store.beatToSeconds(clip.startBeat)
    );
    const playDur = totalClipSec - skipSec;
    if (playDur <= 0.01) return;

    const offset = (clip.offsetSec || 0) + skipSec;
    if (offset >= buf.duration) return;

    const src = this.ctx.createBufferSource();
    src.buffer = clip.reversed ? this.getReversedBuffer(buf) : buf;

    const clipGain = this.ctx.createGain();
    const baseGain = Math.pow(10, (clip.gainDb || 0) / 20);
    const fadeIn = Math.min(clip.fadeInSec || 0, totalClipSec * 0.5);
    const fadeOut = Math.min(clip.fadeOutSec || 0, totalClipSec * 0.5);

    const tStart = Math.max(this.ctx.currentTime, whenSec);
    const tEnd = tStart + Math.min(playDur, buf.duration - offset);

    if (fadeIn > 0.005 && skipSec < fadeIn) {
      const initFrac = skipSec / fadeIn;
      clipGain.gain.setValueAtTime(Math.max(0.0001, baseGain * initFrac), tStart);
      clipGain.gain.linearRampToValueAtTime(baseGain, tStart + (fadeIn - skipSec));
    } else {
      clipGain.gain.setValueAtTime(baseGain, tStart);
    }

    if (fadeOut > 0.005) {
      const fadeOutStart = Math.max(tStart, tEnd - fadeOut);
      clipGain.gain.setValueAtTime(baseGain, fadeOutStart);
      clipGain.gain.linearRampToValueAtTime(0.0001, tEnd);
    }

    src.connect(clipGain);
    clipGain.connect(destNode);
    src.start(tStart, offset, Math.min(playDur, buf.duration - offset));
    this.activeAudioSources.add(src);
    src.onended = () => this.activeAudioSources.delete(src);
  }

  getReversedBuffer(buf) {
    const rev = this.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const src = buf.getChannelData(ch);
      const dst = rev.getChannelData(ch);
      for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i];
    }
    return rev;
  }

  normalizeClipBuffer(clipId, targetPeakDb = -1.0) {
    const buf = store.audioBuffers.get(clipId);
    if (!buf) return false;
    let peak = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i]);
        if (a > peak) peak = a;
      }
    }
    if (peak < 1e-6) return false;
    const targetLin = Math.pow(10, targetPeakDb / 20);
    const scale = targetLin / peak;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = Math.max(-1, Math.min(1, d[i] * scale));
    }
    return true;
  }

  scheduleMetronomeClick(when, isDownbeat) {
    if (!this.ctx) return;
    const t = Math.max(this.ctx.currentTime, when);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDownbeat ? 1280 : 860, t);
    g.gain.setValueAtTime(isDownbeat ? 0.24 : 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  async decodeAudioFile(file) {
    await this.ensureContext();
    const arr = await file.arrayBuffer();
    return this.ctx.decodeAudioData(arr);
  }

  async startRecording(trackId) {
    await this.ensureContext();
    const track = store.getTrack(trackId);
    if (!track || track.type !== 'audio') {
      throw new Error('Selecciona o crea una pista de Audio para grabar con micrófono.');
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tu navegador no permite acceso al micrófono (getUserMedia).');
    }

    const audioConstraints = store.state.lowLatencyMode
      ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: 0 }
      : true;
    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    this.micSource = this.ctx.createMediaStreamSource(this.mediaStream);
    this.micAnalyser = this.ctx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micSource.connect(this.micAnalyser);

    const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', ''];
    const mimeType = mimeTypes.find((m) => !m || MediaRecorder.isTypeSupported(m)) || '';
    this.recordChunks = [];
    this.recordTrackId = trackId;
    const latSec = store.state.lowLatencyMode
      ? (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)
      : 0;
    this.recordStartBeat = Math.max(0, store.state.playheadBeat - (latSec * store.state.bpm) / 60);

    this.mediaRecorder = new MediaRecorder(this.mediaStream, mimeType ? { mimeType } : undefined);
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.recordChunks.push(e.data);
    };

    this.mediaRecorder.onstop = async () => {
      try {
        const blob = new Blob(this.recordChunks, { type: this.mediaRecorder?.mimeType || 'audio/webm' });
        const arr = await blob.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(arr);
        const name = `Grabación Mic ${new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        store.addAudioClip(this.recordTrackId, decoded, { name, startBeat: this.recordStartBeat });
        store.emit('recordingFinished', { trackId: this.recordTrackId });
      } catch (err) {
        console.error('[AudioEngine] Error decodificando grabación:', err);
        store.emit('toast', { text: 'Error procesando grabación de micrófono.', type: 'error' });
      } finally {
        this.cleanupMic();
      }
    };

    this.mediaRecorder.start(100);
    store.state.isRecording = true;
    store.emit('transportChanged');
    if (!store.state.isPlaying) {
      await this.play();
    }
  }

  getCurrentRecordingBeat() {
    if (!this.ctx) return store.state.playheadBeat;
    const secPerBeat = 60 / store.state.bpm;
    const elapsedSec = Math.max(0, this.ctx.currentTime - this.playStartCtxTime);
    let beat = this.playStartBeat + elapsedSec / secPerBeat;
    if (store.state.loopEnabled && store.state.loopEndBeat > store.state.loopStartBeat) {
      const loopLen = store.state.loopEndBeat - store.state.loopStartBeat;
      if (beat >= store.state.loopEndBeat) {
        beat = store.state.loopStartBeat + ((beat - store.state.loopStartBeat) % loopLen);
      }
    }
    return Math.max(0, beat);
  }

  async startMidiRecording(trackId) {
    await this.ensureContext();
    const track = store.getTrack(trackId);
    if (!track || track.type !== 'midi') {
      throw new Error('Selecciona o arma una pista MIDI para grabar.');
    }
    this.midiRecording = {
      trackId,
      clip: null,
      openNotes: new Map(),
      startBeat: store.state.playheadBeat
    };
    store.state.isRecording = true;
    store.emit('transportChanged');
    if (!store.state.isPlaying) {
      await this.play();
    }
  }

  recordMidiNoteOn(rawPitch, velocity = 100) {
    if (!store.state.isRecording || !this.midiRecording) return;
    const track = store.getTrack(this.midiRecording.trackId);
    if (!track || track.type !== 'midi') return;

    const beat = this.getCurrentRecordingBeat();
    if (!this.midiRecording.clip) {
      const num = store.state.timeSigNum || 4;
      const clipStart = Math.max(0, Math.floor(beat / num) * num);
      store.pushSnapshot();
      const clip = {
        id: nextId('clip'),
        name: `${track.name} Rec`,
        startBeat: clipStart,
        lengthBeats: Math.max(num * 2, 8),
        notes: []
      };
      track.clips.push(clip);
      store.state.selectedTrackId = track.id;
      store.state.selectedClipId = clip.id;
      this.midiRecording.clip = clip;
      store.emit('tracksChanged');
    }

    this.midiRecording.openNotes.set(rawPitch, { startBeat: beat, velocity });
  }

  recordMidiNoteOff(rawPitch) {
    if (!this.midiRecording) return;
    const on = this.midiRecording.openNotes.get(rawPitch);
    if (!on) return;
    this.midiRecording.openNotes.delete(rawPitch);

    const clip = this.midiRecording.clip;
    if (!clip) return;

    let endBeat = this.getCurrentRecordingBeat();
    if (endBeat < on.startBeat && store.state.loopEnabled) {
      endBeat = store.state.loopEndBeat;
    }
    const relStart = Math.max(0, on.startBeat - clip.startBeat);
    const dur = Math.max(0.0625, endBeat - on.startBeat);
    const num = store.state.timeSigNum || 4;
    if (relStart + dur > clip.lengthBeats) {
      clip.lengthBeats = Math.ceil((relStart + dur) / num) * num;
    }

    clip.notes.push({
      id: nextId('n'),
      pitch: rawPitch,
      start: relStart,
      duration: dur,
      velocity: on.velocity
    });
    store.emit('tracksChanged');
  }

  stopRecording() {
    if (!store.state.isRecording) return;
    store.state.isRecording = false;
    if (this.midiRecording) {
      for (const pitch of Array.from(this.midiRecording.openNotes.keys())) {
        this.recordMidiNoteOff(pitch);
      }
      this.midiRecording = null;
      store.emit('tracksChanged');
      store.emit('transportChanged');
      return;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this.cleanupMic();
    }
    store.emit('transportChanged');
  }

  cleanupMic() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.micSource) {
      try { this.micSource.disconnect(); } catch (_) {}
      this.micSource = null;
    }
    this.micAnalyser = null;
    this.mediaRecorder = null;
  }

  getLatencyMs() {
    if (!this.ctx) return store.state.lowLatencyMode ? 5 : 15;
    const hwSec = (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0);
    const schedMs = store.state.lowLatencyMode ? 5 : 25;
    return Math.max(2, Math.round(hwSec * 1000 + schedMs));
  }

  getMicLevel() {
    if (!this.micAnalyser) return 0;
    const arr = new Uint8Array(this.micAnalyser.fftSize);
    this.micAnalyser.getByteTimeDomainData(arr);
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = (arr[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / arr.length) * 3.5);
  }

  startMeterLoop() {
    const sampleRMS = (analyser, buf) => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / buf.length) * 2.8);
    };

    const masterBufL = new Uint8Array(this.masterAnalyserL.fftSize);
    const masterBufR = new Uint8Array(this.masterAnalyserR.fftSize);

    const tick = () => {
      if (this.ctx && this.ctx.state === 'running') {
        for (const [id, strip] of this.trackNodes.entries()) {
          const level = sampleRMS(strip.analyser, strip.dataArray);
          const prev = this.meterLevels.get(id) || 0;
          this.meterLevels.set(id, level > prev ? level : prev * 0.88);
        }
        const mL = sampleRMS(this.masterAnalyserL, masterBufL);
        const mR = sampleRMS(this.masterAnalyserR, masterBufR);
        this.masterLevels.l = mL > this.masterLevels.l ? mL : this.masterLevels.l * 0.88;
        this.masterLevels.r = mR > this.masterLevels.r ? mR : this.masterLevels.r * 0.88;
        store.emit('meters', { tracks: this.meterLevels, master: this.masterLevels, mic: this.getMicLevel() });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /**
   * Offline stereo 16-bit PCM WAV export including Audio tracks, MIDI tracks, and MJ Reverb DSP.
   */
  async exportMasterWav() {
    const sampleRate = 44100;

    let maxBeat = 4;
    for (const t of store.state.tracks) {
      for (const c of t.clips) {
        maxBeat = Math.max(maxBeat, c.startBeat + c.lengthBeats);
      }
    }
    const tailSec = store.state.mjReverb.bypass ? 1.0 : Math.min(4.5, store.state.mjReverb.params.decayS + 0.8);
    const totalSec = store.beatToSeconds(maxBeat) + tailSec;
    const totalSamples = Math.ceil(totalSec * sampleRate);

    // Render dry mix and reverb send mix separately via OfflineAudioContext
    const dryCtx = new OfflineAudioContext(2, totalSamples, sampleRate);
    const sendCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

    const anySolo = store.state.tracks.some((t) => t.solo);

    const renderInto = (ctx, isSendBus) => {
      for (const track of store.state.tracks) {
        const audible = !track.mute && (!anySolo || track.solo);
        if (!audible) continue;
        if (isSendBus && track.reverbSend <= 0.001) continue;

        const gainNode = ctx.createGain();
        gainNode.gain.value = track.volume * (isSendBus ? track.reverbSend : 1.0);
        const panNode = ctx.createStereoPanner();
        panNode.pan.value = track.pan;
        gainNode.connect(panNode);
        panNode.connect(ctx.destination);

        if (track.type === 'midi') {
          const sound = store.getSound(track.soundIndex);
          const isDrum = sound?.bank === 128;
          for (const clip of track.clips) {
            const clipEnd = clip.startBeat + clip.lengthBeats;
            for (const note of clip.notes) {
              const absStart = clip.startBeat + note.start;
              if (absStart >= clipEnd) continue;
              const startSec = store.beatToSeconds(absStart);
              const endSec = store.beatToSeconds(Math.min(absStart + note.duration, clipEnd));
              const durSec = Math.max(0.05, endSec - startSec);
              const pitch = isDrum ? note.pitch : Math.max(0, Math.min(127, note.pitch + (track.transpose || 0)));
              triggerFallbackVoice(ctx, gainNode, {
                pitch,
                velocity: note.velocity,
                startTime: startSec,
                duration: durSec,
                isDrum,
                program: sound?.program ?? 0,
                familyIndex: sound?.familyIndex ?? 0
              });
            }
          }
        } else if (track.type === 'audio') {
          for (const clip of track.clips) {
            const buf = store.audioBuffers.get(clip.id);
            if (!buf) continue;
            const clipStartSec = store.beatToSeconds(clip.startBeat);
            const clipSec = Math.max(0.01, store.beatToSeconds(clip.startBeat + clip.lengthBeats) - clipStartSec);
            const offset = clip.offsetSec || 0;
            if (offset >= buf.duration) continue;

            // Copy buffer (reversed if needed)
            const copy = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
            for (let ch = 0; ch < buf.numberOfChannels; ch++) {
              const s = buf.getChannelData(ch);
              const d = copy.getChannelData(ch);
              if (clip.reversed) {
                for (let i = 0; i < s.length; i++) d[i] = s[s.length - 1 - i];
              } else {
                d.set(s);
              }
            }
            const src = ctx.createBufferSource();
            src.buffer = copy;
            const cg = ctx.createGain();
            const baseG = Math.pow(10, (clip.gainDb || 0) / 20);
            const t0 = clip.startBeat * secPerBeat;
            const dur = Math.min(clipSec, buf.duration - offset);
            const fadeIn = Math.min(clip.fadeInSec || 0, dur * 0.5);
            const fadeOut = Math.min(clip.fadeOutSec || 0, dur * 0.5);

            if (fadeIn > 0.005) {
              cg.gain.setValueAtTime(0.0001, t0);
              cg.gain.linearRampToValueAtTime(baseG, t0 + fadeIn);
            } else {
              cg.gain.setValueAtTime(baseG, t0);
            }
            if (fadeOut > 0.005) {
              cg.gain.setValueAtTime(baseG, t0 + dur - fadeOut);
              cg.gain.linearRampToValueAtTime(0.0001, t0 + dur);
            }
            src.connect(cg);
            cg.connect(gainNode);
            src.start(t0, offset, dur);
          }
        }
      }
    };

    renderInto(dryCtx, false);
    renderInto(sendCtx, true);

    const [dryBuf, sendBuf] = await Promise.all([dryCtx.startRendering(), sendCtx.startRendering()]);
    const outL = new Float32Array(totalSamples);
    const outR = new Float32Array(totalSamples);
    const dryL = dryBuf.getChannelData(0);
    const dryR = dryBuf.getChannelData(1);

    // Process reverb bus offline through exact MJReverb.ReverbCore
    const rev = store.state.mjReverb;
    const wetL = new Float32Array(totalSamples);
    const wetR = new Float32Array(totalSamples);
    if (!rev.bypass && rev.params.mixPct > 0) {
      const core = new MJReverb.ReverbCore();
      core.setParams({ ...rev.params, mixPct: 100 });
      core.prepare(sampleRate);
      core.process(sendBuf.getChannelData(0), sendBuf.getChannelData(1), wetL, wetR, totalSamples);
    }

    const wetScale = rev.bypass ? 0 : (rev.params.mixPct / 100) * 1.15;
    const masterVol = store.state.masterVolume;

    for (let i = 0; i < totalSamples; i++) {
      // Gentle soft-clip limiter on master output
      const l = (dryL[i] + wetL[i] * wetScale) * masterVol;
      const r = (dryR[i] + wetR[i] * wetScale) * masterVol;
      outL[i] = Math.tanh(l);
      outR[i] = Math.tanh(r);
    }

    return encodeWav16Stereo(outL, outR, sampleRate);
  }
}

export function encodeWav16Stereo(left, right, sampleRate) {
  const numSamples = left.length;
  const blockAlign = 4;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export const audioEngine = new AudioEngine();
export default audioEngine;
