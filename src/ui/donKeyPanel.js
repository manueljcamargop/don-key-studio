import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { createKnob } from './knob.js';
import { INSTRUMENT_ENGINES, midiNoteName } from '../state/constants.js';

const KEY_LABELS_WHITE = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';'];
const KEY_LABELS_BLACK = { 1: 'W', 3: 'E', 6: 'T', 8: 'Y', 10: 'U', 13: 'O', 15: 'P' };

export function mountDonKeyPanel(container, { onToast }) {
  let activeNotes = new Set();
  let searchQuery = '';

  function getActiveMidiTrack() {
    const sel = store.getSelectedTrack();
    if (sel && sel.type === 'midi') return sel;
    return store.state.tracks.find((t) => t.type === 'midi') || null;
  }

  function render() {
    const track = getActiveMidiTrack();
    if (!track) {
      container.innerHTML = `
        <div class="empty-panel">
          <p>No hay pistas MIDI activas. Crea una pista MIDI en la línea de tiempo para usar Don-Key GM.</p>
          <button id="dk-create-midi" class="studio-btn accent">+ Crear pista MIDI</button>
        </div>
      `;
      container.querySelector('#dk-create-midi')?.addEventListener('click', () => {
        store.addTrack('midi', { soundIndex: 0 });
        audioEngine.syncTracksGraph();
      });
      return;
    }

    const catalog = store.catalog;
    const sound = store.getSound(track.soundIndex);
    const sfStatus = track.customSoundfontName
      ? 'custom'
      : audioEngine.sf3.getFileStatus(sound.file);

    const statusText = track.engine === 'mj-synth'
      ? 'Slot modular activo (Web Audio sustractivo)'
      : sfStatus === 'ready'
        ? `SF3 cargado · ${sound.file}`
        : sfStatus === 'loading'
          ? `Cargando ${sound.file}… (respaldo Web Audio activo)`
          : sfStatus === 'custom'
            ? `SoundFont propio · ${track.customSoundfontName}`
            : `Listo bajo demanda · ${sound.file} (respaldo Web Audio inmediato)`;

    const statusClass = track.engine === 'mj-synth'
      ? 'warn'
      : sfStatus === 'ready' || sfStatus === 'custom'
        ? 'ok'
        : sfStatus === 'loading'
          ? 'loading'
          : '';

    const families = catalog?.families || [];
    const curFamily = families[sound.familyIndex] || families[0];

    // Search results across all 136 sounds
    const q = searchQuery.trim().toLowerCase();
    const matches = q
      ? store.flatSounds.filter(
          (s) => s.name.toLowerCase().includes(q) || s.familyName.toLowerCase().includes(q) || String(s.program + 1) === q
        ).slice(0, 12)
      : [];

    container.innerHTML = `
      <div class="dk-instrument-grid">
        <div class="dk-card dk-sound-card">
          <div class="dk-card-header">
            <div class="dk-card-title-group">
              <img src="./assets/don-key-icon-256.png" alt="" width="20" height="20" class="dk-mini-icon" />
              <span class="dk-card-title">INSTRUMENTO · ${track.name.toUpperCase()}</span>
            </div>
            <div class="dk-engine-switch">
              <label class="dk-inline-lbl">Motor:</label>
              <select id="dk-engine-select" class="studio-select sm">
                ${INSTRUMENT_ENGINES.map((e) => `<option value="${e.id}" ${track.engine === e.id ? 'selected' : ''}>${e.name}</option>`).join('')}
              </select>
            </div>
          </div>

          ${track.engine === 'mj-synth' ? `
            <div class="dk-mjsynth-slot">
              <div class="dk-slot-badge">SLOT MODULAR · MJ-SYNTH</div>
              <p class="dk-slot-desc">
                <code>manueljcamargop/MJ-Synth</code> es un repositorio privado no adjunto a este Proyecto.
                Este slot modular deja la arquitectura lista para conectarlo por pista sin cambios en el DAW.
                Mientras tanto, puedes tocar con el sintetizador sustractivo Web Audio integrado:
              </p>
              <div id="dk-mjsynth-knobs" class="dk-knobs-row"></div>
            </div>
          ` : `
            <div class="dk-gm-controls">
              <div class="dk-select-row">
                <div class="dk-field">
                  <label for="dk-family-select">FAMILIA (17)</label>
                  <select id="dk-family-select" class="studio-select">
                    ${families.map((f, idx) => `<option value="${idx}" ${idx === sound.familyIndex ? 'selected' : ''}>${f.name} (${f.sounds.length})</option>`).join('')}
                  </select>
                </div>

                <div class="dk-field grow">
                  <label for="dk-sound-select">SONIDO (136 .SF3)</label>
                  <div class="dk-sound-nav">
                    <button id="dk-prev-sound" class="icon-btn sm" title="Sonido anterior">‹</button>
                    <select id="dk-sound-select" class="studio-select">
                      ${(curFamily?.sounds || []).map((s) => {
                        const flat = store.flatSounds.find((x) => x.file === s.file);
                        const idx = flat ? flat.index : 0;
                        return `<option value="${idx}" ${idx === track.soundIndex ? 'selected' : ''}>${String(s.program + 1).padStart(3, '0')} · ${s.name}</option>`;
                      }).join('')}
                    </select>
                    <button id="dk-next-sound" class="icon-btn sm" title="Sonido siguiente">›</button>
                  </div>
                </div>
              </div>

              <div class="dk-search-row">
                <div class="dk-search-wrap">
                  <input id="dk-search-input" type="search" class="studio-input" placeholder="Buscar entre los 136 sonidos GM/GS (ej. Piano, Strings, 808, Sax)…" value="${searchQuery.replace(/"/g, '&quot;')}" />
                  ${matches.length ? `
                    <div class="dk-search-results">
                      ${matches.map((m) => `
                        <button type="button" class="dk-search-item" data-idx="${m.index}">
                          <span class="dk-si-name">${m.name}</span>
                          <span class="dk-si-fam">${m.familyName} · #${m.program + 1}</span>
                        </button>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>

                <button id="dk-load-sf" class="studio-btn sm" title="Cargar SoundFont propio (.sf2 / .sf3)">+ .sf2/.sf3</button>
                ${track.customSoundfontName ? `<button id="dk-clear-sf" class="studio-btn sm danger" title="Volver al catálogo Don-Key GM">Restaurar GM</button>` : ''}
                <input id="dk-sf-input" type="file" accept=".sf2,.sf3" hidden />
              </div>

              <div class="dk-display-bar">
                <div class="dk-display-main">
                  <span class="dk-prog-pill">${sound.bank === 128 ? 'KIT GS' : `GM #${String(sound.program + 1).padStart(3, '0')}`}</span>
                  <strong class="dk-display-name">${track.customSoundfontName || sound.name}</strong>
                  <span class="dk-display-fam">${track.customSoundfontName ? 'SoundFont personalizado' : sound.familyName}</span>
                </div>
                <span class="status-pill ${statusClass}" id="dk-sf-status">${statusText}</span>
              </div>
            </div>
          `}
        </div>

        <div class="dk-card dk-params-card">
          <div class="dk-card-header">
            <span class="dk-card-title">AJUSTES DEL CANAL</span>
            <span class="dk-card-hint">Doble clic = defecto · Shift = fino</span>
          </div>
          <div id="dk-knobs-host" class="dk-knobs-row"></div>
          <div class="dk-kbd-hint-bar">
            <span>Teclado PC: <b>A–L</b> blancas · <b>W–P</b> negras · <b>Z / X</b> octava (<b>C${store.state.octaveOffset}</b>)</span>
            <div class="dk-oct-btns">
              <button id="dk-oct-down" class="studio-btn xs" title="Bajar octava (Z)">Z −</button>
              <button id="dk-oct-up" class="studio-btn xs" title="Subir octava (X)">X +</button>
            </div>
          </div>
        </div>
      </div>

      <div class="dk-keyboard-card">
        <div id="dk-piano-keys" class="dk-piano-keys" aria-label="Teclado interactivo Don-Key"></div>
      </div>
    `;

    // Wire Engine selector
    container.querySelector('#dk-engine-select')?.addEventListener('change', (e) => {
      store.updateTrack(track.id, { engine: e.target.value });
      if (e.target.value === 'don-key-gm') {
        audioEngine.preloadTrackSound(track);
      }
      render();
    });

    // Wire MJ-Synth slot preview knobs if selected
    if (track.engine === 'mj-synth') {
      const slotKnobs = container.querySelector('#dk-mjsynth-knobs');
      const mjs = audioEngine.registry.mjSynthSlot;
      slotKnobs.appendChild(createKnob({
        label: 'CORTE', min: 180, max: 10000, value: mjs.params.cutoff, defaultValue: 2400, scale: 'log',
        format: (v) => `${Math.round(v)} Hz`,
        onChange: (v) => { mjs.params.cutoff = v; }
      }).el);
      slotKnobs.appendChild(createKnob({
        label: 'RESONANCIA', min: 0.5, max: 16, value: mjs.params.resonance, defaultValue: 3.2,
        format: (v) => v.toFixed(1),
        onChange: (v) => { mjs.params.resonance = v; }
      }).el);
      slotKnobs.appendChild(createKnob({
        label: 'ATAQUE', min: 0.005, max: 0.8, value: mjs.params.attack, defaultValue: 0.015, scale: 'log',
        format: (v) => `${Math.round(v * 1000)} ms`,
        onChange: (v) => { mjs.params.attack = v; }
      }).el);
      slotKnobs.appendChild(createKnob({
        label: 'RELEASE', min: 0.03, max: 2.0, value: mjs.params.release, defaultValue: 0.35, scale: 'log',
        format: (v) => `${v.toFixed(2)} s`,
        onChange: (v) => { mjs.params.release = v; }
      }).el);
    } else {
      // Wire Don-Key GM Family / Sound / Prev / Next / Search / Custom SF
      const selectSoundByIndex = async (idx) => {
        const count = store.flatSounds.length || 136;
        const wrapped = ((idx % count) + count) % count;
        const nextSound = store.getSound(wrapped);
        audioEngine.sf3.clearCustomSoundFont(track.id);
        const nextCh = nextSound.bank === 128 ? 9 : (track.midiChannel === 9 ? store.allocateMidiChannel(false) : track.midiChannel);
        store.updateTrack(track.id, {
          soundIndex: wrapped,
          customSoundfontName: null,
          midiChannel: nextCh
        });
        audioEngine.syncTracksGraph();
        audioEngine.preloadTrackSound(track);
        render();
      };

      container.querySelector('#dk-family-select')?.addEventListener('change', (e) => {
        const famIdx = Number(e.target.value);
        const fam = families[famIdx];
        if (!fam?.sounds?.length) return;
        const first = store.flatSounds.find((x) => x.file === fam.sounds[0].file);
        if (first) selectSoundByIndex(first.index);
      });

      container.querySelector('#dk-sound-select')?.addEventListener('change', (e) => {
        selectSoundByIndex(Number(e.target.value));
      });

      container.querySelector('#dk-prev-sound')?.addEventListener('click', () => {
        selectSoundByIndex(track.soundIndex - 1);
      });
      container.querySelector('#dk-next-sound')?.addEventListener('click', () => {
        selectSoundByIndex(track.soundIndex + 1);
      });

      const searchEl = container.querySelector('#dk-search-input');
      searchEl?.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        const selStart = searchEl.selectionStart;
        render();
        const fresh = container.querySelector('#dk-search-input');
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(selStart, selStart);
        }
      });

      container.querySelectorAll('.dk-search-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          searchQuery = '';
          selectSoundByIndex(Number(btn.dataset.idx));
        });
      });

      const sfInput = container.querySelector('#dk-sf-input');
      container.querySelector('#dk-load-sf')?.addEventListener('click', () => sfInput?.click());
      sfInput?.addEventListener('change', async () => {
        const file = sfInput.files?.[0];
        sfInput.value = '';
        if (!file) return;
        try {
          await audioEngine.ensureContext();
          const meta = await audioEngine.sf3.loadCustomSoundFont(track.id, track.midiChannel, file);
          store.updateTrack(track.id, { customSoundfontName: meta.name });
          onToast(`SoundFont propio "${file.name}" cargado en ${track.name}`);
          render();
        } catch (err) {
          onToast(err.message || 'No se pudo cargar el SoundFont', 'error');
        }
      });

      container.querySelector('#dk-clear-sf')?.addEventListener('click', () => {
        audioEngine.sf3.clearCustomSoundFont(track.id);
        store.updateTrack(track.id, { customSoundfontName: null });
        audioEngine.preloadTrackSound(track);
        render();
      });
    }

    // 4 Channel Knobs: Volumen, Reverb, Transponer, Panorama
    const knobsHost = container.querySelector('#dk-knobs-host');
    knobsHost.appendChild(createKnob({
      label: 'VOLUMEN',
      min: 0, max: 1, value: track.volume, defaultValue: 0.85,
      format: (v) => `${Math.round(v * 100)} %`,
      onChange: (v) => {
        store.updateTrack(track.id, { volume: v });
        audioEngine.syncTracksGraph();
      }
    }).el);

    knobsHost.appendChild(createKnob({
      label: 'REVERB',
      min: 0, max: 1, value: track.reverbSend, defaultValue: 0.22,
      format: (v) => `${Math.round(v * 100)} %`,
      onChange: (v) => {
        store.updateTrack(track.id, { reverbSend: v });
        audioEngine.syncTracksGraph();
      }
    }).el);

    knobsHost.appendChild(createKnob({
      label: 'TRANSPONER',
      min: -24, max: 24, step: 1, value: track.transpose || 0, defaultValue: 0, bipolar: true,
      format: (v) => (v > 0 ? `+${v} st` : `${v} st`),
      onChange: (v) => {
        store.updateTrack(track.id, { transpose: Math.round(v) });
      }
    }).el);

    knobsHost.appendChild(createKnob({
      label: 'PANORAMA',
      min: -1, max: 1, value: track.pan || 0, defaultValue: 0, bipolar: true,
      format: (v) => (Math.abs(v) < 0.03 ? 'Centro' : v < 0 ? `L ${Math.round(-v * 100)}` : `R ${Math.round(v * 100)}`),
      onChange: (v) => {
        store.updateTrack(track.id, { pan: v });
        audioEngine.syncTracksGraph();
      }
    }).el);

    container.querySelector('#dk-oct-down')?.addEventListener('click', () => {
      store.state.octaveOffset = Math.max(1, store.state.octaveOffset - 1);
      render();
    });
    container.querySelector('#dk-oct-up')?.addEventListener('click', () => {
      store.state.octaveOffset = Math.min(7, store.state.octaveOffset + 1);
      render();
    });

    buildKeyboard(container.querySelector('#dk-piano-keys'), track);
  }

  function buildKeyboard(keysHost, track) {
    keysHost.innerHTML = '';
    const startNote = Math.max(24, (store.state.octaveOffset - 1) * 12); // show 3 octaves centered on octaveOffset
    const pcBase = store.state.octaveOffset * 12;
    const totalKeys = 37; // 3 full octaves + top C
    const isBlack = (n) => [1, 3, 6, 8, 10].includes(n % 12);

    const whites = [];
    for (let i = 0; i < totalKeys; i++) {
      const midi = startNote + i;
      if (!isBlack(midi)) whites.push(midi);
    }

    const whitePct = 100 / whites.length;
    let pointerDown = false;
    let lastDraggedMidi = null;

    const press = (midi) => {
      audioEngine.playNoteLive(track, midi, 102);
    };
    const release = (midi) => {
      audioEngine.stopNoteLive(track, midi);
    };

    const whiteIndexByMidi = new Map();
    whites.forEach((midi, idx) => {
      whiteIndexByMidi.set(midi, idx);
      const keyEl = document.createElement('button');
      keyEl.type = 'button';
      keyEl.className = `piano-key white ${activeNotes.has(midi) ? 'active' : ''}`;
      keyEl.dataset.midi = midi;
      keyEl.style.left = `${idx * whitePct}%`;
      keyEl.style.width = `${whitePct}%`;

      const relToPc = midi - pcBase;
      const whiteOffsets = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
      const pcIdx = whiteOffsets.indexOf(relToPc);
      const pcLabel = pcIdx >= 0 ? KEY_LABELS_WHITE[pcIdx] : '';
      const noteLbl = midi % 12 === 0 ? midiNoteName(midi) : '';

      keyEl.innerHTML = `
        ${pcLabel ? `<span class="pk-pc">${pcLabel}</span>` : ''}
        ${noteLbl ? `<span class="pk-note">${noteLbl}</span>` : ''}
      `;
      keysHost.appendChild(keyEl);
    });

    for (let i = 0; i < totalKeys; i++) {
      const midi = startNote + i;
      if (!isBlack(midi)) continue;
      const prevWhiteIdx = whiteIndexByMidi.get(midi - 1);
      if (prevWhiteIdx === undefined) continue;
      const keyEl = document.createElement('button');
      keyEl.type = 'button';
      keyEl.className = `piano-key black ${activeNotes.has(midi) ? 'active' : ''}`;
      keyEl.dataset.midi = midi;
      const bw = whitePct * 0.62;
      keyEl.style.left = `${(prevWhiteIdx + 1) * whitePct - bw / 2}%`;
      keyEl.style.width = `${bw}%`;

      const relToPc = midi - pcBase;
      const pcLabel = KEY_LABELS_BLACK[relToPc] || '';
      if (pcLabel) keyEl.innerHTML = `<span class="pk-pc">${pcLabel}</span>`;
      keysHost.appendChild(keyEl);
    }

    keysHost.addEventListener('pointerdown', (e) => {
      const k = e.target.closest('.piano-key');
      if (!k) return;
      e.preventDefault();
      pointerDown = true;
      const midi = Number(k.dataset.midi);
      lastDraggedMidi = midi;
      press(midi);
    });
    keysHost.addEventListener('pointermove', (e) => {
      if (!pointerDown) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const k = el?.closest?.('.piano-key');
      if (!k) return;
      const midi = Number(k.dataset.midi);
      if (midi !== lastDraggedMidi) {
        if (lastDraggedMidi !== null) release(lastDraggedMidi);
        lastDraggedMidi = midi;
        press(midi);
      }
    });
    const endPointer = () => {
      if (!pointerDown) return;
      pointerDown = false;
      if (lastDraggedMidi !== null) {
        release(lastDraggedMidi);
        lastDraggedMidi = null;
      }
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
  }

  function highlightKey(pitch, on) {
    if (on) activeNotes.add(pitch);
    else activeNotes.delete(pitch);
    const key = container.querySelector(`.piano-key[data-midi="${pitch}"]`);
    if (key) key.classList.toggle('active', on);
  }

  store.on('selectionChanged', () => {
    if (store.state.activeBottomTab === 'instrument') render();
  });
  store.on('catalogLoaded', () => {
    if (store.state.activeBottomTab === 'instrument') render();
  });
  store.on('soundStatusChanged', () => {
    if (store.state.activeBottomTab === 'instrument') {
      const track = getActiveMidiTrack();
      if (!track) return;
      const sound = store.getSound(track.soundIndex);
      const st = audioEngine.sf3.getFileStatus(sound.file);
      const badge = container.querySelector('#dk-sf-status');
      if (badge && !track.customSoundfontName && track.engine === 'don-key-gm') {
        badge.textContent = st === 'ready' ? `SF3 cargado · ${sound.file}` : st === 'loading' ? `Cargando ${sound.file}…` : `Respaldo Web Audio`;
        badge.className = `status-pill ${st === 'ready' ? 'ok' : st === 'loading' ? 'loading' : ''}`;
      }
    }
  });
  store.on('noteActivity', ({ pitch, on }) => {
    highlightKey(pitch, on);
  });

  return { render };
}
