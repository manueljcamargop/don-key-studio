export const TRACK_COLORS = [
  '#2f8fe8', // Logic Blue
  '#3bc14a', // Logic Green
  '#e0a030', // Warm Amber
  '#e0565b', // Studio Red
  '#2bb5a3', // Teal
  '#d97b38', // Copper
  '#6a9fe6', // Sky
  '#9ab846'  // Olive
];

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiNoteName(midi) {
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[midi % 12]}${oct}`;
}

export const SCALES = {
  chromatic: { name: 'Cromática (todas)', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  major: { name: 'Mayor (Jónica)', intervals: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Menor natural (Eólica)', intervals: [0, 2, 3, 5, 7, 8, 10] },
  pentMajor: { name: 'Pentatónica mayor', intervals: [0, 2, 4, 7, 9] },
  pentMinor: { name: 'Pentatónica menor', intervals: [0, 3, 5, 7, 10] },
  blues: { name: 'Blues', intervals: [0, 3, 5, 6, 7, 10] },
  dorian: { name: 'Dórica', intervals: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { name: 'Mixolidia', intervals: [0, 2, 4, 5, 7, 9, 10] },
  harmonicMinor: { name: 'Menor armónica', intervals: [0, 2, 3, 5, 7, 8, 11] }
};

export const GM_DRUM_MAP = [
  { note: 35, name: 'Bombo acústico (Kick 2)', short: 'Kick 2' },
  { note: 36, name: 'Bombo (Bass Drum)', short: 'Kick' },
  { note: 37, name: 'Aro (Side Stick)', short: 'Rim' },
  { note: 38, name: 'Caja acústica (Snare)', short: 'Snare' },
  { note: 39, name: 'Palmas (Hand Clap)', short: 'Clap' },
  { note: 40, name: 'Caja eléctrica (E-Snare)', short: 'Snare 2' },
  { note: 41, name: 'Tom grave 2 (Low Floor)', short: 'Floor 2' },
  { note: 42, name: 'Hi-Hat cerrado', short: 'HH Clos' },
  { note: 43, name: 'Tom grave 1 (High Floor)', short: 'Floor 1' },
  { note: 44, name: 'Hi-Hat pedal', short: 'HH Ped' },
  { note: 45, name: 'Tom bajo (Low Tom)', short: 'Low Tom' },
  { note: 46, name: 'Hi-Hat abierto', short: 'HH Open' },
  { note: 47, name: 'Tom medio-bajo', short: 'Mid-Lo' },
  { note: 48, name: 'Tom medio-alto', short: 'Mid-Hi' },
  { note: 49, name: 'Platillo Crash 1', short: 'Crash 1' },
  { note: 50, name: 'Tom agudo (High Tom)', short: 'Hi Tom' },
  { note: 51, name: 'Platillo Ride 1', short: 'Ride 1' },
  { note: 52, name: 'Platillo China', short: 'China' },
  { note: 53, name: 'Campana Ride', short: 'Ride Bell' },
  { note: 54, name: 'Pandereta (Tambourine)', short: 'Tamb' },
  { note: 55, name: 'Platillo Splash', short: 'Splash' },
  { note: 56, name: 'Cencerro (Cowbell)', short: 'Cowbell' },
  { note: 57, name: 'Platillo Crash 2', short: 'Crash 2' },
  { note: 59, name: 'Platillo Ride 2', short: 'Ride 2' },
  { note: 60, name: 'Bongo agudo', short: 'Bongo H' },
  { note: 61, name: 'Bongo grave', short: 'Bongo L' },
  { note: 62, name: 'Conga muda', short: 'Conga M' },
  { note: 63, name: 'Conga abierta', short: 'Conga O' },
  { note: 64, name: 'Conga grave', short: 'Conga L' },
  { note: 69, name: 'Cabasa', short: 'Cabasa' },
  { note: 70, name: 'Maracas', short: 'Maracas' },
  { note: 75, name: 'Claves', short: 'Claves' }
];

export const MJ_REVERB_PRESETS = [
  {
    id: 'studio-wood',
    name: 'Estudio Madera (Default)',
    params: { heightM: 4, roomWidthM: 10, depthM: 15, decayS: 1.8, preDelayMs: 20, materialPct: 55, earlyPct: 50, widthPct: 100, mixPct: 35 }
  },
  {
    id: 'vocal-booth',
    name: 'Cabina Vocal',
    params: { heightM: 2.5, roomWidthM: 3.2, depthM: 3.8, decayS: 0.45, preDelayMs: 6, materialPct: 22, earlyPct: 42, widthPct: 65, mixPct: 22 }
  },
  {
    id: 'small-room',
    name: 'Habitación Pequeña',
    params: { heightM: 3.0, roomWidthM: 5.5, depthM: 6.5, decayS: 0.85, preDelayMs: 12, materialPct: 46, earlyPct: 58, widthPct: 85, mixPct: 28 }
  },
  {
    id: 'concert-hall',
    name: 'Sala de Conciertos',
    params: { heightM: 12.0, roomWidthM: 24.0, depthM: 36.0, decayS: 2.6, preDelayMs: 36, materialPct: 66, earlyPct: 54, widthPct: 100, mixPct: 42 }
  },
  {
    id: 'cathedral',
    name: 'Catedral Piedra',
    params: { heightM: 19.0, roomWidthM: 34.0, depthM: 56.0, decayS: 5.8, preDelayMs: 62, materialPct: 88, earlyPct: 62, widthPct: 100, mixPct: 52 }
  },
  {
    id: 'bright-plate',
    name: 'Placa Brillante',
    params: { heightM: 3.2, roomWidthM: 12.0, depthM: 14.0, decayS: 2.1, preDelayMs: 14, materialPct: 92, earlyPct: 25, widthPct: 100, mixPct: 38 }
  },
  {
    id: 'concrete-tunnel',
    name: 'Túnel de Concreto',
    params: { heightM: 4.5, roomWidthM: 5.0, depthM: 48.0, decayS: 3.4, preDelayMs: 42, materialPct: 95, earlyPct: 78, widthPct: 70, mixPct: 48 }
  }
];

export const MISSION_VIDEOS = [
  {
    id: 'mision-01',
    label: 'Misión 01 · Disparo Láser',
    short: 'Misión 01',
    url: './videos/Escena_Muda_Mision_01.webm',
    description: 'Escena muda audiovisual de diseño sonoro — Disparo Láser (VP9 ligero)'
  },
  {
    id: 'mision-02',
    label: 'Misión 02 · Naves Espaciales',
    short: 'Misión 02',
    url: './videos/Escena_Muda_Mision_02.webm',
    description: 'Escena muda audiovisual de diseño sonoro — Naves Espaciales (VP9 ligero)'
  },
  {
    id: 'mision-03',
    label: 'Misión 03 · Espadas de Energía',
    short: 'Misión 03',
    url: './videos/Escena_Muda_Mision_03.webm',
    description: 'Escena muda audiovisual de diseño sonoro — Espadas de Energía (VP9 ligero)'
  },
  {
    id: 'mision-04',
    label: 'Misión 04 · Ambientes Tecnológicos',
    short: 'Misión 04',
    url: './videos/Escena_Muda_Mision_04.webm',
    description: 'Escena muda audiovisual de diseño sonoro — Ambientes Tecnológicos (VP9 ligero)'
  }
];

export const INSTRUMENT_ENGINES = [
  {
    id: 'don-key-gm',
    name: 'Don-Key GM (136 .sf3)',
    short: 'Don-Key GM',
    available: true,
    description: 'Motor SoundFont SF3 con los 128 programas GM y 8 kits de batería GS de MuseScore General 0.2'
  },
  {
    id: 'mj-synth',
    name: 'MJ-Synth (Slot modular)',
    short: 'MJ-Synth',
    available: false,
    description: 'Slot modular preparado para integrar manueljcamargop/MJ-Synth cuando el repositorio privado se adjunte al proyecto. Usa sintetizador Web Audio sustractivo de respaldo mientras tanto.'
  }
];

// PC keyboard mapping matching Don-Key GM (A-L white keys, W-P black keys)
export const PC_KEYBOARD_MAP = {
  KeyA: 0,  // C
  KeyW: 1,  // C#
  KeyS: 2,  // D
  KeyE: 3,  // D#
  KeyD: 4,  // E
  KeyF: 5,  // F
  KeyT: 6,  // F#
  KeyG: 7,  // G
  KeyY: 8,  // G#
  KeyH: 9,  // A
  KeyU: 10, // A#
  KeyJ: 11, // B
  KeyK: 12, // C+1
  KeyO: 13, // C#+1
  KeyL: 14, // D+1
  KeyP: 15, // D#+1
  Semicolon: 16 // E+1
};
