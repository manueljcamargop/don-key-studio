import { unzipSync, strFromU8 } from 'fflate';
import { TRACK_COLORS } from '../state/constants.js';
import { nextId, store } from '../state/store.js';

const GM_KEYWORD_HINTS = [
  [/drum|bater|kit|kick|snare|perc|808|909|hat/i, 128],
  [/sub\s*bass|finger\s*bass|bass|bajo/i, 33],
  [/synth\s*bass/i, 38],
  [/slap/i, 36],
  [/ep|electric\s*piano|rhodes|wurlitzer|tine/i, 4],
  [/clav/i, 7],
  [/harpsi/i, 6],
  [/piano|keys|teclado/i, 0],
  [/hammond|organ|órgano/i, 16],
  [/nylon|acoust.*guitar|española/i, 24],
  [/clean.*guitar|jazz.*guitar/i, 27],
  [/dist|overdr|rock.*guitar|electric.*guitar|guitarra/i, 29],
  [/violin|violín/i, 40],
  [/cello|chelo/i, 42],
  [/string|cuerda|orch/i, 48],
  [/choir|coro|voz|vocal|aah/i, 52],
  [/trumpet|trompeta/i, 56],
  [/trombone|trombón/i, 57],
  [/brass|metal/i, 61],
  [/sax/i, 65],
  [/oboe/i, 68],
  [/clarinet/i, 71],
  [/flute|flauta/i, 73],
  [/lead|saw|square|solo/i, 80],
  [/pad|atmos|warm|ambient/i, 89],
  [/pluck|marimba|mallet|vib/i, 12]
];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function numAttr(el, name, fallback = null) {
  if (!el) return fallback;
  const raw = el.getAttribute(name);
  if (raw === null || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function boolAttr(el, name, fallback = false) {
  if (!el) return fallback;
  const raw = el.getAttribute(name);
  if (raw === null) return fallback;
  return raw === 'true' || raw === '1';
}

function normalizeZipPath(path) {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function buildZipLookup(entries) {
  const byLower = new Map();
  for (const [rawKey, data] of Object.entries(entries)) {
    const clean = normalizeZipPath(rawKey);
    byLower.set(clean.toLowerCase(), { path: clean, data });
    try {
      const decoded = decodeURIComponent(clean).toLowerCase();
      if (!byLower.has(decoded)) byLower.set(decoded, { path: clean, data });
    } catch (_) {}
  }
  return byLower;
}

function findZipEntry(lookup, targetPath) {
  if (!targetPath) return null;
  const norm = normalizeZipPath(targetPath).toLowerCase();
  if (lookup.has(norm)) return lookup.get(norm);
  try {
    const dec = decodeURIComponent(norm);
    if (lookup.has(dec)) return lookup.get(dec);
  } catch (_) {}
  const base = norm.split('/').pop();
  if (base) {
    for (const [k, v] of lookup.entries()) {
      if (k.endsWith('/' + base) || k === base) return v;
    }
  }
  return null;
}

function parseXmlDoc(u8, label) {
  const xmlText = strFromU8(u8);
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) {
    throw new Error(`XML inválido en ${label}: ${err.textContent?.slice(0, 120) || 'error de sintaxis'}`);
  }
  return doc;
}

function toBeats(val, unit, bpm) {
  if (!Number.isFinite(val)) return 0;
  return unit === 'seconds' ? val * (bpm / 60) : val;
}

function toSeconds(val, unit, bpm) {
  if (!Number.isFinite(val)) return 0;
  return unit === 'beats' ? val * (60 / bpm) : val;
}

function normalizeCssColor(colorStr, fallback) {
  if (!colorStr || typeof colorStr !== 'string') return fallback;
  const s = colorStr.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  // DAWproject colors may include ARGB or RGBA 8-hex; keep standard 6-digit RGB
  if (/^#[0-9a-fA-F]{8}$/.test(s)) return '#' + s.slice(3);
  return fallback;
}

function parseLinearVolume(volEl, fallback = 0.85) {
  if (!volEl) return fallback;
  const val = numAttr(volEl, 'value', null);
  if (val === null) return fallback;
  const unit = (volEl.getAttribute('unit') || 'linear').toLowerCase();
  let lin = val;
  if (unit === 'decibel') lin = Math.pow(10, val / 20);
  else if (unit === 'percent') lin = val / 100;
  return clamp(lin, 0, 1.2);
}

function parsePanValue(panEl, fallback = 0) {
  if (!panEl) return fallback;
  const val = numAttr(panEl, 'value', null);
  if (val === null) return fallback;
  const min = numAttr(panEl, 'min', null);
  const max = numAttr(panEl, 'max', null);
  const unit = (panEl.getAttribute('unit') || '').toLowerCase();
  if (min === 0 && max === 1) return clamp(val * 2 - 1, -1, 1);
  if (unit === 'percent') return clamp(val / 100, -1, 1);
  return clamp(val, -1, 1);
}

function guessGmSoundIndex(trackName, deviceNames, isDrum) {
  if (isDrum) return 128;
  const haystack = `${trackName || ''} ${(deviceNames || []).join(' ')}`.trim();
  for (const [regex, idx] of GM_KEYWORD_HINTS) {
    if (regex.test(haystack)) return idx;
  }
  const sounds = store.flatSounds || [];
  if (sounds.length && haystack) {
    const lower = haystack.toLowerCase();
    const match = sounds.find((s) => lower.includes(s.name.toLowerCase()));
    if (match) return match.index;
  }
  return 0;
}

function directChildren(el, tagName = null) {
  const out = [];
  for (let child = el.firstElementChild; child; child = child.nextElementSibling) {
    if (!tagName || child.tagName === tagName) out.push(child);
  }
  return out;
}

function indexElementsById(root) {
  const map = new Map();
  const walk = (el) => {
    const id = el.getAttribute('id');
    if (id) map.set(id, el);
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) walk(c);
  };
  walk(root);
  return map;
}

function extractTransport(projectEl) {
  const transport = directChildren(projectEl, 'Transport')[0];
  let bpm = 120;
  let timeSigNum = 4;
  let timeSigDen = 4;

  if (transport) {
    const tempoEl = directChildren(transport, 'Tempo')[0];
    const tVal = numAttr(tempoEl, 'value', null);
    if (tVal && tVal > 0) bpm = clamp(Math.round(tVal * 100) / 100, 20, 300);

    const tsEl = directChildren(transport, 'TimeSignature')[0];
    if (tsEl) {
      timeSigNum = clamp(Math.round(numAttr(tsEl, 'numerator', 4)), 1, 16);
      timeSigDen = clamp(Math.round(numAttr(tsEl, 'denominator', 4)), 1, 16);
    }
  }

  // Fallback: TempoAutomation initial RealPoint
  const arr = directChildren(projectEl, 'Arrangement')[0];
  if (arr && bpm === 120) {
    const tempoAuto = directChildren(arr, 'TempoAutomation')[0];
    const firstPt = tempoAuto ? directChildren(tempoAuto, 'RealPoint')[0] : null;
    const ptVal = numAttr(firstPt, 'value', null);
    if (ptVal && ptVal > 0) bpm = clamp(Math.round(ptVal * 100) / 100, 20, 300);
  }

  return { bpm, timeSigNum, timeSigDen };
}

function extractStructureTracks(projectEl) {
  const structure = directChildren(projectEl, 'Structure')[0];
  const tracks = [];
  let masterVolume = null;

  if (!structure) return { tracks, masterVolume };

  const parseChannelInfo = (channelEl) => {
    if (!channelEl) {
      return {
        role: 'regular',
        volume: 0.85,
        pan: 0,
        mute: false,
        solo: false,
        reverbSend: 0.18,
        deviceNames: []
      };
    }
    const role = (channelEl.getAttribute('role') || 'regular').toLowerCase();
    const volEl = directChildren(channelEl, 'Volume')[0];
    const panEl = directChildren(channelEl, 'Pan')[0];
    const muteEl = directChildren(channelEl, 'Mute')[0];
    const sendsEl = directChildren(channelEl, 'Sends')[0];
    const devicesEl = directChildren(channelEl, 'Devices')[0];

    let reverbSend = 0.18;
    if (sendsEl) {
      const send = directChildren(sendsEl, 'Send')[0];
      const sendVol = send ? directChildren(send, 'Volume')[0] : null;
      if (sendVol) reverbSend = clamp(parseLinearVolume(sendVol, 0.18), 0, 1);
    }

    const deviceNames = [];
    if (devicesEl) {
      for (const dev of directChildren(devicesEl)) {
        const dName = dev.getAttribute('deviceName') || dev.getAttribute('name');
        if (dName) deviceNames.push(dName);
      }
    }

    return {
      role,
      volume: parseLinearVolume(volEl, 0.85),
      pan: parsePanValue(panEl, 0),
      mute: boolAttr(muteEl, 'value', false),
      solo: boolAttr(channelEl, 'solo', false),
      reverbSend,
      deviceNames
    };
  };

  const walkTrack = (trackEl) => {
    const id = trackEl.getAttribute('id') || nextId('dp-trk');
    const name = trackEl.getAttribute('name') || 'Pista';
    const color = trackEl.getAttribute('color');
    const contentType = (trackEl.getAttribute('contentType') || '').toLowerCase().split(/\s+/).filter(Boolean);
    const channelEl = directChildren(trackEl, 'Channel')[0];
    const channel = parseChannelInfo(channelEl);

    if (channel.role === 'master') {
      masterVolume = channel.volume;
    } else if (channel.role !== 'vca') {
      tracks.push({ id, name, color, contentType, channel });
    }

    for (const childTrack of directChildren(trackEl, 'Track')) {
      walkTrack(childTrack);
    }
  };

  for (const child of directChildren(structure)) {
    if (child.tagName === 'Track') {
      walkTrack(child);
    } else if (child.tagName === 'Channel') {
      const ch = parseChannelInfo(child);
      if (ch.role === 'master') masterVolume = ch.volume;
    }
  }

  return { tracks, masterVolume };
}

function extractNotesFromNotesEl(notesEl, inheritedUnit, clipCtx, bpm) {
  const unit = notesEl.getAttribute('timeUnit') || inheritedUnit || 'beats';
  const playStart = clipCtx.playStartBeats || 0;
  const clipDur = clipCtx.durationBeats;
  const loopStart = clipCtx.loopStartBeats;
  const loopEnd = clipCtx.loopEndBeats;
  const hasLoop = Number.isFinite(loopStart) && Number.isFinite(loopEnd) && loopEnd > loopStart + 0.01;
  const loopLen = hasLoop ? loopEnd - loopStart : 0;

  const rawNotes = [];
  let hasDrumChannel = false;

  for (const nEl of directChildren(notesEl, 'Note')) {
    const t = numAttr(nEl, 'time', 0);
    const d = numAttr(nEl, 'duration', 0.25);
    const key = clamp(Math.round(numAttr(nEl, 'key', 60)), 0, 127);
    const ch = Math.round(numAttr(nEl, 'channel', 0));
    const rawVel = numAttr(nEl, 'vel', 0.8);
    const velocity = rawVel <= 1.0
      ? clamp(Math.round(rawVel * 127), 1, 127)
      : clamp(Math.round(rawVel), 1, 127);

    if (ch === 9) hasDrumChannel = true;

    const startBeat = toBeats(t, unit, bpm);
    const durBeat = Math.max(0.0625, toBeats(d, unit, bpm));
    rawNotes.push({ pitch: key, start: startBeat, duration: durBeat, velocity });
  }

  if (!rawNotes.length) return { notes: [], hasDrumChannel, maxEnd: 0 };

  const outNotes = [];
  if (hasLoop && Number.isFinite(clipDur) && clipDur > loopEnd - playStart) {
    // Unroll looped notes across the clip's visible duration
    for (const rn of rawNotes) {
      if (rn.start < loopStart && rn.start >= playStart) {
        outNotes.push({ ...rn, start: rn.start - playStart });
      } else if (rn.start >= loopStart && rn.start < loopEnd) {
        for (let rep = 0; ; rep++) {
          const abs = rn.start + rep * loopLen - playStart;
          if (abs >= clipDur) break;
          if (abs >= 0) {
            outNotes.push({
              ...rn,
              start: abs,
              duration: Math.min(rn.duration, clipDur - abs)
            });
          }
        }
      }
    }
  } else {
    for (const rn of rawNotes) {
      const shifted = rn.start - playStart;
      if (shifted + rn.duration <= 0) continue;
      if (Number.isFinite(clipDur) && shifted >= clipDur) continue;
      const clippedStart = Math.max(0, shifted);
      const clippedDur = Number.isFinite(clipDur)
        ? Math.min(rn.duration - (clippedStart - shifted), clipDur - clippedStart)
        : rn.duration;
      if (clippedDur > 0.02) {
        outNotes.push({
          ...rn,
          start: clippedStart,
          duration: Math.max(0.0625, clippedDur)
        });
      }
    }
  }

  const maxEnd = outNotes.length
    ? Math.max(...outNotes.map((n) => n.start + n.duration))
    : 0;

  return { notes: outNotes, hasDrumChannel, maxEnd };
}

function findFirstAudioElement(el, inheritedUnit) {
  let currentUnit = el.getAttribute('timeUnit') || inheritedUnit;
  if (el.tagName === 'Warps') {
    currentUnit = el.getAttribute('contentTimeUnit') || currentUnit;
  }
  if (el.tagName === 'Audio') {
    return { audioEl: el, contentUnit: currentUnit };
  }
  for (const child of directChildren(el)) {
    if (child.tagName === 'Audio' || child.tagName === 'Warps' || child.tagName === 'Lanes' || child.tagName === 'Timeline') {
      const found = findFirstAudioElement(child, currentUnit);
      if (found) return found;
    }
  }
  return null;
}

function collectClipContent(contentEl, unit, clipCtx, bpm, idMap, outMidi, outAudio, depth = 0) {
  if (!contentEl || depth > 8) return;
  const tag = contentEl.tagName;
  const elUnit = contentEl.getAttribute('timeUnit') || unit;

  if (tag === 'Notes') {
    const { notes, hasDrumChannel, maxEnd } = extractNotesFromNotesEl(contentEl, elUnit, clipCtx, bpm);
    if (notes.length > 0) {
      outMidi.push({
        name: clipCtx.name || contentEl.getAttribute('name') || 'Clip MIDI',
        startBeat: clipCtx.startBeat,
        lengthBeats: Math.max(1, clipCtx.durationBeats || Math.ceil(maxEnd / 4) * 4),
        notes,
        hasDrumChannel
      });
    }
    return;
  }

  if (tag === 'Audio' || tag === 'Warps') {
    const found = findFirstAudioElement(contentEl, elUnit);
    if (found) {
      const fileEl = directChildren(found.audioEl, 'File')[0];
      const filePath = fileEl?.getAttribute('path');
      if (filePath) {
        const audioDurSec = numAttr(found.audioEl, 'duration', null);
        const durBeats = clipCtx.durationBeats || (audioDurSec ? audioDurSec * (bpm / 60) : 4);
        outAudio.push({
          name: clipCtx.name || found.audioEl.getAttribute('name') || filePath.split('/').pop() || 'Audio',
          startBeat: clipCtx.startBeat,
          lengthBeats: Math.max(0.25, durBeats),
          offsetSec: Math.max(0, clipCtx.playStartSec || 0),
          fadeInSec: Math.max(0, clipCtx.fadeInSec || 0),
          fadeOutSec: Math.max(0, clipCtx.fadeOutSec || 0),
          filePath,
          external: boolAttr(fileEl, 'external', false)
        });
      }
    }
    return;
  }

  if (tag === 'Lanes' || tag === 'Timeline' || tag === 'Clips') {
    for (const child of directChildren(contentEl)) {
      if (child.tagName === 'Clip') {
        collectClipElement(child, elUnit, clipCtx.trackId, bpm, idMap, outMidi, outAudio, clipCtx.startBeat);
      } else {
        collectClipContent(child, elUnit, clipCtx, bpm, idMap, outMidi, outAudio, depth + 1);
      }
    }
  }
}

function collectClipElement(clipEl, parentUnit, trackId, bpm, idMap, outMidi, outAudio, baseOffsetBeats = 0) {
  if (!boolAttr(clipEl, 'enable', true)) return;

  const startRaw = numAttr(clipEl, 'time', 0);
  const durRaw = numAttr(clipEl, 'duration', null);
  const startBeat = Math.max(0, baseOffsetBeats + toBeats(startRaw, parentUnit, bpm));
  const durationBeats = durRaw !== null ? Math.max(0.0625, toBeats(durRaw, parentUnit, bpm)) : null;

  const contentUnit = clipEl.getAttribute('contentTimeUnit') || parentUnit || 'beats';
  const fadeUnit = clipEl.getAttribute('fadeTimeUnit') || parentUnit || 'seconds';

  const playStartRaw = numAttr(clipEl, 'playStart', 0);
  const loopStartRaw = numAttr(clipEl, 'loopStart', null);
  const loopEndRaw = numAttr(clipEl, 'loopEnd', null);
  const fadeInRaw = numAttr(clipEl, 'fadeInTime', 0);
  const fadeOutRaw = numAttr(clipEl, 'fadeOutTime', 0);

  const clipCtx = {
    trackId,
    name: clipEl.getAttribute('name') || null,
    startBeat,
    durationBeats,
    playStartBeats: toBeats(playStartRaw, contentUnit, bpm),
    playStartSec: toSeconds(playStartRaw, contentUnit, bpm),
    loopStartBeats: loopStartRaw !== null ? toBeats(loopStartRaw, contentUnit, bpm) : null,
    loopEndBeats: loopEndRaw !== null ? toBeats(loopEndRaw, contentUnit, bpm) : null,
    fadeInSec: toSeconds(fadeInRaw, fadeUnit, bpm),
    fadeOutSec: toSeconds(fadeOutRaw, fadeUnit, bpm)
  };

  let children = directChildren(clipEl);
  if (children.length === 0) {
    const refId = clipEl.getAttribute('reference');
    const refEl = refId ? idMap.get(refId) : null;
    if (refEl) {
      collectClipContent(refEl, contentUnit, clipCtx, bpm, idMap, outMidi, outAudio, 0);
    }
    return;
  }

  for (const child of children) {
    collectClipContent(child, contentUnit, clipCtx, bpm, idMap, outMidi, outAudio, 0);
  }
}

function collectTrackTimelines(el, inheritedUnit, inheritedTrackId, bpm, idMap, trackBuckets) {
  const tag = el.tagName;
  if (tag === 'Points' || tag === 'markers' || tag === 'Markers' || tag === 'Video' || tag === 'TempoAutomation' || tag === 'TimeSignatureAutomation') {
    return;
  }

  const unit = el.getAttribute('timeUnit') || inheritedUnit || 'beats';
  const trackId = el.getAttribute('track') || inheritedTrackId || null;

  const ensureBucket = (tid) => {
    const key = tid || '__unassigned__';
    if (!trackBuckets.has(key)) trackBuckets.set(key, { midiClips: [], audioClips: [] });
    return trackBuckets.get(key);
  };

  if (tag === 'Clips') {
    const bucket = ensureBucket(trackId);
    for (const child of directChildren(el)) {
      if (child.tagName === 'Clip') {
        collectClipElement(child, unit, trackId, bpm, idMap, bucket.midiClips, bucket.audioClips);
      }
    }
    return;
  }

  if (tag === 'Clip') {
    const bucket = ensureBucket(trackId);
    collectClipElement(el, unit, trackId, bpm, idMap, bucket.midiClips, bucket.audioClips);
    return;
  }

  if (tag === 'Notes') {
    const bucket = ensureBucket(trackId);
    const { notes, hasDrumChannel, maxEnd } = extractNotesFromNotesEl(el, unit, { playStartBeats: 0 }, bpm);
    if (notes.length > 0) {
      bucket.midiClips.push({
        name: el.getAttribute('name') || 'Clip MIDI',
        startBeat: 0,
        lengthBeats: Math.max(4, Math.ceil(maxEnd / 4) * 4),
        notes,
        hasDrumChannel
      });
    }
    return;
  }

  if (tag === 'Audio' || tag === 'Warps') {
    const bucket = ensureBucket(trackId);
    collectClipContent(el, unit, { trackId, startBeat: 0, playStartSec: 0, fadeInSec: 0, fadeOutSec: 0 }, bpm, idMap, bucket.midiClips, bucket.audioClips);
    return;
  }

  if (tag === 'ClipSlot') {
    const slotTrack = el.getAttribute('track') || trackId;
    const clip = directChildren(el, 'Clip')[0];
    if (clip) {
      const bucket = ensureBucket(slotTrack);
      collectClipElement(clip, unit, slotTrack, bpm, idMap, bucket.midiClips, bucket.audioClips);
    }
    return;
  }

  for (const child of directChildren(el)) {
    collectTrackTimelines(child, unit, trackId, bpm, idMap, trackBuckets);
  }
}

const NON_DRUM_CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];

function allocateChannel(usedChannels, isDrum) {
  if (isDrum) return 9;
  for (const ch of NON_DRUM_CHANNELS) {
    if (!usedChannels.has(ch)) {
      usedChannels.add(ch);
      return ch;
    }
  }
  return NON_DRUM_CHANNELS[usedChannels.size % NON_DRUM_CHANNELS.length];
}

/**
 * Parse a .dawproject ZIP ArrayBuffer into Don-Key Studio tracks, transport settings, and decoded audio buffers.
 */
export async function parseDawProjectFile(arrayBuffer, filename, audioEngine, existingChannels = []) {
  let entries;
  try {
    entries = unzipSync(new Uint8Array(arrayBuffer));
  } catch (err) {
    throw new Error('El archivo .dawproject no es un archivo ZIP válido.');
  }

  const zipLookup = buildZipLookup(entries);
  const projectEntry = findZipEntry(zipLookup, 'project.xml');
  if (!projectEntry) {
    throw new Error('El archivo .dawproject no contiene project.xml.');
  }

  const projectDoc = parseXmlDoc(projectEntry.data, 'project.xml');
  const projectEl = projectDoc.documentElement;
  if (!projectEl || projectEl.tagName !== 'Project') {
    throw new Error('project.xml no tiene un elemento raíz <Project> válido.');
  }

  // Optional metadata.xml for project title
  let projectTitle = filename.replace(/\.dawproject$/i, '');
  const metaEntry = findZipEntry(zipLookup, 'metadata.xml');
  if (metaEntry) {
    try {
      const metaDoc = parseXmlDoc(metaEntry.data, 'metadata.xml');
      const titleEl = metaDoc.querySelector('Title');
      const titleText = titleEl?.textContent?.trim();
      if (titleText) projectTitle = titleText;
    } catch (_) {}
  }

  const { bpm, timeSigNum, timeSigDen } = extractTransport(projectEl);
  const { tracks: structTracks, masterVolume } = extractStructureTracks(projectEl);
  const idMap = indexElementsById(projectEl);

  const trackBuckets = new Map();
  const arrangementEl = directChildren(projectEl, 'Arrangement')[0];
  if (arrangementEl) {
    collectTrackTimelines(arrangementEl, 'beats', null, bpm, idMap, trackBuckets);
  }

  // Fallback to Scenes if Arrangement had no clips at all
  const hasAnyArrClips = Array.from(trackBuckets.values()).some(
    (b) => b.midiClips.length > 0 || b.audioClips.length > 0
  );
  if (!hasAnyArrClips) {
    const scenesEl = directChildren(projectEl, 'Scenes')[0];
    const firstScene = scenesEl ? directChildren(scenesEl, 'Scene')[0] : null;
    if (firstScene) {
      collectTrackTimelines(firstScene, 'beats', null, bpm, idMap, trackBuckets);
    }
  }

  // Decode embedded audio files once per unique path
  const decodedCache = new Map(); // normalizedPath -> AudioBuffer | null
  const missingAudioPaths = [];
  let audioCtx = null;

  const resolveAudioBuffer = async (filePath) => {
    const cacheKey = normalizeZipPath(filePath).toLowerCase();
    if (decodedCache.has(cacheKey)) return decodedCache.get(cacheKey);

    const zipEntry = findZipEntry(zipLookup, filePath);
    if (!zipEntry) {
      missingAudioPaths.push(filePath);
      decodedCache.set(cacheKey, null);
      return null;
    }

    try {
      if (!audioCtx) audioCtx = await audioEngine.ensureContext();
      // Copy slice so decodeAudioData gets a clean detached ArrayBuffer
      const copy = new Uint8Array(zipEntry.data).buffer;
      const decoded = await audioCtx.decodeAudioData(copy);
      decodedCache.set(cacheKey, decoded);
      return decoded;
    } catch (err) {
      console.warn('[dawProjectIO] Error decodificando audio embebido:', filePath, err);
      missingAudioPaths.push(filePath);
      decodedCache.set(cacheKey, null);
      return null;
    }
  };

  const importedTracks = [];
  const audioBuffers = new Map(); // clipId -> AudioBuffer
  const usedChannels = new Set(existingChannels);
  let colorIdx = 0;

  const pushMidiTrack = (srcTrack, midiClips) => {
    const hasDrumCh = midiClips.some((c) => c.hasDrumChannel);
    const drumHint = hasDrumCh || /drum|bater|perc|kit|808|909/i.test(`${srcTrack.name} ${srcTrack.channel.deviceNames.join(' ')}`);
    const soundIndex = guessGmSoundIndex(srcTrack.name, srcTrack.channel.deviceNames, drumHint);
    const isDrum = soundIndex === 128;

    const clips = midiClips.map((c, idx) => ({
      id: nextId('clip'),
      name: c.name || `${srcTrack.name} ${idx + 1}`,
      startBeat: c.startBeat,
      lengthBeats: c.lengthBeats,
      notes: c.notes.map((n) => ({ ...n, id: nextId('n') }))
    }));

    importedTracks.push({
      id: nextId('trk'),
      name: srcTrack.name,
      type: 'midi',
      engine: 'don-key-gm',
      color: normalizeCssColor(srcTrack.color, TRACK_COLORS[colorIdx++ % TRACK_COLORS.length]),
      volume: srcTrack.channel.volume,
      pan: srcTrack.channel.pan,
      reverbSend: srcTrack.channel.reverbSend,
      transpose: 0,
      mute: srcTrack.channel.mute,
      solo: srcTrack.channel.solo,
      armed: importedTracks.length === 0,
      soundIndex,
      customSoundfontName: null,
      midiChannel: allocateChannel(usedChannels, isDrum),
      clips
    });
  };

  const pushAudioTrack = async (srcTrack, audioClips, suffix = '') => {
    const clips = [];
    for (let i = 0; i < audioClips.length; i++) {
      const c = audioClips[i];
      const buf = await resolveAudioBuffer(c.filePath);
      const clipId = nextId('clip');
      if (buf) audioBuffers.set(clipId, buf);
      clips.push({
        id: clipId,
        name: c.name || `${srcTrack.name} ${i + 1}`,
        startBeat: c.startBeat,
        lengthBeats: c.lengthBeats,
        audioDurationSec: buf ? buf.duration : (c.lengthBeats * 60) / bpm,
        offsetSec: c.offsetSec || 0,
        gainDb: 0,
        fadeInSec: c.fadeInSec || 0,
        fadeOutSec: c.fadeOutSec || 0,
        reversed: false
      });
    }

    importedTracks.push({
      id: nextId('trk'),
      name: suffix ? `${srcTrack.name} ${suffix}` : srcTrack.name,
      type: 'audio',
      engine: 'audio',
      color: normalizeCssColor(srcTrack.color, TRACK_COLORS[colorIdx++ % TRACK_COLORS.length]),
      volume: srcTrack.channel.volume,
      pan: srcTrack.channel.pan,
      reverbSend: srcTrack.channel.reverbSend,
      transpose: 0,
      mute: srcTrack.channel.mute,
      solo: srcTrack.channel.solo,
      armed: false,
      clips
    });
  };

  for (const st of structTracks) {
    const bucket = trackBuckets.get(st.id) || { midiClips: [], audioClips: [] };
    const hasMidi = bucket.midiClips.length > 0;
    const hasAudio = bucket.audioClips.length > 0;

    if (hasMidi && hasAudio) {
      pushMidiTrack(st, bucket.midiClips);
      await pushAudioTrack(st, bucket.audioClips, '(Audio)');
    } else if (hasMidi) {
      pushMidiTrack(st, bucket.midiClips);
    } else if (hasAudio) {
      await pushAudioTrack(st, bucket.audioClips);
    } else if (st.contentType.includes('notes')) {
      pushMidiTrack(st, []);
    } else if (st.contentType.includes('audio')) {
      await pushAudioTrack(st, []);
    }
  }

  // Handle any clips on timelines not linked to a declared <Track>
  const unassigned = trackBuckets.get('__unassigned__');
  if (unassigned) {
    const fallbackStub = {
      id: '__unassigned__',
      name: 'Pista importada',
      color: null,
      contentType: [],
      channel: { volume: 0.85, pan: 0, mute: false, solo: false, reverbSend: 0.18, deviceNames: [] }
    };
    if (unassigned.midiClips.length) pushMidiTrack({ ...fallbackStub, name: 'MIDI Importado' }, unassigned.midiClips);
    if (unassigned.audioClips.length) await pushAudioTrack({ ...fallbackStub, name: 'Audio Importado' }, unassigned.audioClips);
  }

  let maxEndBeat = 16;
  for (const tr of importedTracks) {
    for (const cl of tr.clips) {
      maxEndBeat = Math.max(maxEndBeat, cl.startBeat + cl.lengthBeats);
    }
  }

  return {
    name: projectTitle,
    bpm,
    timeSigNum,
    timeSigDen,
    masterVolume: masterVolume !== null ? clamp(masterVolume, 0, 1) : null,
    totalBars: Math.max(32, Math.ceil(maxEndBeat / timeSigNum) + 4),
    loopEndBeat: Math.max(16, Math.ceil(maxEndBeat / timeSigNum) * timeSigNum),
    tracks: importedTracks,
    audioBuffers,
    missingAudioCount: missingAudioPaths.length
  };
}
