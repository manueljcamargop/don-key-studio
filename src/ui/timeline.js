import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { videoEngine } from '../video/videoEngine.js';
import { MISSION_VIDEOS } from '../state/constants.js';

export function mountTimeline(toolbarEl, containerEl, { onToast }) {
  toolbarEl.innerHTML = `
    <div class="tl-tools-left">
      <button id="btn-add-midi" class="studio-btn sm accent">+ Pista MIDI</button>
      <button id="btn-add-audio" class="studio-btn sm">+ Pista Audio</button>
      <button id="btn-toggle-video" class="studio-btn sm" title="Mostrar u ocultar monitor de video">🎬 Video</button>
      <div class="tb-divider"></div>
      <button id="btn-new-clip" class="studio-btn sm" title="Crear nuevo clip MIDI en la pista seleccionada">+ Clip</button>
      <button id="btn-split-clip" class="studio-btn sm" title="Dividir clip seleccionado en el cursor (Shift+S)">✂ Dividir</button>
      <button id="btn-dup-clip" class="studio-btn sm" title="Duplicar clip seleccionado (Ctrl+D)">⧉ Duplicar</button>
      <button id="btn-del-clip" class="studio-btn sm danger" title="Eliminar clip seleccionado (Supr)">✕ Borrar</button>
    </div>
    <div class="tl-tools-right">
      <label class="tl-inline-label">
        Cuadrícula
        <select id="snap-select" class="studio-select sm">
          <option value="1">1/4</option>
          <option value="2">1/8</option>
          <option value="4" selected>1/16</option>
          <option value="8">1/32</option>
          <option value="0">Libre</option>
        </select>
      </label>
      <label class="tl-inline-label">
        Zoom
        <input id="zoom-slider" type="range" min="24" max="110" value="48" class="studio-range" />
      </label>
    </div>
  `;

  containerEl.innerHTML = `
    <div class="tl-split">
      <div class="tl-headers-col">
        <div class="tl-ruler-corner">PISTAS</div>
        <div id="tl-video-header" class="tl-track-header video-header"></div>
        <div id="tl-track-headers" class="tl-track-headers"></div>
      </div>
      <div id="tl-lanes-scroll" class="tl-lanes-scroll">
        <div id="tl-canvas-wrap" class="tl-canvas-wrap">
          <div id="tl-ruler" class="tl-ruler"></div>
          <div id="tl-video-lane" class="tl-video-lane"></div>
          <div id="tl-tracks-lanes" class="tl-tracks-lanes"></div>
          <div id="tl-playhead" class="tl-playhead"><div class="tl-playhead-head"></div></div>
        </div>
      </div>
    </div>
    <input id="tl-video-file-input" type="file" accept="video/webm,video/mp4,.webm,.mp4" hidden />
    <input id="tl-audio-file-input" type="file" accept="audio/wav,audio/mpeg,audio/ogg,.wav,.mp3,.ogg" hidden />
  `;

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

  // Sync vertical scrolling between track headers & lanes
  lanesScrollEl.addEventListener('scroll', () => {
    headersEl.scrollTop = lanesScrollEl.scrollTop;
  });

  // Toolbar bindings
  toolbarEl.querySelector('#btn-add-midi').addEventListener('click', () => {
    const tr = store.addTrack('midi', { soundIndex: 0 });
    audioEngine.syncTracksGraph();
    audioEngine.preloadTrackSound(tr);
    store.setBottomTab('instrument');
    onToast(`Pista MIDI "${tr.name}" creada`);
  });

  toolbarEl.querySelector('#btn-add-audio').addEventListener('click', () => {
    const tr = store.addTrack('audio');
    audioEngine.syncTracksGraph();
    store.setBottomTab('audio');
    onToast(`Pista de Audio "${tr.name}" creada`);
  });

  toolbarEl.querySelector('#btn-toggle-video').addEventListener('click', () => {
    const cur = store.state.video.mode;
    videoEngine.setMode(cur === 'hidden' ? 'docked' : 'hidden');
    store.setBottomTab('video');
  });

  toolbarEl.querySelector('#btn-new-clip').addEventListener('click', () => {
    const tr = store.getSelectedTrack();
    if (!tr) return;
    if (tr.type === 'midi') {
      const start = store.snapBeat(store.state.playheadBeat);
      store.addMidiClip(tr.id, start, 8);
      store.setBottomTab('pianoroll');
    } else {
      pendingAudioTrackId = tr.id;
      audioFileInput.click();
    }
  });

  toolbarEl.querySelector('#btn-split-clip').addEventListener('click', () => {
    const sel = store.getSelectedClip();
    if (!sel) {
      onToast('Selecciona un clip para dividirlo en el cursor.');
      return;
    }
    const ok = store.splitClipAt(sel.clip.id, store.state.playheadBeat);
    if (!ok) onToast('Coloca el cursor dentro del clip seleccionado para dividirlo.');
    else onToast('Clip dividido en el cursor');
  });

  toolbarEl.querySelector('#btn-dup-clip').addEventListener('click', () => {
    const sel = store.getSelectedClip();
    if (!sel) return;
    store.duplicateClip(sel.clip.id);
    onToast('Clip duplicado');
  });

  toolbarEl.querySelector('#btn-del-clip').addEventListener('click', () => {
    const sel = store.getSelectedClip();
    if (!sel) return;
    store.deleteClip(sel.clip.id);
    onToast('Clip eliminado');
  });

  toolbarEl.querySelector('#snap-select').addEventListener('change', (e) => {
    store.state.snapDiv = Number(e.target.value);
  });

  toolbarEl.querySelector('#zoom-slider').addEventListener('input', (e) => {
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
    return store.state.totalBars * store.state.timeSigNum;
  }

  function beatToPx(beat) {
    return beat * store.state.zoomPxPerBeat;
  }

  function pxToBeat(px) {
    return Math.max(0, px / store.state.zoomPxPerBeat);
  }

  function renderRuler() {
    const pxBeat = store.state.zoomPxPerBeat;
    const num = store.state.timeSigNum;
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
              store.state.loopStartBeat = Math.max(0, Math.min(origEnd - num, Math.round((origStart + db) / num) * num));
            } else {
              store.state.loopEndBeat = Math.max(origStart + num, Math.round((origEnd + db) / num) * num);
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

    for (let bar = 0; bar < store.state.totalBars; bar++) {
      const x = beatToPx(bar * num);
      const tick = document.createElement('div');
      tick.className = 'tl-bar-mark';
      tick.style.left = `${x}px`;
      tick.innerHTML = `<span>${bar + 1}</span>`;
      rulerEl.appendChild(tick);

      for (let b = 1; b < num; b++) {
        const sub = document.createElement('div');
        sub.className = 'tl-beat-mark';
        sub.style.left = `${beatToPx(bar * num + b)}px`;
        rulerEl.appendChild(sub);
      }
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

      // Track Header
      const header = document.createElement('div');
      header.className = `tl-track-header ${isSelected ? 'selected' : ''}`;
      header.style.setProperty('--track-color', track.color);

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
          <input type="range" class="th-vol-slider" min="0" max="1" step="0.01" value="${track.volume}" title="Volumen de pista" />
        </div>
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
  }

  function renderTimeline() {
    renderRuler();
    renderVideoRow();
    renderTracks();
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
    renderVideoRow();
  });
  store.on('playhead', updatePlayheadPos);

  renderTimeline();
}
