import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { parseMidiFile } from '../audio/midiIO.js';
import { saveProjectFile, loadProjectFile, importDawProjectFile, downloadBlob } from '../io/projectIO.js';
import { videoEngine } from '../video/videoEngine.js';

const ICONS = {
  rewind: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 3h1.6v10H2.5V3zm11 0v10L6 8l7.5-5z"/></svg>`,
  play: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.5l9.5 5.5L4 13.5V2.5z"/></svg>`,
  pause: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M3.5 3h3v10h-3V3zm6 0h3v10h-3V3z"/></svg>`,
  stop: `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="3" width="10" height="10" rx="1.2"/></svg>`,
  record: `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><circle cx="8" cy="8" r="5.5"/></svg>`,
  loop: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 5.5H4.5a2.5 2.5 0 0 0-2.5 2.5v1"/><path d="M3.5 10.5h8a2.5 2.5 0 0 0 2.5-2.5V7"/><path d="M10.5 3.5l2 2-2 2"/><path d="M5.5 12.5l-2-2 2-2"/></svg>`,
  metro: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13.5h6l-1.5-10h-3L5 13.5z"/><path d="M8 10.5l3.5-5.5"/><circle cx="8" cy="10.5" r="0.8" fill="currentColor"/></svg>`,
  lowLatency: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M9.2 1.5L3.5 9h4.2L6.8 14.5 12.5 7H8.3l.9-5.5z"/></svg>`,
  undo: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6H10a3.5 3.5 0 1 1 0 7H7"/><path d="M6.5 3.5L4 6l2.5 2.5"/></svg>`,
  redo: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 6H6a3.5 3.5 0 1 0 0 7h3"/><path d="M9.5 3.5L12 6l-2.5 2.5"/></svg>`,
  open: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3H6l1.5 1.5h5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7z"/></svg>`,
  save: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 2.5h8l2.5 2.5v8.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"/><path d="M5.5 2.5v3.5h5V2.5M5 13.5v-4h6v4"/></svg>`,
  exportWav: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5M5 7.5l3 3 3-3M2.5 12.5v1a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1"/></svg>`,
  info: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 7v4.5M8 4.8v.4" stroke-linecap="round"/></svg>`
};

const PAGE_TABS = [
  { id: 'pianoroll', label: 'PIANO', title: 'Piano Roll / Batería' },
  { id: 'audio', label: 'AUDIO', title: 'Editor de Audio / Grabación' },
  { id: 'mixer', label: 'MIX', title: 'Mezclador + MJ Reverb' }
];

function formatBarBeatTick(beat) {
  const info = store.beatToBarBeatTick(beat);
  return `${info.bar}.${info.beatInBar}.${String(info.tick).padStart(3, '0')}`;
}

function formatSmpte24(beat) {
  const totalSec = store.beatToSeconds(beat);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  const frames = Math.floor((totalSec - Math.floor(totalSec)) * 24);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(frames).padStart(2, '0')}`;
}

export function mountTransportBar(container, { onShowCredits, onToast }) {
  container.innerHTML = `
    <div class="tb-brand" title="Don-Key Studio v1.0">
      <img src="./assets/don-key-icon-256.png" alt="Don-Key" class="tb-logo" width="26" height="26" />
      <div class="tb-brand-text">
        <input type="text" id="project-name-input" class="tb-project-name" value="" aria-label="Nombre del proyecto" />
      </div>
    </div>

    <div class="tb-md-transport" role="group" aria-label="Controles de transporte">
      <div class="tb-md-group">
        <button id="btn-rewind" class="md-icon-btn" title="Ir al inicio (Home)">${ICONS.rewind}</button>
        <button id="btn-play" class="md-icon-btn primary" title="Reproducir / Pausar (Espacio)">${ICONS.play}</button>
        <button id="btn-stop" class="md-icon-btn" title="Detener (Enter)">${ICONS.stop}</button>
        <button id="btn-record" class="md-icon-btn rec" title="Grabar micrófono en pista de audio armada (R)">${ICONS.record}</button>
      </div>
      <div class="tb-md-group">
        <button id="btn-loop" class="md-icon-btn toggle" title="Bucle (B)">${ICONS.loop}</button>
        <button id="btn-metro" class="md-icon-btn toggle" title="Metrónomo (M)">${ICONS.metro}</button>
        <button id="btn-low-latency" class="md-icon-btn ll" title="Modo Baja Latencia por software">${ICONS.lowLatency}</button>
      </div>
      <div class="tb-md-group">
        <button id="btn-undo" class="md-icon-btn" title="Deshacer (Ctrl+Z)">${ICONS.undo}</button>
        <button id="btn-redo" class="md-icon-btn" title="Rehacer (Ctrl+Y)">${ICONS.redo}</button>
      </div>
    </div>

    <div class="tb-md-readouts" aria-label="Indicadores de tiempo y tempo">
      <div class="md-stat">
        <span id="lcd-smpte" class="md-stat-val">00:00:00.00</span>
        <span class="md-stat-lbl">Hora</span>
      </div>
      <div class="md-stat">
        <span id="lcd-bars" class="md-stat-val accent">1.1.000</span>
        <span class="md-stat-lbl">Compases</span>
      </div>
      <div class="md-stat">
        <input id="bpm-input" type="number" min="40" max="240" step="1" class="md-stat-input" aria-label="Tempo BPM" />
        <span class="md-stat-lbl">BPM</span>
      </div>
      <div class="md-stat">
        <select id="timesig-select" class="md-stat-select" aria-label="Compás">
          <option value="4/4">4/4</option>
          <option value="3/4">3/4</option>
          <option value="6/8">6/8</option>
          <option value="2/4">2/4</option>
          <option value="5/4">5/4</option>
          <option value="7/8">7/8</option>
          <option value="12/8">12/8</option>
        </select>
        <span class="md-stat-lbl">Compás</span>
      </div>
      <div class="md-stat">
        <span id="midi-badge" class="md-midi-pill" title="Estado Web MIDI API">MIDI</span>
        <span class="md-stat-lbl">Estado</span>
      </div>
    </div>

    <nav class="tb-md-pages" aria-label="Vistas principales">
      ${PAGE_TABS.map((p) => `
        <button type="button" class="md-page-btn" data-md-tab="${p.id}" title="${p.title}">${p.label}</button>
      `).join('')}
    </nav>

    <div class="tb-actions">
      <button id="btn-open-proj" class="md-action-btn" title="Abrir proyecto (.dkproj o .dawproject)">${ICONS.open}<span>Abrir</span></button>
      <button id="btn-save-proj" class="md-action-btn" title="Guardar proyecto .dkproj">${ICONS.save}<span>Guardar</span></button>
      <button id="btn-import-mid" class="md-action-btn" title="Importar archivo MIDI (.mid)">+.mid</button>
      <button id="btn-import-daw" class="md-action-btn" title="Importar pistas desde .dawproject">+.daw</button>
      <button id="btn-export-wav" class="md-action-btn accent" title="Exportar mezcla Master a WAV 16-bit estéreo">${ICONS.exportWav}<span>WAV</span></button>
      <button id="btn-about" class="md-icon-btn" title="Acerca de y licencias">${ICONS.info}</button>
      <input id="input-open-proj" type="file" accept=".dkproj,.dawproject,application/json,application/zip" hidden />
      <input id="input-import-mid" type="file" accept=".mid,.midi,audio/midi" hidden />
      <input id="input-import-daw" type="file" accept=".dawproject,application/zip" hidden />
    </div>
  `;

  const nameInput = container.querySelector('#project-name-input');
  const btnRewind = container.querySelector('#btn-rewind');
  const btnPlay = container.querySelector('#btn-play');
  const btnStop = container.querySelector('#btn-stop');
  const btnRecord = container.querySelector('#btn-record');
  const btnLoop = container.querySelector('#btn-loop');
  const btnMetro = container.querySelector('#btn-metro');
  const btnLowLatency = container.querySelector('#btn-low-latency');
  const lcdBars = container.querySelector('#lcd-bars');
  const lcdSmpte = container.querySelector('#lcd-smpte');
  const bpmInput = container.querySelector('#bpm-input');
  const timeSigSelect = container.querySelector('#timesig-select');
  const midiBadge = container.querySelector('#midi-badge');
  const btnUndo = container.querySelector('#btn-undo');
  const btnRedo = container.querySelector('#btn-redo');
  const btnOpenProj = container.querySelector('#btn-open-proj');
  const btnSaveProj = container.querySelector('#btn-save-proj');
  const btnImportMid = container.querySelector('#btn-import-mid');
  const btnImportDaw = container.querySelector('#btn-import-daw');
  const btnExportWav = container.querySelector('#btn-export-wav');
  const btnAbout = container.querySelector('#btn-about');
  const inputOpenProj = container.querySelector('#input-open-proj');
  const inputImportMid = container.querySelector('#input-import-mid');
  const inputImportDaw = container.querySelector('#input-import-daw');
  const pageBtns = Array.from(container.querySelectorAll('[data-md-tab]'));

  function syncPageTabs() {
    const active = store.state.activeBottomTab;
    for (const btn of pageBtns) {
      btn.classList.toggle('active', btn.dataset.mdTab === active);
    }
  }

  function syncUI() {
    const s = store.state;
    const curBpm = store.getBpmAtBeat(s.playheadBeat);
    const curTs = store.getTimeSigAtBeat(s.playheadBeat);
    if (document.activeElement !== nameInput) nameInput.value = s.name;
    if (document.activeElement !== bpmInput) bpmInput.value = curBpm;
    const tsVal = `${curTs.num}/${curTs.den}`;
    if (![...timeSigSelect.options].some((o) => o.value === tsVal)) {
      const opt = document.createElement('option');
      opt.value = tsVal;
      opt.textContent = tsVal;
      timeSigSelect.appendChild(opt);
    }
    timeSigSelect.value = tsVal;
    btnPlay.innerHTML = s.isPlaying ? ICONS.pause : ICONS.play;
    btnPlay.classList.toggle('active', s.isPlaying);
    btnRecord.classList.toggle('active', s.isRecording);
    btnLoop.classList.toggle('active', s.loopEnabled);
    btnMetro.classList.toggle('active', s.metronomeEnabled);
    btnLowLatency.classList.toggle('active', Boolean(s.lowLatencyMode));
    btnLowLatency.title = s.lowLatencyMode
      ? `Baja Latencia ACTIVA (~${audioEngine.getLatencyMs()} ms · lookahead 25 ms, mic sin DSP)`
      : 'Activar Modo Baja Latencia por software';
    updateLCD(s.playheadBeat);
    syncPageTabs();
  }

  function updateLCD(beat) {
    lcdBars.textContent = formatBarBeatTick(beat);
    lcdSmpte.textContent = formatSmpte24(beat);
    if (document.activeElement !== bpmInput) {
      const curBpm = store.getBpmAtBeat(beat);
      if (Number(bpmInput.value) !== curBpm) bpmInput.value = curBpm;
    }
    const curTs = store.getTimeSigAtBeat(beat);
    const tsVal = `${curTs.num}/${curTs.den}`;
    if (timeSigSelect.value !== tsVal && [...timeSigSelect.options].some((o) => o.value === tsVal)) {
      timeSigSelect.value = tsVal;
    }
  }

  for (const btn of pageBtns) {
    btn.addEventListener('click', () => {
      store.toggleBottomTab(btn.dataset.mdTab);
    });
  }

  nameInput.addEventListener('change', () => {
    store.state.name = nameInput.value.trim() || 'Sesión Don-Key Studio';
  });

  btnRewind.addEventListener('click', () => audioEngine.seek(0));
  btnPlay.addEventListener('click', () => {
    if (store.state.isPlaying) audioEngine.pause();
    else audioEngine.play();
  });
  btnStop.addEventListener('click', () => audioEngine.stop());

  btnRecord.addEventListener('click', async () => {
    if (store.state.isRecording) {
      audioEngine.stopRecording();
      onToast('Grabación detenida y añadida a la pista.');
      return;
    }

    const armedTrack = store.state.tracks.find((t) => t.armed);
    const selTrack = store.getSelectedTrack();
    const target = armedTrack || selTrack || store.state.tracks[0];

    if (!target) {
      onToast('Crea una pista MIDI o de Audio para grabar.', 'error');
      return;
    }

    if (target.type === 'midi') {
      store.updateTrack(target.id, { armed: true });
      try {
        await audioEngine.startMidiRecording(target.id);
        onToast(`Grabando MIDI en "${target.name}"… Toca tu teclado MIDI o PC`);
      } catch (err) {
        onToast(err.message || 'No se pudo iniciar la grabación MIDI.', 'error');
      }
      return;
    }

    store.updateTrack(target.id, { armed: true });
    try {
      await audioEngine.startRecording(target.id);
      onToast(`Grabando micrófono en "${target.name}"…`);
    } catch (err) {
      onToast(err.message || 'No se pudo iniciar la grabación.', 'error');
    }
  });

  btnLoop.addEventListener('click', () => {
    store.state.loopEnabled = !store.state.loopEnabled;
    store.emit('transportChanged');
  });

  btnMetro.addEventListener('click', () => {
    store.state.metronomeEnabled = !store.state.metronomeEnabled;
    store.emit('transportChanged');
  });

  btnLowLatency.addEventListener('click', () => {
    const on = store.toggleLowLatency();
    if (store.state.isPlaying) {
      audioEngine.pause();
      audioEngine.play();
    }
    onToast(on
      ? `Modo Baja Latencia activado (~${audioEngine.getLatencyMs()} ms)`
      : 'Modo Baja Latencia desactivado');
  });

  bpmInput.addEventListener('change', () => {
    const val = Math.max(40, Math.min(240, Math.round(Number(bpmInput.value) || 120)));
    if (store.state.tempoEvents.length > 0 && store.state.playheadBeat > 0.05) {
      store.addTempoEvent(store.state.playheadBeat, val);
    } else {
      store.state.bpm = val;
      store.emit('transportChanged');
      store.emit('tracksChanged');
    }
    bpmInput.value = val;
  });

  timeSigSelect.addEventListener('change', () => {
    const [num, den] = timeSigSelect.value.split('/').map(Number);
    if (store.state.timeSigEvents.length > 0 && store.state.playheadBeat > 0.05) {
      store.addTimeSigEvent(store.state.playheadBeat, num || 4, den || 4);
    } else {
      store.state.timeSigNum = num || 4;
      store.state.timeSigDen = den || 4;
      store.emit('transportChanged');
      store.emit('tracksChanged');
    }
  });

  btnUndo.addEventListener('click', () => {
    if (store.undo()) onToast('Acción deshecha');
  });
  btnRedo.addEventListener('click', () => {
    if (store.redo()) onToast('Acción rehecha');
  });

  btnSaveProj.addEventListener('click', async () => {
    try {
      await saveProjectFile();
      onToast('Proyecto guardado (.dkproj)');
    } catch (err) {
      onToast('Error guardando proyecto: ' + err.message, 'error');
    }
  });

  btnOpenProj.addEventListener('click', () => inputOpenProj.click());
  inputOpenProj.addEventListener('change', async () => {
    const file = inputOpenProj.files?.[0];
    inputOpenProj.value = '';
    if (!file) return;
    try {
      const res = await loadProjectFile(file, videoEngine);
      if (res?.format === 'dawproject') {
        const warn = res.missingAudioCount > 0
          ? ` (${res.missingAudioCount} audio(s) externo(s) no incluido(s))`
          : '';
        onToast(`DAWproject "${store.state.name}" abierto: ${res.trackCount} pista(s)${warn}`);
      } else {
        onToast(`Proyecto "${store.state.name}" cargado`);
      }
    } catch (err) {
      onToast(err.message || 'Error abriendo proyecto', 'error');
    }
  });

  btnImportDaw.addEventListener('click', () => inputImportDaw.click());
  inputImportDaw.addEventListener('change', async () => {
    const file = inputImportDaw.files?.[0];
    inputImportDaw.value = '';
    if (!file) return;
    try {
      const res = await importDawProjectFile(file);
      const warn = res.missingAudioCount > 0
        ? ` (${res.missingAudioCount} audio(s) externo(s) omitido(s))`
        : '';
      onToast(`DAWproject importado: ${res.trackCount} pista(s) a ${res.bpm} BPM${warn}`);
    } catch (err) {
      onToast(err.message || 'Error importando .dawproject', 'error');
    }
  });

  btnImportMid.addEventListener('click', () => inputImportMid.click());
  inputImportMid.addEventListener('change', async () => {
    const file = inputImportMid.files?.[0];
    inputImportMid.value = '';
    if (!file) return;
    try {
      const ab = await file.arrayBuffer();
      const parsed = parseMidiFile(ab, file.name);
      if (!parsed.tracks.length) {
        onToast('El archivo MIDI no contiene notas.', 'error');
        return;
      }
      store.state.bpm = parsed.bpm;
      for (const tr of parsed.tracks) {
        const added = store.addTrack('midi', {
          name: tr.name,
          soundIndex: tr.soundIndex,
          createEmptyClip: false
        });
        store.addMidiClip(added.id, 0, tr.lengthBeats, tr.name, tr.notes);
      }
      store.emit('transportChanged');
      onToast(`MIDI importado: ${parsed.tracks.length} pista(s) a ${parsed.bpm} BPM`);
    } catch (err) {
      onToast(err.message || 'Error importando .mid', 'error');
    }
  });

  btnExportWav.addEventListener('click', async () => {
    btnExportWav.disabled = true;
    const origHTML = btnExportWav.innerHTML;
    btnExportWav.textContent = 'Render…';
    try {
      const blob = await audioEngine.exportMasterWav();
      const safe = (store.state.name || 'don-key-mix').replace(/[^a-zA-Z0-9_-]+/g, '_');
      downloadBlob(blob, `${safe}_Master_16bit.wav`);
      onToast('Mezcla Master exportada en WAV 16-bit estéreo');
    } catch (err) {
      console.error(err);
      onToast('Error exportando WAV: ' + err.message, 'error');
    } finally {
      btnExportWav.disabled = false;
      btnExportWav.innerHTML = origHTML;
    }
  });

  btnAbout.addEventListener('click', () => onShowCredits?.());

  store.on('transportChanged', syncUI);
  store.on('tabChanged', syncPageTabs);
  store.on('playhead', updateLCD);
  store.on('midiStatus', ({ supported, count, names }) => {
    if (!supported) {
      midiBadge.textContent = 'MIDI N/D';
      midiBadge.className = 'md-midi-pill muted';
      midiBadge.title = 'Web MIDI API no soportado en este navegador';
    } else if (count > 0) {
      midiBadge.textContent = `MIDI (${count})`;
      midiBadge.className = 'md-midi-pill ok';
      midiBadge.title = `Conectado: ${names.join(', ')}`;
    } else {
      midiBadge.textContent = 'MIDI';
      midiBadge.className = 'md-midi-pill';
      midiBadge.title = 'Web MIDI API activo. Conecta un controlador MIDI USB.';
    }
  });

  syncUI();
}
