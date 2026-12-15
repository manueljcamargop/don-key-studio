import { store } from '../state/store.js';
import { audioEngine, encodeWav16Stereo } from '../audio/audioEngine.js';
import { parseDawProjectFile } from './dawProjectIO.js';

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function blobToBase64(blob) {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export async function serializeProject() {
  const s = store.state;
  const audioAssets = {};

  for (const [clipId, buf] of store.audioBuffers.entries()) {
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
    const wav = encodeWav16Stereo(ch0, ch1, buf.sampleRate);
    audioAssets[clipId] = await blobToBase64(wav);
  }

  return {
    format: 'don-key-studio-project',
    version: 1,
    savedAt: new Date().toISOString(),
    name: s.name,
    bpm: s.bpm,
    timeSigNum: s.timeSigNum,
    timeSigDen: s.timeSigDen,
    totalBars: s.totalBars,
    loopEnabled: s.loopEnabled,
    loopStartBeat: s.loopStartBeat,
    loopEndBeat: s.loopEndBeat,
    metronomeEnabled: s.metronomeEnabled,
    masterVolume: s.masterVolume,
    mjReverb: s.mjReverb,
    video: {
      missionId: s.video.missionId,
      name: s.video.name,
      offsetSec: s.video.offsetSec,
      muted: s.video.muted
    },
    tracks: s.tracks,
    markers: s.markers,
    regions: s.regions,
    tempoEvents: s.tempoEvents,
    timeSigEvents: s.timeSigEvents,
    audioAssets
  };
}

export async function saveProjectFile() {
  const payload = await serializeProject();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const safeName = (store.state.name || 'proyecto-don-key').replace(/[^a-zA-Z0-9_-]+/g, '_');
  downloadBlob(blob, `${safeName}.dkproj`);
}

async function isZipFile(file) {
  if (/\.dawproject$/i.test(file.name || '')) return true;
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b;
}

function finalizeLoadedState() {
  const s = store.state;
  audioEngine.syncTracksGraph();
  audioEngine.updateMJReverb();
  audioEngine.updateMasterVolume(s.masterVolume);
  store.emit('tracksChanged');
  store.emit('selectionChanged');
  store.emit('transportChanged');
  store.emit('reverbChanged');
}

export async function loadProjectFile(file, videoEngine = null) {
  if (await isZipFile(file)) {
    const ab = await file.arrayBuffer();
    const parsed = await parseDawProjectFile(ab, file.name, audioEngine);

    audioEngine.stop();
    store.audioBuffers.clear();

    const s = store.state;
    s.name = parsed.name;
    s.bpm = parsed.bpm;
    s.timeSigNum = parsed.timeSigNum;
    s.timeSigDen = parsed.timeSigDen;
    s.totalBars = parsed.totalBars;
    s.loopEnabled = false;
    s.loopStartBeat = 0;
    s.loopEndBeat = parsed.loopEndBeat;
    if (parsed.masterVolume !== null) s.masterVolume = parsed.masterVolume;
    s.tracks = parsed.tracks;
    s.markers = [];
    s.regions = [];
    s.tempoEvents = [];
    s.timeSigEvents = [];
    s.selectedTrackId = s.tracks[0]?.id || null;
    s.selectedClipId = s.tracks[0]?.clips?.[0]?.id || null;
    s.playheadBeat = 0;

    for (const [clipId, buf] of parsed.audioBuffers.entries()) {
      store.audioBuffers.set(clipId, buf);
    }

    finalizeLoadedState();
    return {
      format: 'dawproject',
      trackCount: parsed.tracks.length,
      missingAudioCount: parsed.missingAudioCount
    };
  }

  const text = await file.text();
  const data = JSON.parse(text);
  if (data.format !== 'don-key-studio-project') {
    throw new Error('El archivo no es un proyecto válido (.dkproj o .dawproject).');
  }

  audioEngine.stop();
  store.audioBuffers.clear();

  const s = store.state;
  s.name = data.name || file.name.replace(/\.dkproj$/i, '');
  s.bpm = Number(data.bpm) || 120;
  s.timeSigNum = Number(data.timeSigNum) || 4;
  s.timeSigDen = Number(data.timeSigDen) || 4;
  s.totalBars = Number(data.totalBars) || 32;
  s.loopEnabled = Boolean(data.loopEnabled);
  s.loopStartBeat = Number(data.loopStartBeat) || 0;
  s.loopEndBeat = Number(data.loopEndBeat) || 16;
  s.metronomeEnabled = Boolean(data.metronomeEnabled);
  s.masterVolume = data.masterVolume ?? 0.88;
  if (data.mjReverb) s.mjReverb = data.mjReverb;
  s.tracks = Array.isArray(data.tracks) ? data.tracks : [];
  s.markers = Array.isArray(data.markers) ? data.markers : [];
  s.regions = Array.isArray(data.regions) ? data.regions : [];
  s.tempoEvents = Array.isArray(data.tempoEvents) ? data.tempoEvents : [];
  s.timeSigEvents = Array.isArray(data.timeSigEvents) ? data.timeSigEvents : [];
  s.selectedTrackId = s.tracks[0]?.id || null;
  s.selectedClipId = s.tracks[0]?.clips?.[0]?.id || null;
  s.playheadBeat = 0;

  // Decode audio clip assets
  if (data.audioAssets && Object.keys(data.audioAssets).length > 0) {
    const ctx = await audioEngine.ensureContext();
    for (const [clipId, b64] of Object.entries(data.audioAssets)) {
      try {
        const ab = base64ToArrayBuffer(b64);
        const decoded = await ctx.decodeAudioData(ab);
        store.audioBuffers.set(clipId, decoded);
      } catch (err) {
        console.warn('[projectIO] No se pudo decodificar clip de audio:', clipId, err);
      }
    }
  }

  // Restore built-in mission video if saved
  if (data.video && videoEngine) {
    s.video.offsetSec = Number(data.video.offsetSec) || 0;
    s.video.muted = data.video.muted !== false;
    if (data.video.missionId) {
      await videoEngine.loadMission(data.video.missionId);
    }
  }

  finalizeLoadedState();
  return {
    format: 'dkproj',
    trackCount: s.tracks.length,
    missingAudioCount: 0
  };
}

/**
 * Import tracks and clips from a .dawproject archive into the active session.
 */
export async function importDawProjectFile(file) {
  const existingChannels = store.state.tracks
    .filter((t) => t.type === 'midi' && t.midiChannel >= 0 && t.midiChannel !== 9)
    .map((t) => t.midiChannel);

  const ab = await file.arrayBuffer();
  const parsed = await parseDawProjectFile(ab, file.name, audioEngine, existingChannels);
  if (!parsed.tracks.length) {
    throw new Error('El archivo .dawproject no contiene pistas MIDI ni de audio.');
  }

  store.pushSnapshot();
  const s = store.state;
  s.bpm = parsed.bpm;
  if (parsed.totalBars > s.totalBars) s.totalBars = parsed.totalBars;

  for (const [clipId, buf] of parsed.audioBuffers.entries()) {
    store.audioBuffers.set(clipId, buf);
  }
  for (const tr of parsed.tracks) {
    tr.armed = false;
    s.tracks.push(tr);
  }

  s.selectedTrackId = parsed.tracks[0].id;
  s.selectedClipId = parsed.tracks[0].clips?.[0]?.id || null;

  audioEngine.syncTracksGraph();
  store.emit('tracksChanged');
  store.emit('selectionChanged');
  store.emit('transportChanged');

  return {
    name: parsed.name,
    trackCount: parsed.tracks.length,
    bpm: parsed.bpm,
    missingAudioCount: parsed.missingAudioCount
  };
}
