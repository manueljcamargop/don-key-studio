import { store, nextId } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { SCALES, NOTE_NAMES, GM_DRUM_MAP, midiNoteName } from '../state/constants.js';

const PR_ICONS = {
  pointer: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M3.5 2l9 6.5-4 .8 2.2 4.2-1.6.8-2.2-4.2-3.4 2.4V2z"/></svg>`,
  pencil: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13H3v-2l8.5-8.5z"/></svg>`,
  knife: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 2.5l-7 7-2 4 4-2 7-7-2-2z"/><path d="M3 13h10" stroke-dasharray="2 2"/></svg>`,
  lock: `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>`,
  snap: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 3v5.5a3.5 3.5 0 0 0 7 0V3M3.2 3h2.6M10.2 3h2.6"/></svg>`,
  trash: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4.5 4.5l.7 8.5a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.5"/></svg>`
};

export function mountPianoRoll(container, { onToast }) {
  let prSnap = 4; // 1/16
  let snapEnabled = true;
  let pxPerBeat = 68;
  let rowHeight = 16;
  let selectedNoteId = null;
  let activeTool = 'pencil'; // MorningDAW defaults to Pencil
  let scaleLock = false;
  let activeDrawAll = null;

  function getContextClip() {
    const sel = store.getSelectedClip();
    if (sel && sel.track.type === 'midi') return sel;
    const tr = store.getSelectedTrack();
    if (tr && tr.type === 'midi' && tr.clips[0]) {
      return { track: tr, clip: tr.clips[0] };
    }
    const firstMidi = store.state.tracks.find((t) => t.type === 'midi' && t.clips.length);
    return firstMidi ? { track: firstMidi, clip: firstMidi.clips[0] } : null;
  }

  function render() {
    activeDrawAll = null;
    const ctx = getContextClip();
    if (!ctx) {
      container.innerHTML = `
        <div class="empty-panel">
          <p>Selecciona o crea un clip MIDI para editarlo en el Piano Roll.</p>
          <button id="pr-create-clip" class="studio-btn accent">+ Crear clip MIDI</button>
        </div>
      `;
      container.querySelector('#pr-create-clip')?.addEventListener('click', () => {
        let tr = store.getSelectedTrack();
        if (!tr || tr.type !== 'midi') tr = store.addTrack('midi', { soundIndex: 0 });
        else store.addMidiClip(tr.id, 0, 8);
        render();
      });
      return;
    }

    const { track, clip } = ctx;
    const sound = store.getSound(track.soundIndex);
    const isDrum = sound?.bank === 128;

    const rows = isDrum
      ? [...GM_DRUM_MAP].reverse().map((d) => ({ pitch: d.note, label: `${d.note} · ${d.short}`, full: d.name, isBlack: false }))
      : Array.from({ length: 60 }, (_, idx) => {
          const pitch = 84 - idx; // C6 down to C#1
          const isBlk = [1, 3, 6, 8, 10].includes(pitch % 12);
          return { pitch, label: midiNoteName(pitch), full: midiNoteName(pitch), isBlack: isBlk };
        });

    rowHeight = isDrum ? 21 : 16;
    const gridW = Math.max(680, Math.ceil(clip.lengthBeats * pxPerBeat));
    const gridH = rows.length * rowHeight;

    function isInScale(pitch) {
      const sc = SCALES[store.state.pianoRollScaleType] || SCALES.chromatic;
      const rel = ((pitch - store.state.pianoRollScaleRoot) % 12 + 12) % 12;
      return sc.intervals.includes(rel);
    }

    function nearestScaleRow(rowIdx) {
      if (isDrum || !scaleLock) return rowIdx;
      for (let d = 0; d < rows.length; d++) {
        if (rowIdx - d >= 0 && isInScale(rows[rowIdx - d].pitch)) return rowIdx - d;
        if (rowIdx + d < rows.length && isInScale(rows[rowIdx + d].pitch)) return rowIdx + d;
      }
      return rowIdx;
    }

    container.innerHTML = `
      <div class="pr-toolbar">
        <div class="pr-tb-left">
          <span class="pr-clip-badge" style="border-left:3px solid ${track.color}">
            ${isDrum ? 'Batería' : 'Piano'} · <strong>${track.name}</strong> / ${clip.name}
          </span>
          <div class="tb-md-group" role="group" aria-label="Herramientas Piano Roll">
            <button type="button" class="tl-md-btn ${activeTool === 'pointer' ? 'active' : ''}" data-pr-tool="pointer" title="Puntero (seleccionar/mover)">${PR_ICONS.pointer}</button>
            <button type="button" class="tl-md-btn ${activeTool === 'pencil' ? 'active' : ''}" data-pr-tool="pencil" title="Lápiz (dibujar notas)">${PR_ICONS.pencil}</button>
            <button type="button" class="tl-md-btn ${activeTool === 'knife' ? 'active' : ''}" data-pr-tool="knife" title="Cuchilla (dividir nota)">${PR_ICONS.knife}</button>
          </div>
          <button type="button" id="pr-snap-toggle" class="tl-md-snap-badge ${snapEnabled ? 'active' : ''}" title="Snap a cuadrícula">${PR_ICONS.snap}</button>
          <select id="pr-snap" class="tl-md-select" title="Subdivisión">
            <option value="4" ${prSnap === 4 ? 'selected' : ''}>Inteligente</option>
            <option value="1" ${prSnap === 1 ? 'selected' : ''}>1/4</option>
            <option value="2" ${prSnap === 2 ? 'selected' : ''}>1/8</option>
            <option value="4">1/16</option>
            <option value="8" ${prSnap === 8 ? 'selected' : ''}>1/32</option>
          </select>
          <button type="button" id="pr-quantize" class="tl-md-pill" title="Cuantizar notas a la cuadrícula (Q)">Q</button>
          ${!isDrum ? `
            <div class="pr-scale-group">
              <button type="button" id="pr-scale-lock" class="tl-md-btn ${scaleLock ? 'active' : ''}" title="Bloquear notas a la escala (Scale Lock)">${PR_ICONS.lock}</button>
              <select id="pr-scale-root" class="tl-md-select" title="Tónica">
                ${NOTE_NAMES.map((n, i) => `<option value="${i}" ${store.state.pianoRollScaleRoot === i ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
              <select id="pr-scale-type" class="tl-md-select" title="Escala">
                ${Object.entries(SCALES).map(([k, v]) => `<option value="${k}" ${store.state.pianoRollScaleType === k ? 'selected' : ''}>${v.name}</option>`).join('')}
              </select>
            </div>
          ` : ''}
        </div>
        <div class="pr-tb-right">
          <span id="pr-note-count" class="dk-card-hint">${clip.notes.length} notas</span>
          <input id="pr-zoom" type="range" min="36" max="130" value="${pxPerBeat}" class="studio-range tl-md-zoom" title="Zoom horizontal" />
          <button type="button" id="pr-clear-notes" class="tl-md-btn danger" title="Limpiar todas las notas">${PR_ICONS.trash}</button>
        </div>
      </div>

      <div class="pr-body">
        <div class="pr-ruler-row">
          <div class="pr-ruler-corner ${isDrum ? 'drum-mode' : ''}">${isDrum ? 'DRUM' : 'NOTA'}</div>
          <div id="pr-ruler-scroll" class="pr-ruler-scroll">
            <canvas id="pr-ruler-canvas" width="${gridW}" height="20" class="pr-ruler-canvas"></canvas>
          </div>
        </div>
        <div class="pr-main-split">
          <div id="pr-keys-col" class="pr-keys-col ${isDrum ? 'drum-mode' : ''}">
            ${rows.map((r) => {
              const inScale = isInScale(r.pitch);
              const isC = !isDrum && r.pitch % 12 === 0;
              return `<div class="pr-key-row ${r.isBlack ? 'black' : 'white'} ${isC ? 'c-note' : ''} ${!isDrum && inScale ? 'in-scale' : ''}" data-pitch="${r.pitch}" style="height:${rowHeight}px" title="${r.full}"><span>${isDrum || isC ? r.label : ''}</span></div>`;
            }).join('')}
          </div>
          <div id="pr-grid-scroll" class="pr-grid-scroll">
            <canvas id="pr-grid-canvas" width="${gridW}" height="${gridH}" class="pr-grid-canvas"></canvas>
          </div>
        </div>
        <div class="pr-vel-split">
          <div class="pr-vel-label ${isDrum ? 'drum-mode' : ''}">VEL</div>
          <div id="pr-vel-scroll" class="pr-vel-scroll">
            <canvas id="pr-vel-canvas" width="${gridW}" height="48" class="pr-vel-canvas"></canvas>
          </div>
        </div>
      </div>
    `;

    const keysCol = container.querySelector('#pr-keys-col');
    const rulerScroll = container.querySelector('#pr-ruler-scroll');
    const gridScroll = container.querySelector('#pr-grid-scroll');
    const velScroll = container.querySelector('#pr-vel-scroll');
    const rulerCanvas = container.querySelector('#pr-ruler-canvas');
    const gridCanvas = container.querySelector('#pr-grid-canvas');
    const velCanvas = container.querySelector('#pr-vel-canvas');

    gridScroll.addEventListener('scroll', () => {
      keysCol.scrollTop = gridScroll.scrollTop;
      velScroll.scrollLeft = gridScroll.scrollLeft;
      rulerScroll.scrollLeft = gridScroll.scrollLeft;
    });
    velScroll.addEventListener('scroll', () => {
      gridScroll.scrollLeft = velScroll.scrollLeft;
      rulerScroll.scrollLeft = velScroll.scrollLeft;
    });

    if (!isDrum) {
      const c4Idx = rows.findIndex((r) => r.pitch === 64);
      if (c4Idx > 0) gridScroll.scrollTop = Math.max(0, c4Idx * rowHeight - 70);
    }

    container.querySelectorAll('[data-pr-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTool = btn.dataset.prTool;
        container.querySelectorAll('[data-pr-tool]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    container.querySelector('#pr-snap-toggle')?.addEventListener('click', (e) => {
      snapEnabled = !snapEnabled;
      e.currentTarget.classList.toggle('active', snapEnabled);
    });

    container.querySelector('#pr-snap')?.addEventListener('change', (e) => {
      prSnap = Number(e.target.value);
      drawAll();
    });

    container.querySelector('#pr-scale-lock')?.addEventListener('click', (e) => {
      scaleLock = !scaleLock;
      e.currentTarget.classList.toggle('active', scaleLock);
      onToast(scaleLock ? 'Bloqueo de escala activado' : 'Bloqueo de escala desactivado');
    });

    container.querySelector('#pr-scale-root')?.addEventListener('change', (e) => {
      store.state.pianoRollScaleRoot = Number(e.target.value);
      render();
    });

    container.querySelector('#pr-scale-type')?.addEventListener('change', (e) => {
      store.state.pianoRollScaleType = e.target.value;
      render();
    });

    container.querySelector('#pr-zoom')?.addEventListener('input', (e) => {
      pxPerBeat = Number(e.target.value);
      render();
    });

    container.querySelector('#pr-quantize')?.addEventListener('click', () => {
      store.pushSnapshot();
      const step = 1 / prSnap;
      for (const n of clip.notes) {
        n.start = Math.max(0, Math.round(n.start / step) * step);
        if (!isDrum) n.duration = Math.max(step, Math.round(n.duration / step) * step);
      }
      drawAll();
      store.emit('tracksChanged');
      onToast(`Notas cuantizadas a 1/${prSnap * 4}`);
    });

    container.querySelector('#pr-clear-notes')?.addEventListener('click', () => {
      store.pushSnapshot();
      clip.notes = [];
      drawAll();
      store.emit('tracksChanged');
    });

    keysCol.addEventListener('pointerdown', (e) => {
      const row = e.target.closest('.pr-key-row');
      if (!row) return;
      const pitch = Number(row.dataset.pitch);
      audioEngine.playNoteLive(track, pitch, 100);
      const up = () => {
        audioEngine.stopNoteLive(track, pitch);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointerup', up);
    });

    function rowIndexOfPitch(pitch) {
      return rows.findIndex((r) => r.pitch === pitch);
    }

    function snapBeatVal(rawBeat) {
      if (!snapEnabled) return Math.max(0, rawBeat);
      const step = 1 / prSnap;
      return Math.max(0, Math.round(rawBeat / step) * step);
    }

    function drawRuler() {
      const c = rulerCanvas.getContext('2d');
      const h = rulerCanvas.height;
      c.clearRect(0, 0, gridW, h);
      c.fillStyle = '#1b1c20';
      c.fillRect(0, 0, gridW, h);

      const barBeats = store.state.timeSigNum || 4;
      const totalBeats = Math.ceil(clip.lengthBeats);
      c.font = '600 10px "JetBrains Mono", monospace';
      for (let b = 0; b <= totalBeats; b++) {
        const x = Math.round(b * pxPerBeat) + 0.5;
        const isBar = b % barBeats === 0;
        c.strokeStyle = isBar ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)';
        c.beginPath();
        c.moveTo(x, isBar ? 3 : 11);
        c.lineTo(x, h);
        c.stroke();
        if (isBar) {
          c.fillStyle = '#d2d2d2';
          c.fillText(String(Math.floor(b / barBeats) + 1), x + 4, 13);
        }
      }

      const relPlay = store.state.playheadBeat - clip.startBeat;
      if (relPlay >= 0 && relPlay <= clip.lengthBeats) {
        const px = relPlay * pxPerBeat;
        c.fillStyle = '#5aaaf0';
        c.beginPath();
        c.moveTo(px - 4, 0);
        c.lineTo(px + 4, 0);
        c.lineTo(px, 7);
        c.closePath();
        c.fill();
      }
    }

    function drawGrid() {
      const c = gridCanvas.getContext('2d');
      c.clearRect(0, 0, gridW, gridH);

      rows.forEach((r, idx) => {
        const y = idx * rowHeight;
        if (isDrum) {
          c.fillStyle = idx % 2 === 0 ? '#18191d' : '#1d1e23';
        } else {
          const inSc = isInScale(r.pitch);
          if (r.isBlack) c.fillStyle = inSc ? '#191d24' : '#141518';
          else c.fillStyle = inSc ? '#1f252e' : '#191a1e';
        }
        c.fillRect(0, y, gridW, rowHeight);

        c.strokeStyle = r.pitch % 12 === 0 && !isDrum
          ? 'rgba(255,255,255,0.09)'
          : 'rgba(255,255,255,0.035)';
        c.beginPath();
        c.moveTo(0, y + rowHeight - 0.5);
        c.lineTo(gridW, y + rowHeight - 0.5);
        c.stroke();
      });

      const stepBeats = 1 / prSnap;
      const totalSteps = Math.ceil(clip.lengthBeats * prSnap);
      const barBeats = store.state.timeSigNum || 4;
      for (let s = 0; s <= totalSteps; s++) {
        const beat = s * stepBeats;
        const x = Math.round(beat * pxPerBeat) + 0.5;
        const isBar = Math.abs(beat % barBeats) < 1e-4;
        const isBeat = Math.abs(beat % 1) < 1e-4;
        c.strokeStyle = isBar ? 'rgba(255,255,255,0.22)' : isBeat ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.03)';
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, gridH);
        c.stroke();
      }

      for (const n of clip.notes) {
        const rIdx = rowIndexOfPitch(n.pitch);
        if (rIdx < 0) continue;
        const x = n.start * pxPerBeat;
        const y = rIdx * rowHeight + 1;
        const h = rowHeight - 2;
        const sel = n.id === selectedNoteId;
        const alpha = 0.55 + (n.velocity / 127) * 0.45;

        if (isDrum) {
          const cx = x + 7;
          const cy = y + h / 2;
          const rad = Math.min(7.5, h / 2);
          c.fillStyle = sel ? '#7ee8d9' : track.color;
          c.globalAlpha = alpha;
          c.beginPath();
          c.moveTo(cx, cy - rad);
          c.lineTo(cx + rad, cy);
          c.lineTo(cx, cy + rad);
          c.lineTo(cx - rad, cy);
          c.closePath();
          c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = sel ? '#ffffff' : '#121316';
          c.lineWidth = 1.2;
          c.stroke();
        } else {
          const w = Math.max(8, n.duration * pxPerBeat - 1);
          c.fillStyle = sel ? '#7ee8d9' : track.color;
          c.globalAlpha = alpha;
          c.beginPath();
          c.roundRect(x, y, w, h, 3);
          c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = sel ? '#ffffff' : 'rgba(0,0,0,0.6)';
          c.lineWidth = 1;
          c.stroke();
          if (w > 24) {
            c.fillStyle = '#0e1013';
            c.font = '600 9.5px Inter, sans-serif';
            c.fillText(midiNoteName(n.pitch), x + 4, y + h - 3.5);
          }
        }
      }

      const relPlay = store.state.playheadBeat - clip.startBeat;
      if (relPlay >= 0 && relPlay <= clip.lengthBeats) {
        const px = relPlay * pxPerBeat;
        c.strokeStyle = '#5aaaf0';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(px, 0);
        c.lineTo(px, gridH);
        c.stroke();
      }
    }

    function drawVelocity() {
      const c = velCanvas.getContext('2d');
      const h = velCanvas.height;
      c.clearRect(0, 0, gridW, h);
      c.fillStyle = '#151619';
      c.fillRect(0, 0, gridW, h);

      c.strokeStyle = 'rgba(255,255,255,0.06)';
      c.beginPath();
      c.moveTo(0, h / 2);
      c.lineTo(gridW, h / 2);
      c.stroke();

      for (const n of clip.notes) {
        const x = n.start * pxPerBeat + 3;
        const barH = Math.max(4, (n.velocity / 127) * (h - 9));
        const sel = n.id === selectedNoteId;
        c.strokeStyle = sel ? '#7ee8d9' : track.color;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x, h - barH);
        c.stroke();

        c.fillStyle = sel ? '#ffffff' : '#2bb5a3';
        c.beginPath();
        c.arc(x, h - barH, 3, 0, Math.PI * 2);
        c.fill();
      }
    }

    function drawAll() {
      drawRuler();
      drawGrid();
      drawVelocity();
      const cntEl = container.querySelector('#pr-note-count');
      if (cntEl) cntEl.textContent = `${clip.notes.length} notas`;
    }
    activeDrawAll = drawAll;

    function hitNote(x, y) {
      for (let i = clip.notes.length - 1; i >= 0; i--) {
        const n = clip.notes[i];
        const rIdx = rowIndexOfPitch(n.pitch);
        if (rIdx < 0) continue;
        const ny = rIdx * rowHeight;
        const nx = n.start * pxPerBeat;
        const nw = isDrum ? 16 : Math.max(8, n.duration * pxPerBeat);
        if (x >= nx - 2 && x <= nx + nw + 4 && y >= ny && y <= ny + rowHeight) {
          const isResize = !isDrum && x >= nx + nw - 7;
          return { note: n, isResize };
        }
      }
      return null;
    }

    gridCanvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const rect = gridCanvas.getBoundingClientRect();
      const hit = hitNote(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) {
        store.pushSnapshot();
        clip.notes = clip.notes.filter((x) => x.id !== hit.note.id);
        drawAll();
        store.emit('tracksChanged');
      }
    });

    gridCanvas.addEventListener('dblclick', (e) => {
      const rect = gridCanvas.getBoundingClientRect();
      const hit = hitNote(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) {
        store.pushSnapshot();
        clip.notes = clip.notes.filter((x) => x.id !== hit.note.id);
        drawAll();
        store.emit('tracksChanged');
      }
    });

    gridCanvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      const rect = gridCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const step = 1 / prSnap;
      const hit = hitNote(x, y);

      if (hit) {
        if (activeTool === 'knife' && !isDrum) {
          const splitAt = snapBeatVal(x / pxPerBeat);
          if (splitAt > hit.note.start + 0.05 && splitAt < hit.note.start + hit.note.duration - 0.05) {
            store.pushSnapshot();
            const origDur = hit.note.duration;
            hit.note.duration = splitAt - hit.note.start;
            clip.notes.push({
              id: nextId('n'),
              pitch: hit.note.pitch,
              start: splitAt,
              duration: origDur - hit.note.duration,
              velocity: hit.note.velocity
            });
            drawAll();
            store.emit('tracksChanged');
          }
          return;
        }

        selectedNoteId = hit.note.id;
        audioEngine.playNoteLive(track, hit.note.pitch, hit.note.velocity);
        setTimeout(() => audioEngine.stopNoteLive(track, hit.note.pitch), 180);

        const startX = x;
        const origStart = hit.note.start;
        let changed = false;

        const onMove = (ev) => {
          const mx = ev.clientX - rect.left;
          const my = ev.clientY - rect.top;
          if (!changed && (Math.abs(mx - startX) > 3 || Math.abs(my - y) > 3)) {
            store.pushSnapshot();
            changed = true;
          }
          if (!changed) return;
          if (hit.isResize) {
            const nextEnd = snapBeatVal(mx / pxPerBeat);
            hit.note.duration = Math.max(step, nextEnd - hit.note.start);
          } else {
            const db = (mx - startX) / pxPerBeat;
            hit.note.start = Math.max(0, Math.min(clip.lengthBeats - step, snapBeatVal(origStart + db)));
            const rawIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(my / rowHeight)));
            const rIdx = nearestScaleRow(rawIdx);
            const newPitch = rows[rIdx].pitch;
            if (newPitch !== hit.note.pitch) {
              hit.note.pitch = newPitch;
              audioEngine.playNoteLive(track, newPitch, hit.note.velocity);
              setTimeout(() => audioEngine.stopNoteLive(track, newPitch), 140);
            }
          }
          drawAll();
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (changed) store.emit('tracksChanged');
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        drawAll();
        return;
      }

      if (activeTool !== 'pencil') {
        selectedNoteId = null;
        drawAll();
        return;
      }

      const rawIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(y / rowHeight)));
      const rIdx = nearestScaleRow(rawIdx);
      const pitch = rows[rIdx].pitch;
      const start = snapEnabled
        ? Math.max(0, Math.floor((x / pxPerBeat) / step) * step)
        : Math.max(0, x / pxPerBeat);
      store.pushSnapshot();
      const newNote = {
        id: nextId('n'),
        pitch,
        start,
        duration: isDrum ? 0.25 : step,
        velocity: 96
      };
      clip.notes.push(newNote);
      selectedNoteId = newNote.id;
      audioEngine.playNoteLive(track, pitch, 96);
      setTimeout(() => audioEngine.stopNoteLive(track, pitch), 200);
      drawAll();

      if (!isDrum) {
        const onDrawMove = (ev) => {
          const mx = ev.clientX - rect.left;
          const endBeat = snapBeatVal(mx / pxPerBeat);
          newNote.duration = Math.max(step, endBeat - start);
          drawAll();
        };
        const onDrawUp = () => {
          window.removeEventListener('pointermove', onDrawMove);
          window.removeEventListener('pointerup', onDrawUp);
          store.emit('tracksChanged');
        };
        window.addEventListener('pointermove', onDrawMove);
        window.addEventListener('pointerup', onDrawUp);
      } else {
        store.emit('tracksChanged');
      }
    });

    const editVelocity = (e) => {
      const rect = velCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const vel = Math.max(1, Math.min(127, Math.round((1 - y / velCanvas.height) * 127)));
      for (const n of clip.notes) {
        const nx = n.start * pxPerBeat;
        if (Math.abs(x - (nx + 3)) <= 10) {
          n.velocity = vel;
          selectedNoteId = n.id;
        }
      }
      drawAll();
    };

    velCanvas.addEventListener('pointerdown', (e) => {
      store.pushSnapshot();
      editVelocity(e);
      const onMove = (ev) => editVelocity(ev);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        store.emit('tracksChanged');
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    drawAll();
  }

  store.on('selectionChanged', () => {
    if (store.state.activeBottomTab === 'pianoroll') render();
  });
  store.on('trackUpdated', () => {
    if (store.state.activeBottomTab === 'pianoroll') render();
  });
  store.on('playhead', () => {
    if (store.state.activeBottomTab === 'pianoroll' && activeDrawAll) {
      activeDrawAll();
    }
  });

  return { render };
}
