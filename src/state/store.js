import { MJReverb } from '../audio/mjreverb-core.js';
import { TRACK_COLORS } from './constants.js';

let uidCounter = 1;
export function nextId(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${uidCounter++}`;
}

export function createStarterProject() {
  const pianoTrackId = nextId('trk');
  const bassTrackId = nextId('trk');
  const drumTrackId = nextId('trk');
  const audioTrackId = nextId('trk');

  const pianoClipId = nextId('clip');
  const bassClipId = nextId('clip');
  const drumClipId = nextId('clip');

  // Pleasant 4-bar studio chord progression (Cmaj7 - Am7 - Fmaj7 - G7)
  const pianoNotes = [
    // Bar 1: Cmaj7
    { id: nextId('n'), pitch: 60, start: 0, duration: 3.75, velocity: 92 },
    { id: nextId('n'), pitch: 64, start: 0, duration: 3.75, velocity: 84 },
    { id: nextId('n'), pitch: 67, start: 0, duration: 3.75, velocity: 82 },
    { id: nextId('n'), pitch: 71, start: 0.5, duration: 3.25, velocity: 78 },
    // Bar 2: Am7
    { id: nextId('n'), pitch: 57, start: 4, duration: 3.75, velocity: 90 },
    { id: nextId('n'), pitch: 60, start: 4, duration: 3.75, velocity: 82 },
    { id: nextId('n'), pitch: 64, start: 4, duration: 3.75, velocity: 84 },
    { id: nextId('n'), pitch: 67, start: 4.5, duration: 3.25, velocity: 76 },
    // Bar 3: Fmaj7
    { id: nextId('n'), pitch: 53, start: 8, duration: 3.75, velocity: 90 },
    { id: nextId('n'), pitch: 57, start: 8, duration: 3.75, velocity: 82 },
    { id: nextId('n'), pitch: 60, start: 8, duration: 3.75, velocity: 84 },
    { id: nextId('n'), pitch: 64, start: 8.5, duration: 3.25, velocity: 78 },
    // Bar 4: G6/G7
    { id: nextId('n'), pitch: 55, start: 12, duration: 3.75, velocity: 92 },
    { id: nextId('n'), pitch: 59, start: 12, duration: 3.75, velocity: 84 },
    { id: nextId('n'), pitch: 62, start: 12, duration: 3.75, velocity: 82 },
    { id: nextId('n'), pitch: 65, start: 12.5, duration: 3.25, velocity: 78 }
  ];

  const bassNotes = [
    { id: nextId('n'), pitch: 36, start: 0, duration: 1.5, velocity: 102 },
    { id: nextId('n'), pitch: 36, start: 2, duration: 1.0, velocity: 94 },
    { id: nextId('n'), pitch: 43, start: 3, duration: 0.75, velocity: 88 },
    { id: nextId('n'), pitch: 45, start: 4, duration: 1.5, velocity: 100 },
    { id: nextId('n'), pitch: 45, start: 6, duration: 1.0, velocity: 92 },
    { id: nextId('n'), pitch: 40, start: 7, duration: 0.75, velocity: 86 },
    { id: nextId('n'), pitch: 41, start: 8, duration: 1.5, velocity: 102 },
    { id: nextId('n'), pitch: 41, start: 10, duration: 1.0, velocity: 94 },
    { id: nextId('n'), pitch: 48, start: 11, duration: 0.75, velocity: 88 },
    { id: nextId('n'), pitch: 43, start: 12, duration: 1.5, velocity: 104 },
    { id: nextId('n'), pitch: 43, start: 14, duration: 1.5, velocity: 96 }
  ];

  const drumNotes = [];
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    // Kick
    drumNotes.push({ id: nextId('n'), pitch: 36, start: b + 0, duration: 0.25, velocity: 112 });
    drumNotes.push({ id: nextId('n'), pitch: 36, start: b + 2.5, duration: 0.25, velocity: 100 });
    // Snare
    drumNotes.push({ id: nextId('n'), pitch: 38, start: b + 1, duration: 0.25, velocity: 106 });
    drumNotes.push({ id: nextId('n'), pitch: 38, start: b + 3, duration: 0.25, velocity: 108 });
    // Closed Hi-Hat 8th notes
    for (let step = 0; step < 8; step++) {
      drumNotes.push({
        id: nextId('n'),
        pitch: step === 7 && bar === 3 ? 46 : 42,
        start: b + step * 0.5,
        duration: 0.2,
        velocity: step % 2 === 0 ? 86 : 64
      });
    }
  }

  return {
    name: 'Sesión Don-Key Studio',
    bpm: 112,
    timeSigNum: 4,
    timeSigDen: 4,
    totalBars: 32,
    playheadBeat: 0,
    isPlaying: false,
    isRecording: false,
    loopEnabled: true,
    loopStartBeat: 0,
    loopEndBeat: 16,
    metronomeEnabled: false,
    zoomPxPerBeat: 48,
    snapDiv: 4, // 1/16 note (4 subdivisions per beat)
    selectedTrackId: pianoTrackId,
    selectedClipId: pianoClipId,
    activeBottomTab: null,
    inspectorOpen: false,
    rightBrowserOpen: typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
    markers: [],
    regions: [],
    pianoRollScaleRoot: 0,
    pianoRollScaleType: 'major',
    octaveOffset: 4, // C4 default for PC keyboard
    masterVolume: 0.88,
    mjReverb: {
      presetId: 'studio-wood',
      bypass: false,
      params: { ...MJReverb.defaults(), mixPct: 35 }
    },
    video: {
      enabled: true,
      url: null,
      name: '',
      missionId: null,
      duration: 0,
      offsetSec: 0,
      muted: true,
      mode: 'hidden', // 'hidden' | 'docked' | 'floating'
      thumbnails: []
    },
    tracks: [
      {
        id: pianoTrackId,
        name: 'Grand Piano',
        type: 'midi',
        engine: 'don-key-gm',
        color: TRACK_COLORS[0],
        volume: 0.85,
        pan: -0.08,
        reverbSend: 0.28,
        transpose: 0,
        mute: false,
        solo: false,
        armed: true,
        soundIndex: 0, // Grand Piano (000-000.sf3)
        customSoundfontName: null,
        midiChannel: 0,
        clips: [
          {
            id: pianoClipId,
            name: 'Acordes Cmaj7',
            startBeat: 0,
            lengthBeats: 16,
            notes: pianoNotes
          }
        ]
      },
      {
        id: bassTrackId,
        name: 'Finger Bass',
        type: 'midi',
        engine: 'don-key-gm',
        color: TRACK_COLORS[1],
        volume: 0.86,
        pan: 0.0,
        reverbSend: 0.08,
        transpose: 0,
        mute: false,
        solo: false,
        armed: false,
        soundIndex: 33, // Electric Bass (finger) (000-033.sf3)
        customSoundfontName: null,
        midiChannel: 1,
        clips: [
          {
            id: bassClipId,
            name: 'Línea de Bajo',
            startBeat: 0,
            lengthBeats: 16,
            notes: bassNotes
          }
        ]
      },
      {
        id: drumTrackId,
        name: 'Batería Standard',
        type: 'midi',
        engine: 'don-key-gm',
        color: TRACK_COLORS[2],
        volume: 0.88,
        pan: 0.04,
        reverbSend: 0.16,
        transpose: 0,
        mute: false,
        solo: false,
        armed: false,
        soundIndex: 128, // Standard Kit (128-000.sf3)
        customSoundfontName: null,
        midiChannel: 9,
        clips: [
          {
            id: drumClipId,
            name: 'Groove 4/4',
            startBeat: 0,
            lengthBeats: 16,
            notes: drumNotes
          }
        ]
      },
      {
        id: audioTrackId,
        name: 'Audio / Voz',
        type: 'audio',
        engine: 'audio',
        color: TRACK_COLORS[3],
        volume: 0.9,
        pan: 0.0,
        reverbSend: 0.2,
        transpose: 0,
        mute: false,
        solo: false,
        armed: false,
        clips: []
      }
    ]
  };
}

class StudioStore {
  constructor() {
    this.state = createStarterProject();
    this.catalog = null;
    this.flatSounds = [];
    this.audioBuffers = new Map(); // clipId -> AudioBuffer
    this.listeners = new Map(); // event -> Set<fn>
    this.history = [];
    this.future = [];
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (set) {
      for (const fn of set) fn(payload, this.state);
    }
    if (event !== 'playhead' && event !== 'meters' && event !== 'noteActivity') {
      const any = this.listeners.get('*');
      if (any) for (const fn of any) fn(event, payload, this.state);
    }
  }

  setCatalog(catalog) {
    this.catalog = catalog;
    const flat = [];
    catalog.families.forEach((fam, familyIndex) => {
      fam.sounds.forEach((s) => {
        flat.push({
          ...s,
          index: flat.length,
          familyIndex,
          familyName: fam.name
        });
      });
    });
    this.flatSounds = flat;
    this.emit('catalogLoaded', catalog);
  }

  getSound(index) {
    if (!this.flatSounds.length) {
      return { index: 0, name: 'Grand Piano', bank: 0, program: 0, file: '000-000.sf3', familyIndex: 0, familyName: 'Pianos' };
    }
    const clamped = ((index % this.flatSounds.length) + this.flatSounds.length) % this.flatSounds.length;
    return this.flatSounds[clamped];
  }

  getSelectedTrack() {
    return this.state.tracks.find((t) => t.id === this.state.selectedTrackId) || this.state.tracks[0] || null;
  }

  getTrack(id) {
    return this.state.tracks.find((t) => t.id === id) || null;
  }

  getSelectedClip() {
    for (const t of this.state.tracks) {
      const c = t.clips.find((cl) => cl.id === this.state.selectedClipId);
      if (c) return { track: t, clip: c };
    }
    return null;
  }

  findClip(clipId) {
    for (const t of this.state.tracks) {
      const c = t.clips.find((cl) => cl.id === clipId);
      if (c) return { track: t, clip: c };
    }
    return null;
  }

  allocateMidiChannel(isDrum = false) {
    if (isDrum) return 9;
    const used = new Set(this.state.tracks.filter((t) => t.type === 'midi').map((t) => t.midiChannel));
    const candidates = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
    for (const ch of candidates) {
      if (!used.has(ch)) return ch;
    }
    return candidates[this.state.tracks.length % candidates.length];
  }

  pushSnapshot() {
    const snap = JSON.stringify({
      tracks: this.state.tracks,
      markers: this.state.markers,
      regions: this.state.regions,
      bpm: this.state.bpm,
      timeSigNum: this.state.timeSigNum,
      timeSigDen: this.state.timeSigDen
    });
    this.history.push(snap);
    if (this.history.length > 40) this.history.shift();
    this.future.length = 0;
  }

  undo() {
    if (!this.history.length) return false;
    const cur = JSON.stringify({
      tracks: this.state.tracks,
      markers: this.state.markers,
      regions: this.state.regions,
      bpm: this.state.bpm,
      timeSigNum: this.state.timeSigNum,
      timeSigDen: this.state.timeSigDen
    });
    this.future.push(cur);
    const prev = JSON.parse(this.history.pop());
    this.state.tracks = prev.tracks;
    this.state.markers = prev.markers || [];
    this.state.regions = prev.regions || [];
    this.state.bpm = prev.bpm;
    this.state.timeSigNum = prev.timeSigNum;
    this.state.timeSigDen = prev.timeSigDen;
    this.emit('tracksChanged');
    this.emit('transportChanged');
    return true;
  }

  redo() {
    if (!this.future.length) return false;
    const cur = JSON.stringify({
      tracks: this.state.tracks,
      markers: this.state.markers,
      regions: this.state.regions,
      bpm: this.state.bpm,
      timeSigNum: this.state.timeSigNum,
      timeSigDen: this.state.timeSigDen
    });
    this.history.push(cur);
    const next = JSON.parse(this.future.pop());
    this.state.tracks = next.tracks;
    this.state.markers = next.markers || [];
    this.state.regions = next.regions || [];
    this.state.bpm = next.bpm;
    this.state.timeSigNum = next.timeSigNum;
    this.state.timeSigDen = next.timeSigDen;
    this.emit('tracksChanged');
    this.emit('transportChanged');
    return true;
  }

  addTrack(type = 'midi', options = {}) {
    this.pushSnapshot();
    const idx = this.state.tracks.length;
    const color = options.color || TRACK_COLORS[idx % TRACK_COLORS.length];
    const soundIndex = options.soundIndex ?? 0;
    const snd = this.getSound(soundIndex);
    const isDrum = snd.bank === 128;

    const track = {
      id: nextId('trk'),
      name: options.name || (type === 'midi' ? snd.name : `Audio ${idx + 1}`),
      type,
      engine: type === 'midi' ? options.engine || 'don-key-gm' : 'audio',
      color,
      volume: options.volume ?? 0.85,
      pan: options.pan ?? 0,
      reverbSend: options.reverbSend ?? (type === 'midi' ? 0.22 : 0.18),
      transpose: 0,
      mute: false,
      solo: false,
      armed: false,
      soundIndex: type === 'midi' ? soundIndex : 0,
      customSoundfontName: null,
      midiChannel: type === 'midi' ? (options.midiChannel ?? this.allocateMidiChannel(isDrum)) : -1,
      clips: options.clips || []
    };

    if (type === 'midi' && track.clips.length === 0 && options.createEmptyClip !== false) {
      const clip = {
        id: nextId('clip'),
        name: `${track.name} 1`,
        startBeat: Math.floor(this.state.playheadBeat / 4) * 4,
        lengthBeats: 8,
        notes: []
      };
      track.clips.push(clip);
      this.state.selectedClipId = clip.id;
    }

    this.state.tracks.push(track);
    this.state.selectedTrackId = track.id;
    this.emit('tracksChanged', track);
    this.emit('selectionChanged');
    return track;
  }

  removeTrack(trackId) {
    if (this.state.tracks.length <= 1) return;
    this.pushSnapshot();
    const removed = this.getTrack(trackId);
    if (removed) {
      for (const c of removed.clips) this.audioBuffers.delete(c.id);
    }
    this.state.tracks = this.state.tracks.filter((t) => t.id !== trackId);
    if (this.state.selectedTrackId === trackId) {
      this.state.selectedTrackId = this.state.tracks[0]?.id || null;
      this.state.selectedClipId = this.state.tracks[0]?.clips[0]?.id || null;
    }
    this.emit('tracksChanged');
    this.emit('selectionChanged');
  }

  selectTrack(trackId, clipId = null) {
    this.state.selectedTrackId = trackId;
    if (clipId) {
      this.state.selectedClipId = clipId;
    } else {
      const t = this.getTrack(trackId);
      if (t && !t.clips.some((c) => c.id === this.state.selectedClipId)) {
        this.state.selectedClipId = t.clips[0]?.id || null;
      }
    }
    this.emit('selectionChanged');
  }

  updateTrack(trackId, patch) {
    const t = this.getTrack(trackId);
    if (!t) return;
    Object.assign(t, patch);
    this.emit('trackUpdated', t);
  }

  addMidiClip(trackId, startBeat = 0, lengthBeats = 8, name = null, notes = []) {
    const t = this.getTrack(trackId);
    if (!t || t.type !== 'midi') return null;
    this.pushSnapshot();
    const clip = {
      id: nextId('clip'),
      name: name || `${t.name} ${t.clips.length + 1}`,
      startBeat: Math.max(0, startBeat),
      lengthBeats: Math.max(1, lengthBeats),
      notes: notes.map((n) => ({ ...n, id: n.id || nextId('n') }))
    };
    t.clips.push(clip);
    this.state.selectedTrackId = t.id;
    this.state.selectedClipId = clip.id;
    this.emit('tracksChanged');
    this.emit('selectionChanged');
    return clip;
  }

  addAudioClip(trackId, audioBuffer, { name = 'Audio Clip', startBeat = 0 } = {}) {
    const t = this.getTrack(trackId);
    if (!t || t.type !== 'audio') return null;
    this.pushSnapshot();
    const beatsPerSec = this.state.bpm / 60;
    const lengthBeats = Math.max(0.5, audioBuffer.duration * beatsPerSec);
    const clip = {
      id: nextId('clip'),
      name,
      startBeat: Math.max(0, startBeat),
      lengthBeats,
      audioDurationSec: audioBuffer.duration,
      offsetSec: 0,
      gainDb: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      reversed: false
    };
    this.audioBuffers.set(clip.id, audioBuffer);
    t.clips.push(clip);
    this.state.selectedTrackId = t.id;
    this.state.selectedClipId = clip.id;
    this.emit('tracksChanged');
    this.emit('selectionChanged');
    return clip;
  }

  splitClipAt(clipId, splitBeat) {
    const found = this.findClip(clipId);
    if (!found) return null;
    const { track, clip } = found;
    if (splitBeat <= clip.startBeat + 0.25 || splitBeat >= clip.startBeat + clip.lengthBeats - 0.25) {
      return null;
    }
    this.pushSnapshot();
    const rel = splitBeat - clip.startBeat;
    const rightLen = clip.lengthBeats - rel;

    if (track.type === 'midi') {
      const leftNotes = [];
      const rightNotes = [];
      for (const n of clip.notes) {
        if (n.start < rel) {
          const leftDur = Math.min(n.duration, rel - n.start);
          if (leftDur > 0.02) leftNotes.push({ ...n, duration: leftDur });
          if (n.start + n.duration > rel + 0.02) {
            rightNotes.push({
              ...n,
              id: nextId('n'),
              start: 0,
              duration: n.start + n.duration - rel
            });
          }
        } else {
          rightNotes.push({ ...n, id: nextId('n'), start: n.start - rel });
        }
      }
      clip.lengthBeats = rel;
      clip.notes = leftNotes;
      const rightClip = {
        id: nextId('clip'),
        name: `${clip.name} (2)`,
        startBeat: splitBeat,
        lengthBeats: rightLen,
        notes: rightNotes
      };
      track.clips.push(rightClip);
      this.state.selectedClipId = rightClip.id;
    } else {
      const secPerBeat = 60 / this.state.bpm;
      const origBuf = this.audioBuffers.get(clip.id);
      clip.lengthBeats = rel;
      const rightClip = {
        ...clip,
        id: nextId('clip'),
        name: `${clip.name} (2)`,
        startBeat: splitBeat,
        lengthBeats: rightLen,
        offsetSec: (clip.offsetSec || 0) + rel * secPerBeat
      };
      if (origBuf) this.audioBuffers.set(rightClip.id, origBuf);
      track.clips.push(rightClip);
      this.state.selectedClipId = rightClip.id;
    }

    this.emit('tracksChanged');
    this.emit('selectionChanged');
    return true;
  }

  duplicateClip(clipId) {
    const found = this.findClip(clipId);
    if (!found) return null;
    const { track, clip } = found;
    this.pushSnapshot();
    const newClip = JSON.parse(JSON.stringify(clip));
    newClip.id = nextId('clip');
    newClip.startBeat = clip.startBeat + clip.lengthBeats;
    if (track.type === 'midi') {
      newClip.notes = newClip.notes.map((n) => ({ ...n, id: nextId('n') }));
    } else {
      const buf = this.audioBuffers.get(clip.id);
      if (buf) this.audioBuffers.set(newClip.id, buf);
    }
    track.clips.push(newClip);
    this.state.selectedClipId = newClip.id;
    this.emit('tracksChanged');
    this.emit('selectionChanged');
    return newClip;
  }

  deleteClip(clipId) {
    const found = this.findClip(clipId);
    if (!found) return false;
    this.pushSnapshot();
    const { track } = found;
    track.clips = track.clips.filter((c) => c.id !== clipId);
    this.audioBuffers.delete(clipId);
    if (this.state.selectedClipId === clipId) {
      this.state.selectedClipId = track.clips[0]?.id || null;
    }
    this.emit('tracksChanged');
    this.emit('selectionChanged');
    return true;
  }

  setBottomTab(tab) {
    this.state.activeBottomTab = tab;
    this.emit('tabChanged', tab);
  }

  toggleBottomTab(tab) {
    this.setBottomTab(this.state.activeBottomTab === tab ? null : tab);
  }

  setInspectorOpen(open) {
    this.state.inspectorOpen = Boolean(open);
    this.emit('inspectorChanged', this.state.inspectorOpen);
  }

  toggleInspector() {
    this.setInspectorOpen(!this.state.inspectorOpen);
  }

  setRightBrowserOpen(open) {
    this.state.rightBrowserOpen = Boolean(open);
    this.emit('rightBrowserChanged', this.state.rightBrowserOpen);
  }

  toggleRightBrowser() {
    this.setRightBrowserOpen(!this.state.rightBrowserOpen);
  }

  setPlayhead(beat) {
    this.state.playheadBeat = Math.max(0, beat);
    this.emit('playhead', this.state.playheadBeat);
  }

  snapBeat(beat) {
    if (!this.state.snapDiv || this.state.snapDiv <= 0) return Math.max(0, beat);
    const step = 1 / this.state.snapDiv;
    return Math.max(0, Math.round(beat / step) * step);
  }

  addMarker(beat, name = null, color = '#e09a2b') {
    this.pushSnapshot();
    const marker = {
      id: nextId('mrk'),
      beat: Math.max(0, beat),
      name: name || `M${this.state.markers.length + 1}`,
      color
    };
    this.state.markers.push(marker);
    this.emit('tracksChanged');
    return marker;
  }

  removeMarker(id) {
    this.pushSnapshot();
    this.state.markers = this.state.markers.filter((m) => m.id !== id);
    this.emit('tracksChanged');
  }

  addRegion(startBeat, endBeat, name = null, color = '#2bb5a3') {
    const s = Math.max(0, Math.min(startBeat, endBeat));
    const e = Math.max(s + 0.5, Math.max(startBeat, endBeat));
    this.pushSnapshot();
    const region = {
      id: nextId('reg'),
      startBeat: s,
      endBeat: e,
      name: name || `Región ${this.state.regions.length + 1}`,
      color
    };
    this.state.regions.push(region);
    this.emit('tracksChanged');
    return region;
  }

  removeRegion(id) {
    this.pushSnapshot();
    this.state.regions = this.state.regions.filter((r) => r.id !== id);
    this.emit('tracksChanged');
  }
}

export const store = new StudioStore();
export default store;
