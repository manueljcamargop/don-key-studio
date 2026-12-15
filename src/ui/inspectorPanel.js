import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { createKnob } from './knob.js';

const FOOTER_ICONS = {
  info: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 7.2v4.2M8 4.8v.4" stroke-linecap="round"/></svg>`,
  channel: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v10M5 3L3 5M5 3l2 2M11 13V3M11 13l-2-2M11 13l2-2"/></svg>`
};

const CHANNEL_SCALE_HTML = `
  <div class="insp-ch-scale" aria-hidden="true">
    <span>+6</span>
    <span>0</span>
    <span>-6</span>
    <span>-12</span>
    <span>-18</span>
    <span>-24</span>
    <span>-36</span>
    <span>-48</span>
    <span>-64</span>
    <span>dB</span>
  </div>
`;

function linearToDb(lin) {
  if (!lin || lin <= 0.001) return '-∞ dB';
  const db = 20 * Math.log10(lin);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

function linearToDbShort(lin) {
  if (!lin || lin <= 0.001) return '-∞';
  const db = 20 * Math.log10(lin);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)}`;
}

function formatPan(v) {
  if (Math.abs(v) < 0.04) return 'Centro';
  return v < 0 ? `L ${Math.round(-v * 100)}` : `R ${Math.round(v * 100)}`;
}

/**
 * Mount the MorningDAW-style left Inspector sidebar with 2 tabs:
 * 1) Inspector (Track, MIDI, Sends, Instrument)
 * 2) Channel (Full-height selected track channel strip)
 */
export function mountInspectorPanel(container, { onToast }) {
  let activeSubTab = 'inspector'; // 'inspector' | 'channel'
  let chMeterBar = null;
  let chPeakLabel = null;

  function render() {
    chMeterBar = null;
    chPeakLabel = null;

    const isOpen = Boolean(store.state.inspectorOpen);
    container.classList.toggle('hidden', !isOpen);
    if (!isOpen) {
      container.innerHTML = '';
      return;
    }

    const track = store.getSelectedTrack();
    if (!track) {
      container.innerHTML = `
        <div class="insp-header">
          <span class="insp-title">Inspector</span>
          <button type="button" id="insp-close" class="insp-close" title="Cerrar Inspector">✕</button>
        </div>
        <div class="insp-body"><div class="insp-empty">Selecciona una pista para ver sus propiedades.</div></div>
      `;
      container.querySelector('#insp-close')?.addEventListener('click', () => store.setInspectorOpen(false));
      return;
    }

    const isMidi = track.type === 'midi';
    const sound = isMidi ? store.getSound(track.soundIndex) : null;
    const isDrum = isMidi && sound?.bank === 128;
    const soundLabel = isMidi ? (sound?.name || 'Don-Key GM') : 'Audio';
    const defaultIn = isMidi ? 'All MIDI devices' : 'Channel 1/2';

    const headerTitle = activeSubTab === 'inspector' ? 'Inspector' : 'Channel';
    let bodyHtml = '';

    if (activeSubTab === 'inspector') {
      bodyHtml = `
        <section class="insp-section">
          <div class="insp-sec-title">▾ PISTA</div>
          <input type="text" id="insp-track-name" class="insp-input" value="${track.name}" aria-label="Nombre de pista" />
          <div class="insp-sub-row">
            <span>${isMidi ? 'Pista MIDI · Don-Key GM' : 'Pista Audio'}</span>
            <button type="button" id="insp-save-preset" class="insp-inline-btn" title="Guardar preset (próximamente)">Guardar preset</button>
          </div>

          <label class="insp-field">
            <span>Volumen <strong id="insp-vol-val">${linearToDb(track.volume)}</strong></span>
            <input type="range" id="insp-vol" min="0" max="1" step="0.01" value="${track.volume}" class="studio-range insp-range-teal" />
          </label>
          <label class="insp-field">
            <span>Pan <strong id="insp-pan-val">${formatPan(track.pan || 0)}</strong></span>
            <input type="range" id="insp-pan" min="-1" max="1" step="0.02" value="${track.pan || 0}" class="studio-range insp-range-green" />
          </label>

          <div class="insp-ms-row">
            <button type="button" id="insp-mute" class="ms-btn ${track.mute ? 'active-m' : ''}" title="Mute">M</button>
            <button type="button" id="insp-solo" class="ms-btn ${track.solo ? 'active-s' : ''}" title="Solo">S</button>
            <button type="button" id="insp-arm" class="ms-btn ${track.armed ? 'active-r' : ''}" title="Armar grabación">●</button>
            <button type="button" id="insp-mon-icon" class="ms-btn" title="Monitor">◐</button>
            <button type="button" id="insp-freeze" class="ms-btn" title="Congelar pista (próximamente)">❄</button>
          </div>

          <div class="insp-kv"><span>Retardo</span><span>0 ms</span></div>
          <div class="insp-kv"><span>Latencia</span><span>0 ms</span></div>
          <div class="insp-kv"><span>Groove</span><span>De sus clips</span></div>
          <div class="insp-kv"><span>Feel</span><span>En el tiempo</span></div>

          <div class="insp-seg-row">
            <span class="insp-seg-lbl">Grabar</span>
            <div class="insp-seg">
              <span class="insp-seg-item">Auto</span>
              <span class="insp-seg-item ${isMidi ? 'active' : ''}">MIDI</span>
              <span class="insp-seg-item ${!isMidi ? 'active' : ''}">Audio</span>
              <span class="insp-seg-item">Ambos</span>
            </div>
          </div>

          <div class="insp-kv"><span>Entrada</span><span>Channel 1/2</span></div>
          <div class="insp-kv"><span>Entrada MIDI</span><span>${isMidi ? 'All MIDI devices' : 'Ninguna'}</span></div>

          <div class="insp-seg-row">
            <span class="insp-seg-lbl">Monitor</span>
            <div class="insp-seg">
              <span class="insp-seg-item">No</span>
              <span class="insp-seg-item active">Auto</span>
              <span class="insp-seg-item">Sí</span>
            </div>
          </div>
        </section>

        ${isMidi ? `
          <section class="insp-section">
            <div class="insp-sec-title">▾ MIDI</div>
            <div class="insp-kv"><span>Canal</span><span>${track.midiChannel + 1}${isDrum ? ' (Batería)' : ''}</span></div>
            <label class="insp-field">
              <span>Transponer <strong id="insp-trans-val">${track.transpose || 0} st</strong></span>
              <input type="range" id="insp-trans" min="-24" max="24" step="1" value="${track.transpose || 0}" class="studio-range insp-range-teal" />
            </label>
          </section>
        ` : ''}

        <section class="insp-section">
          <div class="insp-sec-title">▾ ENVÍOS</div>
          <button type="button" id="insp-add-send" class="insp-mini-btn">+ Envío (MJ Reverb ${Math.round((track.reverbSend || 0) * 100)}%)</button>
        </section>

        <section class="insp-section">
          <div class="insp-sec-title">▾ INSTRUMENTO</div>
          ${isMidi ? `
            <div class="insp-kv"><span>Asignado</span><span class="insp-val-ellipsis" title="${soundLabel}">${soundLabel}</span></div>
            <button type="button" id="insp-open-inst" class="insp-mini-btn accent">🎹 Abrir Don-Key GM</button>
          ` : `
            <div class="insp-empty-sm">Pista de audio (sin instrumento MIDI).</div>
          `}
        </section>
      `;
    } else {
      bodyHtml = `
        <div class="insp-ch-strip" style="--track-color: ${track.color}">
          <div class="insp-ch-head">
            <div class="mx-strip-name" title="${track.name}">${track.name}</div>
            <div class="mx-strip-sub" title="${soundLabel}">${soundLabel}</div>
          </div>

          <div class="insp-ch-routing">
            <select class="mx-md-route-sel" title="Entrada de pista" aria-label="Entrada ${track.name}">
              <option selected>Ent: ${defaultIn}</option>
              <option>Ent: Ninguna</option>
            </select>
            <select class="mx-md-route-sel" title="Salida de pista" aria-label="Salida ${track.name}">
              <option selected>Sal: Master</option>
              <option>Sal: Out 1/2</option>
            </select>
          </div>

          <div class="insp-ch-in-meter">
            <span class="insp-ch-in-lbl">IN</span>
            <div class="insp-ch-in-bar"><div class="insp-ch-in-fill"></div></div>
            <span class="insp-ch-in-db" id="insp-ch-peak">-∞</span>
          </div>

          <div id="insp-ch-knobs" class="insp-ch-knobs"></div>

          <div class="insp-ch-slots">
            <button type="button" id="insp-ch-fx" class="mx-md-slot-btn">+ FX</button>
            <button type="button" id="insp-ch-send" class="mx-md-slot-btn">+ Envío</button>
          </div>

          <div class="insp-ch-pan-wrap">
            <input type="range" id="insp-ch-pan" class="mx-md-pan-slider" min="-1" max="1" step="0.02" value="${track.pan || 0}" aria-label="Pan ${track.name}" />
            <div class="mx-md-readout-row">
              <span class="mx-fader-val" id="insp-ch-vol-val">${linearToDbShort(track.volume)}</span>
              <span class="mx-md-pan-val" id="insp-ch-pan-val">${formatPan(track.pan || 0)}</span>
            </div>
          </div>

          <div class="insp-ch-fader-row">
            ${CHANNEL_SCALE_HTML}
            <input type="range" id="insp-ch-fader" class="mx-fader" min="0" max="1" step="0.01" value="${track.volume}" orient="vertical" aria-label="Volumen ${track.name}" />
            <div class="mx-vu"><div class="mx-vu-fill" id="insp-ch-vu"></div></div>
          </div>

          <div class="insp-ch-foot">
            <button type="button" id="insp-mute" class="ms-btn ${track.mute ? 'active-m' : ''}">M</button>
            <button type="button" id="insp-solo" class="ms-btn ${track.solo ? 'active-s' : ''}">S</button>
            <button type="button" id="insp-arm" class="ms-btn ${track.armed ? 'active-r' : ''}">●</button>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="insp-header" style="border-top: 3px solid ${track.color}">
        <span class="insp-title">${headerTitle}</span>
        <button type="button" id="insp-close" class="insp-close" title="Cerrar Inspector">✕</button>
      </div>

      <div class="insp-body ${activeSubTab === 'channel' ? 'channel-mode' : ''}">${bodyHtml}</div>

      <div class="insp-footer" role="tablist" aria-label="Modos del Inspector">
        <button type="button" class="insp-foot-btn ${activeSubTab === 'inspector' ? 'active' : ''}" data-insp-tab="inspector" title="Inspector: el clip, la pista y el instrumento">${FOOTER_ICONS.info}</button>
        <button type="button" class="insp-foot-btn ${activeSubTab === 'channel' ? 'active' : ''}" data-insp-tab="channel" title="Canal: tira de la pista seleccionada">${FOOTER_ICONS.channel}</button>
      </div>
    `;

    container.querySelector('#insp-close')?.addEventListener('click', () => store.setInspectorOpen(false));

    container.querySelectorAll('[data-insp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.dataset.inspTab;
        render();
      });
    });

    container.querySelector('#insp-mute')?.addEventListener('click', () => {
      store.updateTrack(track.id, { mute: !track.mute });
      audioEngine.syncTracksGraph();
      store.emit('tracksChanged');
      render();
    });

    container.querySelector('#insp-solo')?.addEventListener('click', () => {
      store.updateTrack(track.id, { solo: !track.solo });
      audioEngine.syncTracksGraph();
      store.emit('tracksChanged');
      render();
    });

    container.querySelector('#insp-arm')?.addEventListener('click', () => {
      store.updateTrack(track.id, { armed: !track.armed });
      store.emit('tracksChanged');
      render();
    });

    if (activeSubTab === 'inspector') {
      container.querySelector('#insp-track-name')?.addEventListener('change', (e) => {
        const name = e.target.value.trim() || track.name;
        store.updateTrack(track.id, { name });
        store.emit('tracksChanged');
      });

      container.querySelector('#insp-save-preset')?.addEventListener('click', () => {
        onToast('Guardar preset: disponible en próxima actualización');
      });

      container.querySelector('#insp-freeze')?.addEventListener('click', () => {
        onToast('Congelar pista: disponible en próxima actualización');
      });

      container.querySelector('#insp-add-send')?.addEventListener('click', () => {
        const nextSend = (track.reverbSend || 0) > 0 ? 0 : 0.25;
        store.updateTrack(track.id, { reverbSend: nextSend });
        audioEngine.syncTracksGraph();
        render();
      });

      container.querySelector('#insp-open-inst')?.addEventListener('click', () => {
        store.setBottomTab('instrument');
      });

      const volInput = container.querySelector('#insp-vol');
      const volVal = container.querySelector('#insp-vol-val');
      volInput?.addEventListener('input', () => {
        const v = Number(volInput.value);
        store.updateTrack(track.id, { volume: v });
        audioEngine.syncTracksGraph();
        volVal.textContent = linearToDb(v);
      });

      const panInput = container.querySelector('#insp-pan');
      const panVal = container.querySelector('#insp-pan-val');
      panInput?.addEventListener('input', () => {
        const v = Number(panInput.value);
        store.updateTrack(track.id, { pan: v });
        audioEngine.syncTracksGraph();
        panVal.textContent = formatPan(v);
      });
      panInput?.addEventListener('dblclick', () => {
        panInput.value = '0';
        store.updateTrack(track.id, { pan: 0 });
        audioEngine.syncTracksGraph();
        panVal.textContent = 'Centro';
      });

      const transInput = container.querySelector('#insp-trans');
      const transVal = container.querySelector('#insp-trans-val');
      transInput?.addEventListener('input', () => {
        const v = Number(transInput.value);
        store.updateTrack(track.id, { transpose: v });
        transVal.textContent = `${v} st`;
      });
    } else {
      const knobsHost = container.querySelector('#insp-ch-knobs');
      if (knobsHost) {
        knobsHost.appendChild(createKnob({
          label: 'dB',
          min: 0, max: 1, value: track.volume, defaultValue: 0.85, size: 32,
          format: (v) => linearToDbShort(v),
          onChange: (v) => {
            store.updateTrack(track.id, { volume: v });
            audioEngine.syncTracksGraph();
            const f = container.querySelector('#insp-ch-fader');
            const fv = container.querySelector('#insp-ch-vol-val');
            if (f) f.value = String(v);
            if (fv) fv.textContent = linearToDbShort(v);
          }
        }).el);

        knobsHost.appendChild(createKnob({
          label: 'PAN',
          min: -1, max: 1, value: track.pan || 0, defaultValue: 0, bipolar: true, size: 32,
          format: (v) => formatPan(v),
          onChange: (v) => {
            store.updateTrack(track.id, { pan: v });
            audioEngine.syncTracksGraph();
            const p = container.querySelector('#insp-ch-pan');
            const pv = container.querySelector('#insp-ch-pan-val');
            if (p) p.value = String(v);
            if (pv) pv.textContent = formatPan(v);
          }
        }).el);
      }

      container.querySelector('#insp-ch-fx')?.addEventListener('click', () => {
        onToast(`Inserts FX en "${track.name}": disponible en próxima actualización`);
      });
      container.querySelector('#insp-ch-send')?.addEventListener('click', () => {
        onToast(`Envíos en "${track.name}": disponible en próxima actualización`);
      });

      const chFader = container.querySelector('#insp-ch-fader');
      const chVolVal = container.querySelector('#insp-ch-vol-val');
      chFader?.addEventListener('input', () => {
        const v = Number(chFader.value);
        store.updateTrack(track.id, { volume: v });
        audioEngine.syncTracksGraph();
        chVolVal.textContent = linearToDbShort(v);
      });

      const chPan = container.querySelector('#insp-ch-pan');
      const chPanVal = container.querySelector('#insp-ch-pan-val');
      chPan?.addEventListener('input', () => {
        const v = Number(chPan.value);
        store.updateTrack(track.id, { pan: v });
        audioEngine.syncTracksGraph();
        chPanVal.textContent = formatPan(v);
      });

      chMeterBar = container.querySelector('#insp-ch-vu');
      chPeakLabel = container.querySelector('#insp-ch-peak');
    }
  }

  store.on('meters', ({ tracks }) => {
    if (!store.state.inspectorOpen || activeSubTab !== 'channel' || !chMeterBar) return;
    const track = store.getSelectedTrack();
    if (!track) return;
    const lvl = Math.min(1, tracks.get(track.id) || 0);
    chMeterBar.style.height = `${Math.round(lvl * 100)}%`;
    chMeterBar.dataset.zone = lvl > 0.88 ? 'hot' : lvl > 0.68 ? 'warn' : 'good';
    if (chPeakLabel) chPeakLabel.textContent = linearToDbShort(lvl);
  });

  store.on('inspectorChanged', render);
  store.on('selectionChanged', render);
  store.on('tracksChanged', render);
  store.on('trackUpdated', render);
  store.on('catalogLoaded', render);

  render();
  return { render };
}
