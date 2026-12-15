import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { videoEngine } from '../video/videoEngine.js';
import { MISSION_VIDEOS } from '../state/constants.js';

const TL_ICONS = {
  inspector: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M6 2.5v11"/></svg>`,
  browser: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M10 2.5v11"/></svg>`,
  clipStage: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="2" y="2.5" width="5" height="5" rx="1"/><rect x="9" y="2.5" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="4.5" rx="1"/><rect x="9" y="9" width="5" height="4.5" rx="1"/></svg>`,
  arrange: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 4.5h7M5 8h9M3 11.5h6"/></svg>`,
  automation: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11.5l3.5-5 4 3 4.5-5.5"/><circle cx="5.5" cy="6.5" r="1.2" fill="currentColor"/><circle cx="9.5" cy="9.5" r="1.2" fill="currentColor"/></svg>`,
  importAudio: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7M5.5 7l2.5 2.5L10.5 7M2.5 11.5v1.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1.5"/></svg>`,
  movie: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M5 3v10M11 3v10M2 6.5h3M2 9.5h3M11 6.5h3M11 9.5h3"/></svg>`,
  undo: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6H10a3.5 3.5 0 1 1 0 7H7"/><path d="M6.5 3.5L4 6l2.5 2.5"/></svg>`,
  redo: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 6H6a3.5 3.5 0 1 0 0 7h3"/><path d="M9.5 3.5L12 6l-2.5 2.5"/></svg>`,
  snap: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 3v5.5a3.5 3.5 0 0 0 7 0V3M3.2 3h2.6M10.2 3h2.6"/></svg>`,
  eye: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/></svg>`
};

export function mountTimeline(toolbarEl, containerEl, { onToast }) {
  toolbarEl.innerHTML = `
    <div class="tl-tools-left">
      <button id="btn-md-inspector" class="tl-md-pill" title="Inspector de pista / instrumento">${TL_ICONS.inspector}<span>Inspector</span></button>
      <button id="btn-md-clipstage" class="tl-md-pill" title="Clip Stage (próximamente)">${TL_ICONS.clipStage}<span>Clip Stage</span></button>
      <button id="btn-md-arreglo" class="tl-md-pill active-arrange" title="Vista Arreglo">${TL_ICONS.arrange}<span>Arreglo</span></button>
      <div class="tl-md-sep"></div>
      <button id="btn-md-auto" class="tl-md-pill" title="Automatización (próximamente)">${TL_ICONS.automation}<span>Automatización</span></button>
      <button id="btn-md-import-audio" class="tl-md-pill" title="Importar audio a pista">${TL_ICONS.importAudio}<span>Importar audio</span></button>
      <button id="btn-md-pelicula" class="tl-md-pill" title="Película / Video sincronizado">${TL_ICONS.movie}<span>Película</span></button>
      <div class="tl-md-sep"></div>
      <button id="btn-tl-undo" class="tl-md-pill" title="Deshacer (Ctrl+Z)">${TL_ICONS.undo}<span>Deshacer</span></button>
      <button id="btn-tl-redo" class="tl-md-pill" title="Rehacer (Ctrl+Y)">${TL_ICONS.redo}<span>Rehacer</span></button>
      <div class="tl-md-sep"></div>
      <button id="btn-snap-toggle" class="tl-md-snap-badge active" title="Imán / Ajuste a cuadrícula (S)">${TL_ICONS.snap}</button>
      <select id="snap-select" class="tl-md-select" title="Modo de cuadrícula">
        <option value="4" selected>Inteligente</option>
        <option value="1">1/4</option>
        <option value="2">1/8</option>
        <option value="4">1/16</option>
        <option value="8">1/32</option>
        <option value="0">Libre</option>
      </select>
      <select id="xfade-select" class="tl-md-select" title="Modo de solapamiento (próximamente)">
        <option value="xfade-join" selected>X-Fade + Unir</option>
        <option value="overlap">Superponer</option>
        <option value="trim">Recortar</option>
      </select>
    </div>
    <div class="tl-tools-right">
      <input id="zoom-slider" type="range" min="24" max="110" value="48" class="studio-range tl-md-zoom" title="Zoom horizontal" />
      <button id="btn-md-eye" class="tl-md-btn" title="Ajustar proyecto a la vista (F)">${TL_ICONS.eye}</button>
      <button id="btn-md-browser" class="tl-md-pill ${store.state.rightBrowserOpen ? 'active' : ''}" title="Mostrar u ocultar panel derecho (Instrumentos / Efectos / Explorador)">${TL_ICONS.browser}<span>Panel</span></button>
    </div>
  `;

  containerEl.innerHTML = `
    <div class="tl-split">
      <div class="tl-headers-col">
        <div class="tl-ruler-corner">
          <span>PISTAS</span>
          <div class="tl-lane-toggles" role="group" aria-label="Mostrar u ocultar carriles">
            <button type="button" id="tl-tog-mr" class="tl-lane-tog active" title="Mostrar/ocultar Regiones y Marcadores">R/M</button>
            <button type="button" id="tl-tog-tempo" class="tl-lane-tog active" title="Mostrar/ocultar Tempo">T</button>
            <button type="button" id="tl-tog-video" class="tl-lane-tog active" title="Mostrar/ocultar Video">V</button>
          </div>
        </div>
        <div id="tl-markers-header" class="tl-markers-header"></div>
        <div id="tl-tempo-header" class="tl-tempo-header"></div>
        <div id="tl-video-header" class="tl-track-header video-header"></div>
        <div id="tl-track-headers" class="tl-track-headers"></div>
      </div>
      <div id="tl-lanes-scroll" class="tl-lanes-scroll">
        <div id="tl-canvas-wrap" class="tl-canvas-wrap">
          <div id="tl-ruler" class="tl-ruler"></div>
          <div id="tl-markers-lane" class="tl-markers-lane"></div>
          <div id="tl-tempo-lane" class="tl-tempo-lane"></div>
          <div id="tl-video-lane" class="tl-video-lane"></div>
          <div id="tl-tracks-lanes" class="tl-tracks-lanes"></div>
          <div id="tl-playhead" class="tl-playhead"><div class="tl-playhead-head"></div></div>
        </div>
      </div>
    </div>
    <input id="tl-video-file-input" type="file" accept="video/webm,video/mp4,.webm,.mp4" hidden />
    <input id="tl-audio-file-input" type="file" accept="audio/wav,audio/mpeg,audio/ogg,.wav,.mp3,.ogg" hidden />
  `;

  const markersHeaderEl = containerEl.querySelector('#tl-markers-header');
  const markersLaneEl = containerEl.querySelector('#tl-markers-lane');
  const tempoHeaderEl = containerEl.querySelector('#tl-tempo-header');
  const tempoLaneEl = containerEl.querySelector('#tl-tempo-lane');
  const videoHeaderEl = containerEl.querySelector('#tl-video-header');
  const headersEl = containerEl.querySelector('#tl-track-headers');
  const lanesScrollEl = containerEl.querySelector('#tl-lanes-scroll');
  const canvasWrapEl = containerEl.querySelector('#tl-canvas-wrap');
  const rulerEl = containerEl.querySelector('#tl-ruler');
  const videoLaneEl = containerEl.querySelector('#tl-video-lane');
  const lanesEl = containerEl.querySelector('#tl-tracks-lanes');
  const playheadEl = containerEl.querySelector('#tl-playhead');
  const videoFileInput = containerEl.querySelector('#tl-video-file-input');
  const audioFileInput = containerEl.querySelector('#tl-audio-file-input');

  let pendingAudioTrackId = null;
  let showMarkersLane = true;
  let showTempoLane = true;
  let showVideoLane = true;

  const togMrBtn = containerEl.querySelector('#tl-tog-mr');
  const togTempoBtn = containerEl.querySelector('#tl-tog-tempo');
  const togVideoBtn = containerEl.querySelector('#tl-tog-video');

  function syncGlobalLanesVisibility() {
    markersHeaderEl.classList.toggle('hidden', !showMarkersLane);
    markersLaneEl.classList.toggle('hidden', !showMarkersLane);
    tempoHeaderEl.classList.toggle('hidden', !showTempoLane);
    tempoLaneEl.classList.toggle('hidden', !showTempoLane);
    videoHeaderEl.classList.toggle('hidden', !showVideoLane);
    videoLaneEl.classList.toggle('hidden', !showVideoLane);
    togMrBtn.classList.toggle('active', showMarkersLane);
    togTempoBtn.classList.toggle('active', showTempoLane);
    togVideoBtn.classList.toggle('active', showVideoLane);
  }

  togMrBtn.addEventListener('click', () => {
    showMarkersLane = !showMarkersLane;
    syncGlobalLanesVisibility();
  });
  togTempoBtn.addEventListener('click', () => {
    showTempoLane = !showTempoLane;
    syncGlobalLanesVisibility();
  });
  togVideoBtn.addEventListener('click', () => {
    showVideoLane = !showVideoLane;
    syncGlobalLanesVisibility();
  });

  // Sync vertical scrolling between track headers & lanes
  lanesScrollEl.addEventListener('scroll', () => {
    headersEl.scrollTop = lanesScrollEl.scrollTop;
  });

  // Toolbar bindings (MorningDAW 1.9.1 Arrangement toolbar)
  const snapToggleBtn = toolbarEl.querySelector('#btn-snap-toggle');
  const snapSelect = toolbarEl.querySelector('#snap-select');
  const zoomSlider = toolbarEl.querySelector('#zoom-slider');
  let lastSnapDiv = store.state.snapDiv || 4;

  const inspBtn = toolbarEl.querySelector('#btn-md-inspector');
  inspBtn.addEventListener('click', () => {
    store.toggleInspector();
  });
  store.on('inspectorChanged', (open) => {
    inspBtn.classList.toggle('active', Boolean(open));
  });

  const browserBtn = toolbarEl.querySelector('#btn-md-browser');
  browserBtn.addEventListener('click', () => {
    store.toggleRightBrowser();
  });
  store.on('rightBrowserChanged', (open) => {
    browserBtn.classList.toggle('active', Boolean(open));
  });

  toolbarEl.querySelector('#btn-md-clipstage').addEventListener('click', () => {
    onToast('Clip Stage: disponible en próxima actualización');
  });

  toolbarEl.querySelector('#btn-md-arreglo').addEventListener('click', () => {
    store.setBottomTab(null);
  });

  toolbarEl.querySelector('#btn-md-auto').addEventListener('click', (e) => {
    e.currentTarget.classList.toggle('active');
    onToast('Automatización: disponible en próxima actualización');
  });

  toolbarEl.querySelector('#btn-md-import-audio').addEventListener('click', () => {
    const sel = store.getSelectedTrack();
    let audioTrack = sel?.type === 'audio' ? sel : store.state.tracks.find((t) => t.type === 'audio');
    if (!audioTrack) audioTrack = store.addTrack('audio');
    pendingAudioTrackId = audioTrack.id;
    audioFileInput.click();
  });

  toolbarEl.querySelector('#btn-md-pelicula').addEventListener('click', () => {
    const cur = store.state.video.mode;
    videoEngine.setMode(cur === 'hidden' ? 'docked' : 'hidden');
  });

  toolbarEl.querySelector('#btn-tl-undo').addEventListener('click', () => {
    if (store.undo()) onToast('Acción deshecha');
  });

  toolbarEl.querySelector('#btn-tl-redo').addEventListener('click', () => {
    if (store.redo()) onToast('Acción rehecha');
  });

  snapToggleBtn.addEventListener('click', () => {
    if (store.state.snapDiv > 0) {
      lastSnapDiv = store.state.snapDiv;
      store.state.snapDiv = 0;
      snapSelect.value = '0';
      snapToggleBtn.classList.remove('active');
    } else {
      store.state.snapDiv = lastSnapDiv || 4;
      snapSelect.value = String(store.state.snapDiv);
      snapToggleBtn.classList.add('active');
    }
  });

  snapSelect.addEventListener('change', (e) => {
    const val = Number(e.target.value);
    store.state.snapDiv = val;
    if (val > 0) lastSnapDiv = val;
    snapToggleBtn.classList.toggle('active', val > 0);
  });

  toolbarEl.querySelector('#xfade-select').addEventListener('change', () => {
    onToast('Modo de solapamiento: disponible en próxima actualización');
  });

  toolbarEl.querySelector('#btn-md-eye').addEventListener('click', () => {
    let maxEnd = 16;
    for (const tr of store.state.tracks) {
      for (const c of tr.clips) maxEnd = Math.max(maxEnd, c.startBeat + c.lengthBeats);
    }
    const availPx = Math.max(320, lanesScrollEl.clientWidth - 32);
    const fitZoom = Math.max(24, Math.min(110, Math.round(availPx / maxEnd)));
    store.state.zoomPxPerBeat = fitZoom;
    zoomSlider.value = String(fitZoom);
    renderTimeline();
  });

  zoomSlider.addEventListener('input', (e) => {
    store.state.zoomPxPerBeat = Number(e.target.value);
    renderTimeline();
  });

  videoFileInput.addEventListener('change', async () => {
    const file = videoFileInput.files?.[0];
    videoFileInput.value = '';
    if (!file) return;
    try {
      await videoEngine.loadFile(file);
      onToast(`Video "${file.name}" cargado y sincronizado`);
    } catch (err) {
      onToast(err.message, 'error');
    }
  });

  audioFileInput.addEventListener('change', async () => {
    const file = audioFileInput.files?.[0];
    audioFileInput.value = '';
    if (!file || !pendingAudioTrackId) return;
    try {
      const buf = await audioEngine.decodeAudioFile(file);
      store.addAudioClip(pendingAudioTrackId, buf, {
        name: file.name,
        startBeat: store.snapBeat(store.state.playheadBeat)
      });
      store.setBottomTab('audio');
      onToast(`Audio "${file.name}" importado`);
    } catch (err) {
      onToast('No se pudo decodificar el audio: ' + err.message, 'error');
    }
  });

  function totalBeats() {
    return store.getTotalBeats();
  }

  function beatToPx(beat) {
    return beat * store.state.zoomPxPerBeat;
  }

  function pxToBeat(px) {
    return Math.max(0, px / store.state.zoomPxPerBeat);
  }

  function openTempoModal(beat, initialBpm, existingId = null) {
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) return;
    const barInfo = store.beatToBarBeatTick(beat);
    const curBpm = Math.max(40, Math.min(240, Math.round(Number(initialBpm) || 120)));
    modalRoot.classList.remove('hidden');
    modalRoot.innerHTML = `
      <div class="modal-box" style="max-width:360px">
        <h2>${existingId ? 'Editar cambio de Tempo' : 'Añadir Tempo (BPM)'}</h2>
        <p style="margin-bottom:10px;color:var(--text-dim);font-size:12px">
          Posición: Compás <strong>${barInfo.bar}.${barInfo.beatInBar}</strong> (beat ${beat.toFixed(2)})
        </p>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
          <label for="modal-bpm-input" style="font-size:12px;font-weight:600">BPM:</label>
          <input id="modal-bpm-input" type="number" min="40" max="240" step="1" value="${curBpm}" class="md-stat-input" style="width:90px;padding:6px 8px;font-size:14px" />
          <input id="modal-bpm-range" type="range" min="40" max="240" step="1" value="${curBpm}" class="studio-range" style="flex:1" />
        </div>
        <div class="modal-footer" style="display:flex;justify-content:space-between;gap:8px">
          ${existingId ? `<button type="button" id="modal-tempo-del" class="studio-btn" style="border-color:var(--record);color:#ff8f8f">Eliminar</button>` : '<span></span>'}
          <div style="display:flex;gap:8px">
            <button type="button" id="modal-tempo-cancel" class="studio-btn">Cancelar</button>
            <button type="button" id="modal-tempo-ok" class="studio-btn accent">Aplicar</button>
          </div>
        </div>
      </div>
    `;
    const numEl = modalRoot.querySelector('#modal-bpm-input');
    const rngEl = modalRoot.querySelector('#modal-bpm-range');
    numEl.addEventListener('input', () => { rngEl.value = numEl.value; });
    rngEl.addEventListener('input', () => { numEl.value = rngEl.value; });

    const close = () => {
      modalRoot.classList.add('hidden');
      modalRoot.innerHTML = '';
    };
    modalRoot.querySelector('#modal-tempo-cancel').addEventListener('click', close);
    modalRoot.querySelector('#modal-tempo-del')?.addEventListener('click', () => {
      store.removeTempoEvent(existingId);
      close();
      onToast('Cambio de tempo eliminado');
    });
    modalRoot.querySelector('#modal-tempo-ok').addEventListener('click', () => {
      const val = Math.max(40, Math.min(240, Math.round(Number(numEl.value) || 120)));
      if (existingId) {
        store.updateTempoEvent(existingId, { bpm: val }, true);
      } else {
        store.addTempoEvent(beat, val);
      }
      close();
      onToast(`Tempo ajustado a ${val} BPM`);
    });
    modalRoot.addEventListener('click', (e) => {
      if (e.target === modalRoot) close();
    }, { once: true });
    numEl.focus();
    numEl.select();
  }

  function openTimeSigModal(beat, initialNum = 4, initialDen = 4, existingId = null) {
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) return;
    const snappedBeat = store.snapToBarStart(beat);
    const barInfo = store.beatToBarBeatTick(snappedBeat);
    const presets = ['4/4', '3/4', '6/8', '2/4', '5/4', '7/8', '9/8', '12/8'];
    modalRoot.classList.remove('hidden');
    modalRoot.innerHTML = `
      <div class="modal-box" style="max-width:380px">
        <h2>${existingId ? 'Editar medida de compás' : 'Añadir medida de compás'}</h2>
        <p style="margin-bottom:10px;color:var(--text-dim);font-size:12px">
          Desde el inicio del <strong>Compás ${barInfo.bar}</strong>
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">
          ${presets.map((p) => `
            <button type="button" class="studio-btn ts-preset-btn ${p === `${initialNum}/${initialDen}` ? 'accent' : ''}" data-ts="${p}">${p}</button>
          `).join('')}
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px">
          <span style="font-size:12px;color:var(--text-dim)">Personalizado:</span>
          <input id="modal-ts-num" type="number" min="1" max="16" value="${initialNum}" class="md-stat-input" style="width:56px;padding:4px 6px" />
          <span>/</span>
          <select id="modal-ts-den" class="md-stat-select" style="padding:4px 6px">
            ${[2, 4, 8, 16].map((d) => `<option value="${d}" ${d === initialDen ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
        <div class="modal-footer" style="display:flex;justify-content:space-between;gap:8px">
          ${existingId ? `<button type="button" id="modal-ts-del" class="studio-btn" style="border-color:var(--record);color:#ff8f8f">Eliminar</button>` : '<span></span>'}
          <div style="display:flex;gap:8px">
            <button type="button" id="modal-ts-cancel" class="studio-btn">Cancelar</button>
            <button type="button" id="modal-ts-ok" class="studio-btn accent">Aplicar</button>
          </div>
        </div>
      </div>
    `;
    const numEl = modalRoot.querySelector('#modal-ts-num');
    const denEl = modalRoot.querySelector('#modal-ts-den');
    modalRoot.querySelectorAll('.ts-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [n, d] = btn.dataset.ts.split('/').map(Number);
        numEl.value = n;
        denEl.value = d;
        modalRoot.querySelectorAll('.ts-preset-btn').forEach((b) => b.classList.remove('accent'));
        btn.classList.add('accent');
      });
    });

    const close = () => {
      modalRoot.classList.add('hidden');
      modalRoot.innerHTML = '';
    };
    modalRoot.querySelector('#modal-ts-cancel').addEventListener('click', close);
    modalRoot.querySelector('#modal-ts-del')?.addEventListener('click', () => {
      store.removeTimeSigEvent(existingId);
      close();
      onToast('Cambio de compás eliminado');
    });
    modalRoot.querySelector('#modal-ts-ok').addEventListener('click', () => {
      const n = Math.max(1, Math.min(16, Math.round(Number(numEl.value) || 4)));
      const d = Math.max(1, Math.min(16, Math.round(Number(denEl.value) || 4)));
      store.addTimeSigEvent(snappedBeat, n, d);
      close();
      onToast(`Compás ${n}/${d} aplicado desde el compás ${barInfo.bar}`);
    });
    modalRoot.addEventListener('click', (e) => {
      if (e.target === modalRoot) close();
    }, { once: true });
  }

  function renderRuler() {
    const pxBeat = store.state.zoomPxPerBeat;
    const bars = store.getBars(store.state.totalBars);
    const width = beatToPx(totalBeats());
    canvasWrapEl.style.width = `${width}px`;

    rulerEl.innerHTML = '';

    // Loop range overlay
    if (store.state.loopEnabled) {
      const loopEl = document.createElement('div');
      loopEl.className = 'tl-loop-bar';
      const x0 = beatToPx(store.state.loopStartBeat);
      const x1 = beatToPx(store.state.loopEndBeat);
      loopEl.style.left = `${x0}px`;
      loopEl.style.width = `${Math.max(12, x1 - x0)}px`;
      loopEl.innerHTML = `<span class="loop-handle left"></span><span class="loop-label">BUCLE</span><span class="loop-handle right"></span>`;

      // Drag loop handles
      const bindLoopDrag = (handle, edge) => {
        handle.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          const startX = e.clientX;
          const origStart = store.state.loopStartBeat;
          const origEnd = store.state.loopEndBeat;
          const onMove = (ev) => {
            const db = (ev.clientX - startX) / pxBeat;
            if (edge === 'left') {
              const snapped = store.snapToBarStart(origStart + db);
              store.state.loopStartBeat = Math.max(0, Math.min(origEnd - 1, snapped));
            } else {
              const snapped = store.snapToBarStart(origEnd + db);
              store.state.loopEndBeat = Math.max(origStart + 1, snapped);
            }
            renderRuler();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      };
      bindLoopDrag(loopEl.querySelector('.left'), 'left');
      bindLoopDrag(loopEl.querySelector('.right'), 'right');
      rulerEl.appendChild(loopEl);
    }

    const tsEvents = store.getSortedTimeSigEvents();

    for (const bar of bars) {
      const x = beatToPx(bar.startBeat);
      const tick = document.createElement('div');
      tick.className = 'tl-bar-mark';
      tick.style.left = `${x}px`;
      tick.innerHTML = `<span>${bar.barIndex + 1}</span>`;
      rulerEl.appendChild(tick);

      for (let b = 1; b < bar.num; b++) {
        const sub = document.createElement('div');
        sub.className = 'tl-beat-mark';
        sub.style.left = `${beatToPx(bar.startBeat + b)}px`;
        rulerEl.appendChild(sub);
      }
    }

    // Time signature badges on ruler (beat 0 + every timeSigEvent)
    const tsMarkers = [
      { id: null, beat: 0, num: store.state.timeSigNum || 4, den: store.state.timeSigDen || 4 },
      ...tsEvents
    ];
    for (const ts of tsMarkers) {
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = `tl-ts-badge ${ts.id ? 'custom' : ''}`;
      badge.style.left = `${beatToPx(ts.beat) + 18}px`;
      badge.textContent = `${ts.num}/${ts.den}`;
      badge.title = ts.id ? `Compás ${ts.num}/${ts.den} (clic para editar o eliminar)` : `Compás inicial ${ts.num}/${ts.den} (clic para editar)`;
      badge.addEventListener('pointerdown', (e) => e.stopPropagation());
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        openTimeSigModal(ts.beat, ts.num, ts.den, ts.id);
      });
      rulerEl.appendChild(badge);
    }
  }

  // Click / scrub on ruler to move playhead
  rulerEl.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('loop-handle')) return;
    const seekFromEvent = (ev) => {
      const rect = rulerEl.getBoundingClientRect();
      const beat = pxToBeat(ev.clientX - rect.left);
      audioEngine.seek(store.snapBeat(beat));
    };
    seekFromEvent(e);
    const onMove = (ev) => seekFromEvent(ev);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  function renderMarkersAndRegions() {
    const s = store.state;
    markersHeaderEl.innerHTML = `
      <div class="tl-mr-row">
        <span class="tl-mr-lbl">▾ Regiones</span>
        <div class="tl-mr-btns">
          <button type="button" id="btn-add-region" class="tl-mr-btn" title="Añadir región en el cursor">+</button>
          <button type="button" id="btn-hide-mr" class="tl-mr-btn" title="Ocultar Regiones y Marcadores">×</button>
        </div>
      </div>
      <div class="tl-mr-row">
        <span class="tl-mr-lbl">▾ Marcadores</span>
        <div class="tl-mr-btns">
          <button type="button" id="btn-add-marker" class="tl-mr-btn" title="Añadir marcador en el cursor">+</button>
          <button type="button" id="btn-clear-markers" class="tl-mr-btn" title="Limpiar marcadores">⌫</button>
        </div>
      </div>
    `;

    markersHeaderEl.querySelector('#btn-add-region')?.addEventListener('click', () => {
      const start = store.snapBeat(s.playheadBeat);
      const len = s.timeSigNum || 4;
      const reg = store.addRegion(start, start + len);
      onToast(`Región "${reg.name}" añadida`);
    });
    markersHeaderEl.querySelector('#btn-hide-mr')?.addEventListener('click', () => {
      showMarkersLane = false;
      syncGlobalLanesVisibility();
    });
    markersHeaderEl.querySelector('#btn-add-marker')?.addEventListener('click', () => {
      const mrk = store.addMarker(store.snapBeat(s.playheadBeat));
      onToast(`Marcador "${mrk.name}" añadido`);
    });
    markersHeaderEl.querySelector('#btn-clear-markers')?.addEventListener('click', () => {
      if (!s.markers.length) return;
      store.pushSnapshot();
      s.markers = [];
      store.emit('tracksChanged');
    });

    markersLaneEl.innerHTML = '';
    if (!s.regions.length && !s.markers.length) {
      markersLaneEl.innerHTML = `<div class="tl-mr-empty">Marcadores: doble clic para añadir uno · arrastra para crear una región</div>`;
    }

    for (const reg of s.regions) {
      const el = document.createElement('div');
      el.className = 'tl-region-pill';
      el.style.left = `${beatToPx(reg.startBeat)}px`;
      el.style.width = `${Math.max(18, beatToPx(reg.endBeat - reg.startBeat))}px`;
      el.style.setProperty('--reg-color', reg.color || '#2bb5a3');
      el.innerHTML = `<span>${reg.name}</span>`;
      el.title = `${reg.name} (clic: ir · doble clic: renombrar · clic der.: borrar)`;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        audioEngine.seek(reg.startBeat);
      });
      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const next = prompt('Nombre de la región:', reg.name);
        if (next && next.trim()) {
          reg.name = next.trim();
          renderMarkersAndRegions();
        }
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        store.removeRegion(reg.id);
      });
      markersLaneEl.appendChild(el);
    }

    for (const mrk of s.markers) {
      const el = document.createElement('div');
      el.className = 'tl-marker-flag';
      el.style.left = `${beatToPx(mrk.beat)}px`;
      el.style.setProperty('--mrk-color', mrk.color || '#e09a2b');
      el.innerHTML = `<span>${mrk.name}</span>`;
      el.title = `${mrk.name} (clic: ir · doble clic: renombrar · clic der.: borrar)`;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        audioEngine.seek(mrk.beat);
      });
      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const next = prompt('Nombre del marcador:', mrk.name);
        if (next && next.trim()) {
          mrk.name = next.trim();
          renderMarkersAndRegions();
        }
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        store.removeMarker(mrk.id);
      });
      markersLaneEl.appendChild(el);
    }
  }

  // Double-click to add marker; drag horizontally to create a region
  markersLaneEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('.tl-region-pill, .tl-marker-flag')) return;
    const rect = markersLaneEl.getBoundingClientRect();
    const beat = store.snapBeat(pxToBeat(e.clientX - rect.left));
    const mrk = store.addMarker(beat);
    onToast(`Marcador "${mrk.name}" añadido`);
  });

  markersLaneEl.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.target.closest('.tl-region-pill, .tl-marker-flag')) return;
    const rect = markersLaneEl.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    let preview = null;

    const onMove = (ev) => {
      const curX = ev.clientX - rect.left;
      if (Math.abs(curX - startX) < 10) return;
      if (!preview) {
        preview = document.createElement('div');
        preview.className = 'tl-region-pill preview';
        markersLaneEl.appendChild(preview);
      }
      const x0 = Math.max(0, Math.min(startX, curX));
      const x1 = Math.max(x0 + 8, Math.max(startX, curX));
      preview.style.left = `${x0}px`;
      preview.style.width = `${x1 - x0}px`;
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (preview) {
        preview.remove();
        const curX = ev.clientX - rect.left;
        const b0 = store.snapBeat(pxToBeat(Math.min(startX, curX)));
        const b1 = store.snapBeat(pxToBeat(Math.max(startX, curX)));
        const reg = store.addRegion(b0, Math.max(b0 + 1, b1));
        onToast(`Región "${reg.name}" creada`);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  function bpmToPct(bpm) {
    return ((Math.max(40, Math.min(240, bpm)) - 40) / 200) * 72 + 14; // 14%..86% from bottom
  }

  function renderTempoRow() {
    const curBpm = store.getBpmAtBeat(store.state.playheadBeat);
    const curTs = store.getTimeSigAtBeat(store.state.playheadBeat);
    tempoHeaderEl.innerHTML = `
      <span class="tl-mr-lbl">▾ Tempo</span>
      <div class="tl-mr-btns">
        <span id="tl-tempo-val" class="tl-tempo-val" title="Tempo actual en el cursor">${curBpm} · ${curTs.num}/${curTs.den}</span>
        <button type="button" id="btn-add-tempo" class="tl-mr-btn" title="Añadir cambio de BPM en el cursor">+BPM</button>
        <button type="button" id="btn-add-timesig" class="tl-mr-btn" title="Cambiar medida de compás en el compás actual">+Comp</button>
        <button type="button" id="btn-hide-tempo" class="tl-mr-btn" title="Ocultar pista de Tempo">×</button>
      </div>
    `;
    tempoHeaderEl.querySelector('#btn-add-tempo')?.addEventListener('click', () => {
      const b = store.snapBeat(store.state.playheadBeat);
      openTempoModal(b, store.getBpmAtBeat(b));
    });
    tempoHeaderEl.querySelector('#btn-add-timesig')?.addEventListener('click', () => {
      const b = store.snapToBarStart(store.state.playheadBeat);
      const ts = store.getTimeSigAtBeat(b);
      openTimeSigModal(b, ts.num, ts.den);
    });
    tempoHeaderEl.querySelector('#btn-hide-tempo')?.addEventListener('click', () => {
      showTempoLane = false;
      syncGlobalLanesVisibility();
    });

    const maxBeat = totalBeats();
    const totalW = Math.max(100, beatToPx(maxBeat));
    const events = store.getSortedTempoEvents();
    const baseBpm = Math.max(40, Math.min(240, Number(store.state.bpm) || 120));
    const points = [{ id: null, beat: 0, bpm: baseBpm }, ...events];

    // Build stepped SVG polyline (viewBox height = 100, width = totalW)
    const svgCoords = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const x = beatToPx(p.beat);
      const y = 100 - bpmToPct(p.bpm);
      if (i > 0) {
        const prevY = 100 - bpmToPct(points[i - 1].bpm);
        svgCoords.push(`${x.toFixed(1)},${prevY.toFixed(1)}`);
      }
      svgCoords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const lastY = 100 - bpmToPct(points[points.length - 1].bpm);
    svgCoords.push(`${totalW.toFixed(1)},${lastY.toFixed(1)}`);

    const tsEvents = store.getSortedTimeSigEvents();

    tempoLaneEl.innerHTML = `
      <svg class="tl-tempo-svg" viewBox="0 0 ${totalW} 100" preserveAspectRatio="none">
        <polyline fill="none" stroke="#2bb5a3" stroke-width="2" vector-effect="non-scaling-stroke" points="${svgCoords.join(' ')}" />
      </svg>
      ${tsEvents.map((ts) => `
        <button type="button" class="tl-ts-flag" data-ts-id="${ts.id}" style="left:${beatToPx(ts.beat)}px" title="Compás ${ts.num}/${ts.den} (clic para editar)">${ts.num}/${ts.den}</button>
      `).join('')}
      ${points.map((p) => {
        const pct = bpmToPct(p.bpm);
        const x = beatToPx(p.beat);
        return `
          <div class="tl-tempo-node ${p.id ? '' : 'base'}" data-tempo-id="${p.id || 'base'}" style="left:${x}px;bottom:${pct.toFixed(1)}%" title="${p.bpm} BPM (arrastra para ajustar · doble clic para editar/eliminar)">
            <span class="tl-tempo-dot"></span>
            <span class="tl-tempo-badge">${p.bpm}</span>
          </div>
        `;
      }).join('')}
    `;

    tempoLaneEl.querySelectorAll('.tl-ts-flag').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const ts = tsEvents.find((x) => x.id === btn.dataset.tsId);
        if (ts) openTimeSigModal(ts.beat, ts.num, ts.den, ts.id);
      });
    });

    tempoLaneEl.querySelectorAll('.tl-tempo-node').forEach((nodeEl) => {
      const id = nodeEl.dataset.tempoId;
      nodeEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const rect = tempoLaneEl.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        let moved = false;
        if (id !== 'base') store.pushSnapshot();

        const onMove = (ev) => {
          if (Math.abs(ev.clientX - startX) > 3 || Math.abs(ev.clientY - startY) > 3) moved = true;
          const frac = 1 - Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
          const nextBpm = Math.max(40, Math.min(240, Math.round(40 + frac * 200)));
          if (id === 'base') {
            store.state.bpm = nextBpm;
          } else {
            const laneRect = tempoLaneEl.getBoundingClientRect();
            const nextBeat = Math.max(0.25, store.snapBeat(pxToBeat(ev.clientX - laneRect.left)));
            const evObj = store.state.tempoEvents.find((x) => x.id === id);
            if (evObj) {
              evObj.bpm = nextBpm;
              evObj.beat = nextBeat;
            }
          }
          renderTempoRow();
          store.emit('transportChanged');
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (!moved) {
            const cur = id === 'base'
              ? { beat: 0, bpm: store.state.bpm, id: null }
              : store.state.tempoEvents.find((x) => x.id === id);
            if (cur) openTempoModal(cur.beat, cur.bpm, cur.id);
          } else {
            store.state.tempoEvents.sort((a, b) => a.beat - b.beat);
            renderTempoRow();
            store.emit('transportChanged');
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  }

  tempoLaneEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('.tl-tempo-node, .tl-ts-flag')) return;
    const rect = tempoLaneEl.getBoundingClientRect();
    const beat = store.snapBeat(pxToBeat(e.clientX - rect.left));
    const frac = 1 - Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const nextBpm = Math.max(40, Math.min(240, Math.round(40 + frac * 200)));
    store.addTempoEvent(beat, nextBpm);
    onToast(`Tempo ${nextBpm} BPM añadido`);
  });

  function renderVideoRow() {
    const v = store.state.video;
    videoHeaderEl.innerHTML = `
      <div class="th-top">
        <span class="th-badge video">VID</span>
        <span class="th-name" title="${v.name || 'Pista de Video'}">${v.name ? v.name : 'Video sincronizado'}</span>
        <button class="th-mini-btn" id="th-vid-open" title="Cargar MP4/WebM local">📂</button>
        <button class="th-mini-btn" id="th-vid-dock" title="Abrir monitor de video">⧉</button>
      </div>
      <div class="th-video-quick">
        ${MISSION_VIDEOS.map((m, idx) => `
          <button class="mission-pill ${v.missionId === m.id ? 'active' : ''}" data-mission="${m.id}" title="${m.label}">M0${idx + 1}</button>
        `).join('')}
      </div>
    `;

    videoHeaderEl.querySelector('#th-vid-open').addEventListener('click', () => videoFileInput.click());
    videoHeaderEl.querySelector('#th-vid-dock').addEventListener('click', () => {
      videoEngine.setMode(v.mode === 'hidden' ? 'docked' : v.mode === 'docked' ? 'floating' : 'docked');
    });
    videoHeaderEl.querySelectorAll('.mission-pill').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await videoEngine.loadMission(btn.dataset.mission);
          onToast(`Escena cargada: ${store.state.video.name}`);
        } catch (err) {
          onToast(err.message, 'error');
        }
      });
    });

    videoLaneEl.innerHTML = '';
    if (v.url && v.duration > 0) {
      const beatsPerSec = store.state.bpm / 60;
      const startBeat = Math.max(0, (v.offsetSec || 0) * beatsPerSec);
      const durBeats = v.duration * beatsPerSec;
      const clipEl = document.createElement('div');
      clipEl.className = 'tl-video-clip';
      clipEl.style.left = `${beatToPx(startBeat)}px`;
      clipEl.style.width = `${Math.max(48, beatToPx(durBeats))}px`;
      clipEl.innerHTML = `
        <div class="vid-thumbs-strip">
          ${v.thumbnails.length
            ? v.thumbnails.map((src) => `<img src="${src}" alt="" draggable="false" />`).join('')
            : `<span class="vid-clip-placeholder">Generando tira de miniaturas…</span>`}
        </div>
        <div class="vid-clip-overlay">
          <span>🎬 ${v.name}</span>
          <span>${v.duration.toFixed(1)}s ${v.offsetSec ? `(${v.offsetSec > 0 ? '+' : ''}${v.offsetSec.toFixed(2)}s)` : ''}</span>
        </div>
      `;
      clipEl.addEventListener('dblclick', () => {
        store.setBottomTab('video');
        if (store.state.video.mode === 'hidden') videoEngine.setMode('docked');
      });
      videoLaneEl.appendChild(clipEl);
    } else {
      videoLaneEl.innerHTML = `<div class="vid-lane-empty">Carga un video local (WebM/MP4) o haz clic en M01–M04 para sincronizar una escena muda</div>`;
    }
  }

  function drawMidiClipPreview(canvas, clip) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!clip.notes?.length) return;

    let minP = 127;
    let maxP = 0;
    for (const n of clip.notes) {
      if (n.pitch < minP) minP = n.pitch;
      if (n.pitch > maxP) maxP = n.pitch;
    }
    const span = Math.max(12, maxP - minP + 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const n of clip.notes) {
      const x = (n.start / clip.lengthBeats) * w;
      const nw = Math.max(2, (n.duration / clip.lengthBeats) * w);
      const y = h - 4 - ((n.pitch - minP) / span) * (h - 8);
      ctx.fillRect(x, y, nw, 2.5);
    }
  }

  function drawAudioClipPreview(canvas, clip) {
    const buf = store.audioBuffers.get(clip.id);
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!buf) return;

    const data = buf.getChannelData(0);
    const secPerBeat = 60 / store.state.bpm;
    const startSample = Math.floor((clip.offsetSec || 0) * buf.sampleRate);
    const totalSamples = Math.floor(clip.lengthBeats * secPerBeat * buf.sampleRate);
    const step = Math.max(1, Math.floor(totalSamples / w));
    const mid = h / 2;

    ctx.strokeStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const idx = startSample + x * step;
      if (idx >= data.length) break;
      let min = 1;
      let max = -1;
      const end = Math.min(data.length, idx + step);
      for (let j = idx; j < end; j += Math.max(1, Math.floor(step / 16))) {
        const v = clip.reversed ? data[data.length - 1 - j] : data[j];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      ctx.moveTo(x, mid + min * mid * 0.9);
      ctx.lineTo(x, mid + max * mid * 0.9);
    }
    ctx.stroke();
  }

  function renderTracks() {
    const s = store.state;
    headersEl.innerHTML = '';
    lanesEl.innerHTML = '';
    const pxBeat = s.zoomPxPerBeat;
    const gridBgSize = `${pxBeat * s.timeSigNum}px 100%, ${pxBeat}px 100%`;

    for (const track of s.tracks) {
      const isSelected = track.id === s.selectedTrackId;
      const sound = track.type === 'midi' ? store.getSound(track.soundIndex) : null;

      const trackH = Math.max(44, Math.min(240, Number(track.heightPx) || 68));
      const panVal = track.pan || 0;
      const panLabel = Math.abs(panVal) < 0.04 ? 'C' : panVal < 0 ? `L${Math.round(-panVal * 100)}` : `R${Math.round(panVal * 100)}`;

      // Track Header
      const header = document.createElement('div');
      header.className = `tl-track-header ${isSelected ? 'selected' : ''}`;
      header.style.setProperty('--track-color', track.color);
      header.style.height = `${trackH}px`;

      const subtitle = track.type === 'midi'
        ? (track.engine === 'mj-synth'
            ? 'MJ-Synth (Slot)'
            : (track.customSoundfontName || sound?.name || 'Don-Key GM'))
        : 'Pista Audio';

      header.innerHTML = `
        <div class="th-top">
          <span class="th-badge ${track.type}">${track.type === 'midi' ? (sound?.bank === 128 ? 'DRM' : 'MIDI') : 'AUD'}</span>
          <input class="th-name-input" value="${track.name.replace(/"/g, '&quot;')}" aria-label="Nombre de pista" />
          <button class="th-mini-btn del" title="Eliminar pista">×</button>
        </div>
        <div class="th-sub" title="${subtitle}">${subtitle}</div>
        <div class="th-controls">
          <button class="ms-btn ${track.mute ? 'active-m' : ''}" data-act="mute" title="Silenciar (Mute)">M</button>
          <button class="ms-btn ${track.solo ? 'active-s' : ''}" data-act="solo" title="Solo">S</button>
          ${track.type === 'audio'
            ? `<button class="ms-btn ${track.armed ? 'active-r' : ''}" data-act="arm" title="Armar para grabación">R</button>
               <button class="ms-btn" data-act="imp" title="Importar WAV/MP3/OGG">＋</button>`
            : `<button class="ms-btn" data-act="inst" title="Abrir panel de instrumento">🎹</button>`}
          <button type="button" class="th-pan-btn" title="Pan: ${panLabel} (arrastra para ajustar, doble clic = centro)">${panLabel}</button>
          <input type="range" class="th-vol-slider" min="0" max="1" step="0.01" value="${track.volume}" title="Volumen de pista" />
        </div>
        <div class="th-resizer" title="Arrastra para cambiar altura de pista"></div>
      `;

      header.addEventListener('click', (e) => {
        if (e.target.closest('button, input')) return;
        store.selectTrack(track.id);
      });

      const nameEl = header.querySelector('.th-name-input');
      nameEl.addEventListener('change', () => {
        store.updateTrack(track.id, { name: nameEl.value.trim() || track.name });
        store.emit('tracksChanged');
      });

      header.querySelector('.del').addEventListener('click', (e) => {
        e.stopPropagation();
        store.removeTrack(track.id);
        audioEngine.syncTracksGraph();
      });

      header.querySelectorAll('.ms-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const act = btn.dataset.act;
          if (act === 'mute') {
            store.updateTrack(track.id, { mute: !track.mute });
            audioEngine.syncTracksGraph();
            renderTracks();
          } else if (act === 'solo') {
            store.updateTrack(track.id, { solo: !track.solo });
            audioEngine.syncTracksGraph();
            renderTracks();
          } else if (act === 'arm') {
            store.updateTrack(track.id, { armed: !track.armed });
            renderTracks();
          } else if (act === 'imp') {
            pendingAudioTrackId = track.id;
            audioFileInput.click();
          } else if (act === 'inst') {
            store.selectTrack(track.id);
            store.setBottomTab('instrument');
          }
        });
      });

      const panBtn = header.querySelector('.th-pan-btn');
      const formatPanShort = (v) => (Math.abs(v) < 0.04 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`);
      panBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const origPan = track.pan || 0;
        const onMove = (ev) => {
          const delta = ((ev.clientX - startX) - (ev.clientY - startY)) / 80;
          const next = Math.max(-1, Math.min(1, Math.round((origPan + delta) * 50) / 50));
          track.pan = next;
          panBtn.textContent = formatPanShort(next);
          panBtn.title = `Pan: ${formatPanShort(next)} (arrastra para ajustar, doble clic = centro)`;
          audioEngine.syncTracksGraph();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          store.emit('trackUpdated', track);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
      panBtn.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        track.pan = 0;
        panBtn.textContent = 'C';
        audioEngine.syncTracksGraph();
        store.emit('trackUpdated', track);
      });

      const volSlider = header.querySelector('.th-vol-slider');
      volSlider.addEventListener('input', () => {
        store.updateTrack(track.id, { volume: Number(volSlider.value) });
        audioEngine.syncTracksGraph();
      });

      headersEl.appendChild(header);

      // Track Lane
      const lane = document.createElement('div');
      lane.className = `tl-lane ${isSelected ? 'selected' : ''}`;
      lane.style.backgroundSize = gridBgSize;
      lane.style.height = `${trackH}px`;

      const laneResizer = document.createElement('div');
      laneResizer.className = 'tl-lane-resizer';
      laneResizer.title = 'Arrastra para cambiar altura de pista';
      lane.appendChild(laneResizer);

      const bindTrackResize = (handle) => {
        handle.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
          const startY = e.clientY;
          const startH = track.heightPx || 68;
          document.body.style.cursor = 'ns-resize';
          const onMove = (ev) => {
            const nextH = Math.max(44, Math.min(240, Math.round(startH + (ev.clientY - startY))));
            track.heightPx = nextH;
            header.style.height = `${nextH}px`;
            lane.style.height = `${nextH}px`;
          };
          const onUp = () => {
            document.body.style.cursor = '';
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            renderTracks();
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      };
      bindTrackResize(header.querySelector('.th-resizer'));
      bindTrackResize(laneResizer);

      lane.addEventListener('dblclick', (e) => {
        if (e.target.closest('.tl-clip')) return;
        const rect = lane.getBoundingClientRect();
        const beat = store.snapBeat(pxToBeat(e.clientX - rect.left));
        if (track.type === 'midi') {
          store.addMidiClip(track.id, beat, 8);
          store.setBottomTab('pianoroll');
        } else {
          store.selectTrack(track.id);
          pendingAudioTrackId = track.id;
          audioFileInput.click();
        }
      });

      for (const clip of track.clips) {
        const clipEl = document.createElement('div');
        const isClipSel = clip.id === s.selectedClipId;
        clipEl.className = `tl-clip ${isClipSel ? 'selected' : ''}`;
        clipEl.style.left = `${beatToPx(clip.startBeat)}px`;
        const clipWidth = Math.max(24, beatToPx(clip.lengthBeats));
        clipEl.style.width = `${clipWidth}px`;
        clipEl.style.setProperty('--clip-color', track.color);

        clipEl.innerHTML = `
          <div class="tl-clip-header">${clip.name}</div>
          <canvas class="tl-clip-canvas" width="${Math.min(1200, Math.max(40, Math.round(clipWidth)))}" height="44"></canvas>
          <div class="tl-clip-resize left"></div>
          <div class="tl-clip-resize right"></div>
        `;

        const previewCanvas = clipEl.querySelector('.tl-clip-canvas');
        if (track.type === 'midi') drawMidiClipPreview(previewCanvas, clip);
        else drawAudioClipPreview(previewCanvas, clip);

        // Clip drag & resize
        clipEl.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          store.selectTrack(track.id, clip.id);

          const isLeft = e.target.classList.contains('left');
          const isRight = e.target.classList.contains('right');
          const startX = e.clientX;
          const origStart = clip.startBeat;
          const origLen = clip.lengthBeats;
          const origOffset = clip.offsetSec || 0;
          let moved = false;

          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            if (!moved && Math.abs(dx) < 3) return;
            if (!moved) {
              store.pushSnapshot();
              moved = true;
            }
            const dBeats = dx / pxBeat;
            if (isRight) {
              const rawEnd = origStart + origLen + dBeats;
              const snappedEnd = store.snapBeat(rawEnd);
              clip.lengthBeats = Math.max(0.5, snappedEnd - clip.startBeat);
            } else if (isLeft) {
              const rawStart = origStart + dBeats;
              const snappedStart = Math.min(origStart + origLen - 0.5, store.snapBeat(rawStart));
              const delta = snappedStart - origStart;
              clip.startBeat = snappedStart;
              clip.lengthBeats = Math.max(0.5, origLen - delta);
              if (track.type === 'audio') {
                clip.offsetSec = Math.max(0, origOffset + delta * (60 / s.bpm));
              }
            } else {
              clip.startBeat = Math.max(0, store.snapBeat(origStart + dBeats));
            }
            clipEl.style.left = `${beatToPx(clip.startBeat)}px`;
            clipEl.style.width = `${Math.max(24, beatToPx(clip.lengthBeats))}px`;
          };

          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (moved) store.emit('tracksChanged');
          };

          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });

        clipEl.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          store.selectTrack(track.id, clip.id);
          store.setBottomTab(track.type === 'midi' ? 'pianoroll' : 'audio');
        });

        lane.appendChild(clipEl);
      }

      lanesEl.appendChild(lane);
    }
  }

  function updatePlayheadPos(beat) {
    playheadEl.style.transform = `translateX(${beatToPx(beat)}px)`;
    const tv = tempoHeaderEl.querySelector('#tl-tempo-val');
    if (tv) {
      const b = store.getBpmAtBeat(beat);
      const ts = store.getTimeSigAtBeat(beat);
      tv.textContent = `${b} · ${ts.num}/${ts.den}`;
    }
  }

  function renderTimeline() {
    renderRuler();
    renderMarkersAndRegions();
    renderTempoRow();
    renderVideoRow();
    renderTracks();
    syncGlobalLanesVisibility();
    updatePlayheadPos(store.state.playheadBeat);
  }

  store.on('tracksChanged', renderTimeline);
  store.on('selectionChanged', renderTracks);
  store.on('trackUpdated', renderTracks);
  store.on('catalogLoaded', renderTracks);
  store.on('videoChanged', renderVideoRow);
  store.on('videoThumbsReady', renderVideoRow);
  store.on('transportChanged', () => {
    renderRuler();
    renderTempoRow();
    renderVideoRow();
  });
  store.on('playhead', updatePlayheadPos);

  renderTimeline();
}
