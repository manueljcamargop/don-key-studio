import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { videoEngine } from '../video/videoEngine.js';
import { MJ_REVERB_PRESETS, MISSION_VIDEOS } from '../state/constants.js';
import { loadProjectFile, importDawProjectFile } from '../io/projectIO.js';
import { parseMidiFile } from '../audio/midiIO.js';

const RB_TABS = [
  { id: 'instrumentos', label: 'Instrumentos' },
  { id: 'efectos', label: 'Efectos' },
  { id: 'explorador', label: 'Explorador' }
];

const UPCOMING_FX = [
  { name: 'Don-Key Auto-Limit', tag: 'Limiter' },
  { name: 'OpenProEQ', tag: 'EQ' },
  { name: 'LA-2A Optical', tag: 'Comp' },
  { name: 'OpenMultibandDynamics', tag: 'Multiband' }
];

/**
 * Mount the MorningDAW-style right browser sidebar with 3 tabs:
 * Instrumentos, Efectos, and Explorador.
 */
export function mountRightBrowser(container, { onToast }) {
  let activeTab = 'instrumentos';
  let searchQuery = '';
  let collapsed = false;
  const openFamilies = new Set([0]); // First family open by default

  function render() {
    container.classList.toggle('collapsed', collapsed);
    if (collapsed) {
      container.innerHTML = `
        <button type="button" id="rb-expand" class="rb-expand-btn" title="Mostrar panel derecho">◂</button>
      `;
      container.querySelector('#rb-expand')?.addEventListener('click', () => {
        collapsed = false;
        render();
      });
      return;
    }

    const q = searchQuery.trim().toLowerCase();
    const families = store.catalog?.families || [];
    const selTrack = store.getSelectedTrack();
    const rev = store.state.mjReverb;

    let listHtml = '';

    if (activeTab === 'instrumentos') {
      const flat = store.flatSounds || [];
      if (q) {
        const matches = flat.filter((s) =>
          s.name.toLowerCase().includes(q) || s.familyName.toLowerCase().includes(q)
        );
        listHtml = matches.length
          ? matches.slice(0, 60).map((s) => `
              <div class="rb-item ${selTrack?.type === 'midi' && selTrack.soundIndex === s.index ? 'active' : ''}" data-sound-idx="${s.index}" title="Clic: asignar · Doble clic: nueva pista">
                <span class="rb-dot"></span>
                <span class="rb-item-name">${s.name}</span>
                <span class="rb-item-tag">${s.familyName}</span>
              </div>
            `).join('')
          : `<div class="rb-empty">Sin resultados para "${searchQuery}".</div>`;
      } else {
        let offset = 0;
        listHtml = `
          <div class="rb-group-title">DON-KEY GM (136 .SF3)</div>
          ${families.map((fam, fIdx) => {
            const startIdx = offset;
            offset += fam.sounds.length;
            const isOpen = openFamilies.has(fIdx);
            return `
              <div class="rb-folder">
                <button type="button" class="rb-folder-btn" data-fam="${fIdx}">
                  <span>${isOpen ? '▾' : '▸'} ${fam.name}</span>
                  <span class="rb-count">${fam.sounds.length}</span>
                </button>
                ${isOpen ? `
                  <div class="rb-folder-items">
                    ${fam.sounds.map((s, i) => {
                      const idx = startIdx + i;
                      const isSel = selTrack?.type === 'midi' && selTrack.soundIndex === idx;
                      return `
                        <div class="rb-item ${isSel ? 'active' : ''}" data-sound-idx="${idx}" title="Clic: asignar a pista · Doble clic: pista nueva">
                          <span class="rb-dot"></span>
                          <span class="rb-item-name">${s.name}</span>
                          <span class="rb-item-tag">SF3</span>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        `;
      }
    } else if (activeTab === 'efectos') {
      const filteredPresets = MJ_REVERB_PRESETS.filter((p) => !q || p.name.toLowerCase().includes(q));
      const filteredUpcoming = UPCOMING_FX.filter((f) => !q || f.name.toLowerCase().includes(q) || f.tag.toLowerCase().includes(q));
      listHtml = `
        <div class="rb-group-title">
          <span>MJ REVERB (BUS AUX)</span>
          <button type="button" id="rb-rev-toggle" class="rb-mini-pill ${rev.bypass ? '' : 'active'}">${rev.bypass ? 'Bypass' : 'Activo'}</button>
        </div>
        ${filteredPresets.map((p) => `
          <div class="rb-item ${rev.presetId === p.id ? 'active' : ''}" data-rev-preset="${p.id}" title="Aplicar preset a MJ Reverb">
            <span class="rb-dot fx"></span>
            <span class="rb-item-name">${p.name}</span>
            <span class="rb-item-tag">DSP</span>
          </div>
        `).join('')}
        <div class="rb-group-title" style="margin-top:8px">SUITE DON-KEY (PRÓXIMAMENTE)</div>
        ${filteredUpcoming.map((fx) => `
          <div class="rb-item muted" data-upcoming-fx="${fx.name}">
            <span class="rb-dot"></span>
            <span class="rb-item-name">${fx.name}</span>
            <span class="rb-item-tag">${fx.tag}</span>
          </div>
        `).join('')}
      `;
    } else {
      const missions = MISSION_VIDEOS.filter((m) => !q || m.label.toLowerCase().includes(q));
      listHtml = `
        <div class="rb-group-title">ACCIONES RÁPIDAS</div>
        <div class="rb-actions-grid">
          <button type="button" class="rb-act-btn" data-rb-act="open-proj">Abrir .dkproj / .dawproject</button>
          <button type="button" class="rb-act-btn" data-rb-act="import-daw">Importar .dawproject</button>
          <button type="button" class="rb-act-btn" data-rb-act="import-mid">Importar MIDI (.mid)</button>
          <button type="button" class="rb-act-btn" data-rb-act="import-audio">Importar Audio (WAV/MP3)</button>
          <button type="button" class="rb-act-btn" data-rb-act="import-video">Cargar Video (MP4/WebM)</button>
        </div>

        <div class="rb-group-title" style="margin-top:8px">ESCENAS MUDAS (VIDEO)</div>
        ${missions.map((m) => `
          <div class="rb-item ${store.state.video.missionId === m.id ? 'active' : ''}" data-mission="${m.id}" title="${m.description}">
            <span class="rb-dot vid"></span>
            <span class="rb-item-name">${m.label}</span>
            <span class="rb-item-tag">WebM</span>
          </div>
        `).join('')}

        <input id="rb-file-proj" type="file" accept=".dkproj,.dawproject,application/json,application/zip" hidden />
        <input id="rb-file-daw" type="file" accept=".dawproject,application/zip" hidden />
        <input id="rb-file-mid" type="file" accept=".mid,.midi,audio/midi" hidden />
        <input id="rb-file-audio" type="file" accept="audio/wav,audio/mpeg,audio/ogg,.wav,.mp3,.ogg" hidden />
        <input id="rb-file-video" type="file" accept="video/webm,video/mp4,.webm,.mp4" hidden />
      `;
    }

    container.innerHTML = `
      <div class="rb-tabs-row">
        <div class="rb-tabs" role="tablist" aria-label="Navegador derecho">
          ${RB_TABS.map((t) => `
            <button type="button" role="tab" aria-selected="${activeTab === t.id}" class="rb-tab ${activeTab === t.id ? 'active' : ''}" data-rb-tab="${t.id}">${t.label}</button>
          `).join('')}
        </div>
        <button type="button" id="rb-collapse" class="rb-collapse-btn" title="Ocultar panel derecho">▸</button>
      </div>

      <div class="rb-search-wrap">
        <input type="search" id="rb-search" class="rb-search" placeholder="Buscar en ${activeTab}…" value="${searchQuery.replace(/"/g, '&quot;')}" aria-label="Buscar en panel derecho" />
        <div class="rb-hint">${activeTab === 'instrumentos' ? 'Clic: asignar · Doble clic: pista nueva' : activeTab === 'efectos' ? 'Clic: aplicar preset de reverberación' : 'Explora escenas y archivos locales'}</div>
      </div>

      <div class="rb-list">${listHtml}</div>
    `;

    container.querySelector('#rb-collapse')?.addEventListener('click', () => {
      collapsed = true;
      render();
    });

    container.querySelectorAll('[data-rb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.rbTab;
        render();
      });
    });

    const searchEl = container.querySelector('#rb-search');
    searchEl?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = searchEl.selectionStart;
      render();
      const nextInput = container.querySelector('#rb-search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    // Instrumentos events
    container.querySelectorAll('[data-fam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fIdx = Number(btn.dataset.fam);
        if (openFamilies.has(fIdx)) openFamilies.delete(fIdx);
        else openFamilies.add(fIdx);
        render();
      });
    });

    container.querySelectorAll('[data-sound-idx]').forEach((item) => {
      const idx = Number(item.dataset.soundIdx);
      item.addEventListener('click', async () => {
        const tr = store.getSelectedTrack();
        if (!tr || tr.type !== 'midi') {
          onToast('Selecciona una pista MIDI o haz doble clic para crear una nueva.');
          return;
        }
        const snd = store.getSound(idx);
        store.updateTrack(tr.id, {
          soundIndex: idx,
          engine: 'don-key-gm',
          midiChannel: snd.bank === 128 ? 9 : tr.midiChannel === 9 ? store.allocateMidiChannel(false) : tr.midiChannel
        });
        await audioEngine.preloadTrackSound(tr);
        store.emit('tracksChanged');
        onToast(`Sonido asignado: ${snd.name}`);
      });

      item.addEventListener('dblclick', async () => {
        const snd = store.getSound(idx);
        const added = store.addTrack('midi', { name: snd.name, soundIndex: idx });
        audioEngine.syncTracksGraph();
        await audioEngine.preloadTrackSound(added);
        onToast(`Pista "${snd.name}" creada`);
      });
    });

    // Efectos events
    container.querySelector('#rb-rev-toggle')?.addEventListener('click', () => {
      rev.bypass = !rev.bypass;
      audioEngine.updateMJReverb();
      store.emit('reverbChanged');
      render();
    });

    container.querySelectorAll('[data-rev-preset]').forEach((item) => {
      item.addEventListener('click', () => {
        const preset = MJ_REVERB_PRESETS.find((p) => p.id === item.dataset.revPreset);
        if (!preset) return;
        rev.presetId = preset.id;
        rev.bypass = false;
        Object.assign(rev.params, preset.params);
        audioEngine.updateMJReverb();
        store.emit('reverbChanged');
        onToast(`MJ Reverb: ${preset.name}`);
        render();
      });
    });

    container.querySelectorAll('[data-upcoming-fx]').forEach((item) => {
      item.addEventListener('click', () => {
        onToast(`${item.dataset.upcomingFx}: disponible en próxima actualización`);
      });
    });

    // Explorador events
    container.querySelectorAll('[data-mission]').forEach((item) => {
      item.addEventListener('click', async () => {
        try {
          await videoEngine.loadMission(item.dataset.mission);
          onToast(`Escena cargada: ${store.state.video.name}`);
          render();
        } catch (err) {
          onToast(err.message, 'error');
        }
      });
    });

    const fProj = container.querySelector('#rb-file-proj');
    const fDaw = container.querySelector('#rb-file-daw');
    const fMid = container.querySelector('#rb-file-mid');
    const fAud = container.querySelector('#rb-file-audio');
    const fVid = container.querySelector('#rb-file-video');

    container.querySelector('[data-rb-act="open-proj"]')?.addEventListener('click', () => fProj?.click());
    container.querySelector('[data-rb-act="import-daw"]')?.addEventListener('click', () => fDaw?.click());
    container.querySelector('[data-rb-act="import-mid"]')?.addEventListener('click', () => fMid?.click());
    container.querySelector('[data-rb-act="import-audio"]')?.addEventListener('click', () => fAud?.click());
    container.querySelector('[data-rb-act="import-video"]')?.addEventListener('click', () => fVid?.click());

    fProj?.addEventListener('change', async () => {
      const file = fProj.files?.[0];
      fProj.value = '';
      if (!file) return;
      try {
        await loadProjectFile(file, videoEngine);
        onToast(`Proyecto "${store.state.name}" cargado`);
      } catch (err) {
        onToast(err.message, 'error');
      }
    });

    fDaw?.addEventListener('change', async () => {
      const file = fDaw.files?.[0];
      fDaw.value = '';
      if (!file) return;
      try {
        const res = await importDawProjectFile(file);
        onToast(`DAWproject importado: ${res.trackCount} pista(s)`);
      } catch (err) {
        onToast(err.message, 'error');
      }
    });

    fMid?.addEventListener('change', async () => {
      const file = fMid.files?.[0];
      fMid.value = '';
      if (!file) return;
      try {
        const parsed = parseMidiFile(await file.arrayBuffer(), file.name);
        if (!parsed.tracks.length) return onToast('El archivo MIDI no contiene notas.', 'error');
        store.state.bpm = parsed.bpm;
        for (const tr of parsed.tracks) {
          const added = store.addTrack('midi', { name: tr.name, soundIndex: tr.soundIndex, createEmptyClip: false });
          store.addMidiClip(added.id, 0, tr.lengthBeats, tr.name, tr.notes);
        }
        store.emit('transportChanged');
        onToast(`MIDI importado: ${parsed.tracks.length} pista(s)`);
      } catch (err) {
        onToast(err.message, 'error');
      }
    });

    fAud?.addEventListener('change', async () => {
      const file = fAud.files?.[0];
      fAud.value = '';
      if (!file) return;
      try {
        const buf = await audioEngine.decodeAudioFile(file);
        let tr = store.getSelectedTrack();
        if (!tr || tr.type !== 'audio') tr = store.state.tracks.find((t) => t.type === 'audio') || store.addTrack('audio');
        store.addAudioClip(tr.id, buf, { name: file.name, startBeat: store.snapBeat(store.state.playheadBeat) });
        onToast(`Audio "${file.name}" importado`);
      } catch (err) {
        onToast(err.message, 'error');
      }
    });

    fVid?.addEventListener('change', async () => {
      const file = fVid.files?.[0];
      fVid.value = '';
      if (!file) return;
      try {
        await videoEngine.loadFile(file);
        onToast(`Video "${file.name}" cargado`);
      } catch (err) {
        onToast(err.message, 'error');
      }
    });
  }

  store.on('catalogLoaded', render);
  store.on('selectionChanged', render);
  store.on('trackUpdated', render);
  store.on('reverbChanged', render);

  render();
  return { render };
}
