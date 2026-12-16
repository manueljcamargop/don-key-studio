import { store } from '../state/store.js';
import { audioEngine } from './audioEngine.js';

/**
 * Live Web MIDI API controller
 */
export class WebMIDIController {
  constructor() {
    this.access = null;
    this.connectedInputs = [];
    this.enabled = false;
  }

  async init() {
    if (!navigator.requestMIDIAccess) {
      store.emit('midiStatus', { supported: false, count: 0, names: [] });
      return false;
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.bindInputs();
      this.access.onstatechange = () => this.bindInputs();
      this.enabled = true;
      return true;
    } catch (err) {
      console.warn('[WebMIDI] Acceso no concedido:', err);
      store.emit('midiStatus', { supported: true, count: 0, names: [], error: err.message });
      return false;
    }
  }

  bindInputs() {
    if (!this.access) return;
    const names = [];
    for (const input of this.access.inputs.values()) {
      names.push(input.name || 'Dispositivo MIDI');
      input.onmidimessage = (ev) => this.handleMessage(ev.data);
    }
    this.connectedInputs = names;
    store.emit('midiStatus', { supported: true, count: names.length, names });
  }

  handleMessage(data) {
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const d1 = data[1];
    const d2 = data[2] ?? 0;

    const armedMidi = store.state.tracks.find((t) => t.type === 'midi' && t.armed);
    const sel = store.getSelectedTrack();
    const track = armedMidi || (sel?.type === 'midi' ? sel : store.state.tracks.find((t) => t.type === 'midi'));
    if (!track || track.type !== 'midi') return;

    if (status === 0x90 && d2 > 0) {
      audioEngine.playNoteLive(track, d1, d2);
      if (store.state.isRecording) audioEngine.recordMidiNoteOn(d1, d2);
    } else if (status === 0x80 || (status === 0x90 && d2 === 0)) {
      audioEngine.stopNoteLive(track, d1);
      if (store.state.isRecording) audioEngine.recordMidiNoteOff(d1);
    } else if (status === 0xc0) {
      // Program Change (Bank 0)
      store.updateTrack(track.id, { soundIndex: d1 % 128 });
      audioEngine.preloadTrackSound(track);
    }
  }
}

export const webMidi = new WebMIDIController();

/**
 * Standard MIDI File (.mid SMF Type 0 / Type 1) parser -> DAW tracks/clips
 */
export function parseMidiFile(arrayBuffer, fallbackName = 'Archivo MIDI') {
  const data = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  let pos = 0;

  const readStr = (len) => {
    let s = '';
    for (let i = 0; i < len; i++) s += String.fromCharCode(data[pos++]);
    return s;
  };
  const readU32 = () => {
    const v = view.getUint32(pos, false);
    pos += 4;
    return v;
  };
  const readU16 = () => {
    const v = view.getUint16(pos, false);
    pos += 2;
    return v;
  };
  const readVLQ = () => {
    let val = 0;
    while (pos < data.length) {
      const b = data[pos++];
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return val;
  };

  if (readStr(4) !== 'MThd') {
    throw new Error('Archivo .mid inválido (falta cabecera MThd)');
  }
  const headerLen = readU32();
  const format = readU16();
  const numTracks = readU16();
  const division = readU16();
  pos = 8 + headerLen;

  const ppq = (division & 0x8000) ? 480 : division;
  let bpm = store.state.bpm;
  const parsedTracks = [];

  for (let t = 0; t < numTracks && pos < data.length; t++) {
    if (readStr(4) !== 'MTrk') break;
    const trackLen = readU32();
    const trackEnd = Math.min(data.length, pos + trackLen);

    let tick = 0;
    let runningStatus = 0;
    let trackName = '';
    let program = 0;
    let isDrumTrack = false;
    const openNotes = new Map(); // `${ch}:${pitch}` -> { startBeat, velocity }
    const notes = [];

    while (pos < trackEnd) {
      const delta = readVLQ();
      tick += delta;
      if (pos >= trackEnd) break;

      let status = data[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        const metaType = data[pos++];
        const len = readVLQ();
        const startPos = pos;
        if (metaType === 0x03 && len > 0) {
          trackName = new TextDecoder().decode(data.slice(pos, pos + len)).trim();
        } else if (metaType === 0x51 && len === 3) {
          const usPerBeat = (data[pos] << 16) | (data[pos + 1] << 8) | data[pos + 2];
          if (usPerBeat > 0) bpm = Math.round(60000000 / usPerBeat);
        }
        pos = startPos + len;
      } else if (status === 0xf0 || status === 0xf7) {
        const len = readVLQ();
        pos += len;
      } else {
        const type = status & 0xf0;
        const ch = status & 0x0f;
        if (ch === 9) isDrumTrack = true;

        if (type === 0x90) {
          const pitch = data[pos++];
          const vel = data[pos++];
          const beat = tick / ppq;
          const key = `${ch}:${pitch}`;
          if (vel > 0) {
            openNotes.set(key, { startBeat: beat, velocity: vel });
          } else {
            const on = openNotes.get(key);
            if (on) {
              notes.push({
                pitch,
                start: on.startBeat,
                duration: Math.max(0.0625, beat - on.startBeat),
                velocity: on.velocity
              });
              openNotes.delete(key);
            }
          }
        } else if (type === 0x80) {
          const pitch = data[pos++];
          pos++; // release vel
          const beat = tick / ppq;
          const key = `${ch}:${pitch}`;
          const on = openNotes.get(key);
          if (on) {
            notes.push({
              pitch,
              start: on.startBeat,
              duration: Math.max(0.0625, beat - on.startBeat),
              velocity: on.velocity
            });
            openNotes.delete(key);
          }
        } else if (type === 0xc0) {
          program = data[pos++];
        } else if (type === 0xd0) {
          pos++;
        } else {
          pos += 2;
        }
      }
    }

    // Close lingering notes
    const endBeat = tick / ppq;
    for (const [key, on] of openNotes.entries()) {
      const pitch = Number(key.split(':')[1]);
      notes.push({
        pitch,
        start: on.startBeat,
        duration: Math.max(0.25, endBeat - on.startBeat),
        velocity: on.velocity
      });
    }

    if (notes.length > 0) {
      const maxEnd = Math.max(...notes.map((n) => n.start + n.duration));
      parsedTracks.push({
        name: trackName || `${fallbackName.replace(/\.mid$/i, '')} ${parsedTracks.length + 1}`,
        soundIndex: isDrumTrack ? 128 : program,
        isDrum: isDrumTrack,
        lengthBeats: Math.max(4, Math.ceil(maxEnd / 4) * 4),
        notes
      });
    }
    pos = trackEnd;
  }

  return { format, bpm, tracks: parsedTracks };
}
