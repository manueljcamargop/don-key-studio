import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { parseMidiFile } from '../audio/midiIO.js';
import { saveProjectFile, loadProjectFile, downloadBlob } from '../io/projectIO.js';
import { videoEngine } from '../video/videoEngine.js';

function formatBarBeatTick(beat, num) {
  const safe = Math.max(0, beat);
  const bar = Math.floor(safe / num) + 1;
  const beatInBar = Math.floor(safe % num) + 1;
  const tick = Math.floor((safe - Math.floor(safe)) * 480);
  return `${String(bar).padStart(3, '0')} : ${beatInBar} : ${String(tick).padStart(3, '0')}`;
}

function formatSmpte24(beat, bpm) {
  const totalSec = Math.max(0, (beat * 60) / (bpm || 120));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  const frames = Math.floor((totalSec - Math.floor(totalSec)) * 24);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function mountTransportBar(container, { onShowCredits, onToast }) {
  container.innerHTML = `
    <div class="tb-brand">
      <img src="./assets/don-key-icon-256.png" alt="Don-Key" class="tb-logo" width="32" height="32" />
      <div class="tb-brand-text">
        <div class="tb-title-row">
          <h1 class="tb-title">Don-Key Studio</h1>
          <span class="tb-ver">v1.0</span>
        </div>
        <input type="text" id="project-name-input" class="tb-project-name" value="" aria-label="Nombre del proyecto" />
      </div>
    </div>

    <div class="tb-center">
      <div class="tb-transport-group" role="group" aria-label="Controles de transporte">
        <button id="btn-rewind" class="icon-btn" title="Ir al inicio (Home)">⏮</button>
        <button id="btn-play" class="icon-btn primary" title="Reproducir / Pausar (Espacio)">▶</button>
        <button id="btn-stop" class="icon-btn" title="Detener (Enter)">■</button>
        <button id="btn-record" class="icon-btn rec" title="Grabar micrófono en pista de audio armada (R)">●</button>
        <button id="btn-loop" class="icon-btn toggle" title="Bucle (B)">↻</button>
        <button id="btn-metro" class="icon-btn toggle" title="Metrónomo (M)">⏱</button>
      </div>

      <div class="tb-lcd" aria-label="Indicador de posición">
        <div class="lcd-cell">
          <span class="lcd-label">COMPÁS</span>
          <span id="lcd-bars" class="lcd-value">001 : 1 : 000</span>
        </div>
        <div class="lcd-sep"></div>
        <div class="lcd-cell">
          <span class="lcd-label">SMPTE 24fps</span>
          <span id="lcd-smpte" class="lcd-value smpte">00:00:00:00</span>
        </div>
        <div class="lcd-sep"></div>
        <div class="lcd-cell bpm-cell">
          <span class="lcd-label">BPM</span>
          <input id="bpm-input" type="number" min="40" max="240" step="1" class="lcd-input" aria-label="Tempo BPM" />
        </div>
        <div class="lcd-sep"></div>
        <div class="lcd-cell">
          <span class="lcd-label">COMPÁS</span>
          <select id="timesig-select" class="lcd-select" aria-label="Compás">
            <option value="4/4">4/4</option>
            <option value="3/4">3/4</option>
            <option value="6/8">6/8</option>
            <option value="5/4">5/4</option>
          </select>
        </div>
      </div>
    </div>

    <div class="tb-actions">
      <span id="midi-badge" class="status-pill" title="Estado Web MIDI API">MIDI</span>
      <button id="btn-undo" class="studio-btn sm" title="Deshacer (Ctrl+Z)">↶</button>
      <button id="btn-redo" class="studio-btn sm" title="Rehacer (Ctrl+Y)">↷</button>
      <div class="tb-divider"></div>
      <button id="btn-open-proj" class="studio-btn sm" title="Abrir proyecto .dkproj">Abrir</button>
      <button id="btn-save-proj" class="studio-btn sm" title="Guardar proyecto .dkproj">Guardar</button>
      <button id="btn-import-mid" class="studio-btn sm" title="Importar archivo MIDI (.mid)">+.mid</button>
      <button id="btn-export-wav" class="studio-btn sm accent" title="Exportar mezcla Master a WAV 16-bit estéreo">Exportar WAV</button>
      <button id="btn-about" class="icon-btn sm" title="Acerca de y licencias">ⓘ</button>
      <input id="input-open-proj" type="file" accept=".dkproj,application/json" hidden />
      <input id="input-import-mid" type="file" accept=".mid,.midi,audio/midi" hidden />
    </div>
  `;

  const nameInput = container.querySelector('#project-name-input');
  const btnRewind = container.querySelector('#btn-rewind');
  const btnPlay = container.querySelector('#btn-play');
  const btnStop = container.querySelector('#btn-stop');
  const btnRecord = container.querySelector('#btn-record');
  const btnLoop = container.querySelector('#btn-loop');
  const btnMetro = container.querySelector('#btn-metro');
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
  const btnExportWav = container.querySelector('#btn-export-wav');
  const btnAbout = container.querySelector('#btn-about');
  const inputOpenProj = container.querySelector('#input-open-proj');
  const inputImportMid = container.querySelector('#input-import-mid');

  function syncUI() {
    const s = store.state;
    if (document.activeElement !== nameInput) nameInput.value = s.name;
    if (document.activeElement !== bpmInput) bpmInput.value = s.bpm;
    timeSigSelect.value = `${s.timeSigNum}/${s.timeSigDen}`;
    btnPlay.textContent = s.isPlaying ? '⏸' : '▶';
    btnPlay.classList.toggle('active', s.isPlaying);
    btnRecord.classList.toggle('active', s.isRecording);
    btnLoop.classList.toggle('active', s.loopEnabled);
    btnMetro.classList.toggle('active', s.metronomeEnabled);
    updateLCD(s.playheadBeat);
  }

  function updateLCD(beat) {
    lcdBars.textContent = formatBarBeatTick(beat, store.state.timeSigNum);
    lcdSmpte.textContent = formatSmpte24(beat, store.state.bpm);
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
    let audioTrack = store.state.tracks.find((t) => t.type === 'audio' && t.armed)
      || (store.getSelectedTrack()?.type === 'audio' ? store.getSelectedTrack() : null)
      || store.state.tracks.find((t) => t.type === 'audio');

    if (!audioTrack) {
      audioTrack = store.addTrack('audio', { name: 'Grabación Mic' });
    }
    store.updateTrack(audioTrack.id, { armed: true });
    try {
      await audioEngine.startRecording(audioTrack.id);
      onToast(`Grabando micrófono en "${audioTrack.name}"…`);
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

  bpmInput.addEventListener('change', () => {
    const val = Math.max(40, Math.min(240, Number(bpmInput.value) || 120));
    store.state.bpm = val;
    bpmInput.value = val;
    store.emit('transportChanged');
  });

  timeSigSelect.addEventListener('change', () => {
    const [num, den] = timeSigSelect.value.split('/').map(Number);
    store.state.timeSigNum = num || 4;
    store.state.timeSigDen = den || 4;
    store.emit('transportChanged');
    store.emit('tracksChanged');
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
      await loadProjectFile(file, videoEngine);
      onToast(`Proyecto "${store.state.name}" cargado`);
    } catch (err) {
      onToast(err.message || 'Error abriendo proyecto', 'error');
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
    const origText = btnExportWav.textContent;
    btnExportWav.textContent = 'Renderizando…';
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
      btnExportWav.textContent = origText;
    }
  });

  btnAbout.addEventListener('click', () => onShowCredits?.());

  store.on('transportChanged', syncUI);
  store.on('playhead', updateLCD);
  store.on('midiStatus', ({ supported, count, names }) => {
    if (!supported) {
      midiBadge.textContent = 'MIDI N/D';
      midiBadge.className = 'status-pill muted';
      midiBadge.title = 'Web MIDI API no soportado en este navegador';
    } else if (count > 0) {
      midiBadge.textContent = `MIDI (${count})`;
      midiBadge.className = 'status-pill ok';
      midiBadge.title = `Conectado: ${names.join(', ')}`;
    } else {
      midiBadge.textContent = 'MIDI listo';
      midiBadge.className = 'status-pill';
      midiBadge.title = 'Web MIDI API activo. Conecta un controlador MIDI USB.';
    }
  });

  syncUI();
}
