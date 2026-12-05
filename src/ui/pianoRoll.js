import { store, nextId } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { SCALES, NOTE_NAMES, GM_DRUM_MAP, midiNoteName } from '../state/constants.js';

export function mountPianoRoll(container, { onToast }) {
  let prSnap = 4; // 1/16
  let pxPerBeat = 64;
  let rowHeight = 18;
  let selectedNoteId = null;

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

    // Rows from top to bottom
    const rows = isDrum
      ? [...GM_DRUM_MAP].reverse().map((d) => ({ pitch: d.note, label: `${d.note} · ${d.short}`, full: d.name, isBlack: false }))
      : Array.from({ length: 60 }, (_, idx) => {
          const pitch = 84 - idx; // C6 down to C#1
          const isBlk = [1, 3, 6, 8, 10].includes(pitch % 12);
          return { pitch, label: midiNoteName(pitch), full: midiNoteName(pitch), isBlack: isBlk };
        });

    rowHeight = isDrum ? 22 : 17;
    const gridW = Math.max(640, Math.ceil(clip.lengthBeats * pxPerBeat));
    const gridH = rows.length * rowHeight;

    container.innerHTML = `
      <div class="pr-toolbar">
        <div class="pr-tb-left">
          <span class="pr-clip-badge" style="border-left:3px solid ${track.color}">
            ${isDrum ? '🥁 Mapa de Batería GM' : '🎹 Piano Roll'} · <strong>${track.name}</strong> / ${clip.name}
          </span>
          <label class="tl-inline-label">
            Cuadrícula
            <select id="pr-snap" class="studio-select sm">
              <option value="1" ${prSnap === 1 ? 'selected' : ''}>1/4</option>
              <option value="2" ${prSnap === 2 ? 'selected' : ''}>1/8</option>
              <option value="4" ${prSnap === 4 ? 'selected' : ''}>1/16</option>
              <option value="8" ${prSnap === 8 ? 'selected' : ''}>1/32</option>
            </select>
          </label>
          <button id="pr-quantize" class="studio-btn sm accent" title="Ajustar inicio de notas a la cuadrícula">Cuantizar</button>
          ${!isDrum ? `
            <label class="tl-inline-label">
              Escala
              <select id="pr-scale-root" class="studio-select sm">
                ${NOTE_NAMES.map((n, i) => `<option value="${i}" ${store.state.pianoRollScaleRoot === i ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
              <select id="pr-scale-type" class="studio-select sm">
                ${Object.entries(SCALES).map(([k, v]) => `<option value="${k}" ${store.state.pianoRollScaleType === k ? 'selected' : ''}>${v.name}</option>`).join('')}
              </select>
            </label>
          ` : ''}
        </div>
        <div class="pr-tb-right">
          <span class="dk-card-hint">Clic: añadir · Arrastrar: mover/estirar · Doble clic o clic der.: borrar</span>
          <button id="pr-clear-notes" class="studio-btn sm danger">Limpiar notas</button>
        </div>
      </div>

      <div class="pr-body">
        <div class="pr-main-split">
          <div id="pr-keys-col" class="pr-keys-col ${isDrum ? 'drum-mode' : ''}">
            ${rows.map((r) => {
              const inScale = isInScale(r.pitch);
              return `<div class="pr-key-row ${r.isBlack ? 'black' : 'white'} ${!isDrum && inScale ? 'in-scale' : ''}" data-pitch="${r.pitch}" style="height:${rowHeight}px" title="${r.full}">${r.label}</div>`;
            }).join('')}
          </div>
          <div id="pr-grid-scroll" class="pr-grid-scroll">
            <canvas id="pr-grid-canvas" width="${gridW}" height="${gridH}" class="pr-grid-canvas"></canvas>
          </div>
        </div>
        <div class="pr-vel-split">
          <div class="pr-vel-label ${isDrum ? 'drum-mode' : ''}">VELOCIDAD</div>
          <div id="pr-vel-scroll" class="pr-vel-scroll">
            <canvas id="pr-vel-canvas" width="${gridW}" height="52" class="pr-vel-canvas"></canvas>
          </div>
        </div>
      </div>
    `;

    const keysCol = container.querySelector('#pr-keys-col');
    const gridScroll = container.querySelector('#pr-grid-scroll');
    const velScroll = container.querySelector('#pr-vel-scroll');
    const gridCanvas = container.querySelector('#pr-grid-canvas');
    const velCanvas = container.querySelector('#pr-vel-canvas');

    // Sync scroll
    gridScroll.addEventListener('scroll', () => {
      keysCol.scrollTop = gridScroll.scrollTop;
      velScroll.scrollLeft = gridScroll.scrollLeft;
    });
    velScroll.addEventListener('scroll', () => {
      gridScroll.scrollLeft = velScroll.scrollLeft;
    });

    // Center scroll vertically around C4 (pitch 60) or drums
    if (!isDrum) {
      const c4Idx = rows.findIndex((r) => r.pitch === 64);
      if (c4Idx > 0) gridScroll.scrollTop = Math.max(0, c4Idx * rowHeight - 80);
    }

    // Toolbar controls
    container.querySelector('#pr-snap')?.addEventListener('change', (e) => {
      prSnap = Number(e.target.value);
      drawAll();
    });

    container.querySelector('#pr-scale-root')?.addEventListener('change', (e) => {
      store.state.pianoRollScaleRoot = Number(e.target.value);
      render();
    });
    container.querySelector('#pr-scale-type')?.addEventListener('change', (e) => {
      store.state.pianoRollScaleType = e.target.value;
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

    // Click piano roll sidebar keys to audition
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

    function isInScale(pitch) {
      const sc = SCALES[store.state.pianoRollScaleType] || SCALES.chromatic;
      const rel = ((pitch - store.state.pianoRollScaleRoot) % 12 + 12) % 12;
      return sc.intervals.includes(rel);
    }

    function rowIndexOfPitch(pitch) {
      return rows.findIndex((r) => r.pitch === pitch);
    }

    function drawGrid() {
      const c = gridCanvas.getContext('2d');
      c.clearRect(0, 0, gridW, gridH);

      // Row backgrounds
      rows.forEach((r, idx) => {
        const y = idx * rowHeight;
        if (isDrum) {
          c.fillStyle = idx % 2 === 0 ? '#1b1b1b' : '#202020';
        } else {
          const inSc = isInScale(r.pitch);
          if (r.isBlack) c.fillStyle = inSc ? '#1c2128' : '#161616';
          else c.fillStyle = inSc ? '#222831' : '#1b1b1b';
        }
        c.fillRect(0, y, gridW, rowHeight);

        c.strokeStyle = 'rgba(255,255,255,0.045)';
        c.beginPath();
        c.moveTo(0, y + rowHeight - 0.5);
        c.lineTo(gridW, y + rowHeight - 0.5);
        c.stroke();
      });

      // Vertical beat/subdivision lines
      const stepBeats = 1 / prSnap;
      const totalSteps = Math.ceil(clip.lengthBeats * prSnap);
      const barBeats = store.state.timeSigNum;
      for (let s = 0; s <= totalSteps; s++) {
        const beat = s * stepBeats;
        const x = Math.round(beat * pxPerBeat) + 0.5;
        const isBar = Math.abs(beat % barBeats) < 1e-4;
        const isBeat = Math.abs(beat % 1) < 1e-4;
        c.strokeStyle = isBar ? 'rgba(255,255,255,0.22)' : isBeat ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.035)';
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, gridH);
        c.stroke();
      }

      // Draw notes
      for (const n of clip.notes) {
        const rIdx = rowIndexOfPitch(n.pitch);
        if (rIdx < 0) continue;
        const x = n.start * pxPerBeat;
        const y = rIdx * rowHeight + 1;
        const h = rowHeight - 2;
        const sel = n.id === selectedNoteId;
        const alpha = 0.5 + (n.velocity / 127) * 0.5;

        if (isDrum) {
          // Diamond drum hit marker
          const cx = x + 7;
          const cy = y + h / 2;
          const rad = Math.min(8, h / 2);
          c.fillStyle = sel ? '#5aaaf0' : track.color;
          c.globalAlpha = alpha;
          c.beginPath();
          c.moveTo(cx, cy - rad);
          c.lineTo(cx + rad, cy);
          c.lineTo(cx, cy + rad);
          c.lineTo(cx - rad, cy);
          c.closePath();
          c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = sel ? '#ffffff' : '#151515';
          c.lineWidth = 1.2;
          c.stroke();
        } else {
          const w = Math.max(8, n.duration * pxPerBeat - 1);
          c.fillStyle = sel ? '#5aaaf0' : track.color;
          c.globalAlpha = alpha;
          c.beginPath();
          c.roundRect(x, y, w, h, 3);
          c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = sel ? '#ffffff' : 'rgba(0,0,0,0.55)';
          c.lineWidth = 1;
          c.stroke();
          if (w > 26) {
            c.fillStyle = '#0f1114';
            c.font = '600 10px Inter, sans-serif';
            c.fillText(midiNoteName(n.pitch), x + 4, y + h - 4);
          }
        }
      }

      // Playhead inside clip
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
      c.fillStyle = '#181818';
      c.fillRect(0, 0, gridW, h);

      c.strokeStyle = 'rgba(255,255,255,0.06)';
      c.beginPath();
      c.moveTo(0, h / 2);
      c.lineTo(gridW, h / 2);
      c.stroke();

      for (const n of clip.notes) {
        const x = n.start * pxPerBeat;
        const barH = Math.max(4, (n.velocity / 127) * (h - 8));
        const sel = n.id === selectedNoteId;
        c.fillStyle = sel ? '#5aaaf0' : track.color;
        c.fillRect(x, h - barH, 7, barH);
        c.fillStyle = '#ededed';
        c.fillRect(x, h - barH, 7, 2);
      }
    }

    function drawAll() {
      drawGrid();
      drawVelocity();
    }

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
        selectedNoteId = hit.note.id;
        audioEngine.playNoteLive(track, hit.note.pitch, hit.note.velocity);
        setTimeout(() => audioEngine.stopNoteLive(track, hit.note.pitch), 180);

        const startX = x;
        const origStart = hit.note.start;
        const origDur = hit.note.duration;
        const origPitch = hit.note.pitch;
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
            const nextEnd = Math.round((mx / pxPerBeat) / step) * step;
            hit.note.duration = Math.max(step, nextEnd - hit.note.start);
          } else {
            const db = (mx - startX) / pxPerBeat;
            hit.note.start = Math.max(0, Math.min(clip.lengthBeats - step, Math.round((origStart + db) / step) * step));
            const rIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(my / rowHeight)));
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

      // Add new note on empty cell
      const rIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(y / rowHeight)));
      const pitch = rows[rIdx].pitch;
      const start = Math.max(0, Math.floor((x / pxPerBeat) / step) * step);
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
      store.emit('tracksChanged');
    });

    // Velocity lane interaction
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
    if (store.state.activeBottomTab === 'pianoroll') {
      const canvas = container.querySelector('#pr-grid-canvas');
      if (canvas) render();
    }
  });

  return { render };
}
