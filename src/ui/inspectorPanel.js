import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { downloadBlob } from '../io/projectIO.js';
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
 * Mount the MorningDAW-style left Inspector sidebar with 2 functional tabs:
 * 1) Inspector (Track, MIDI, Sends, Instrument)
 * 2) Channel (Full-height selected track channel strip)
 */
export function mountInspectorPanel(container, { onToast }) {
  let activeSubTab = 'inspector'; // 'inspector' | 'channel'
  const collapsedSections = new Set();
  let isInternalUpdate = false;
  let chMeterBar = null;
  let chInBar = null;
  let chPeakLabel = null;

  function patchTrackQuiet(trackId, patch) {
    isInternalUpdate = true;
    try {
      store.updateTrack(trackId, patch);
    } finally {
      isInternalUpdate = false;
    }
  }

  function render() {
    chMeterBar = null;
    chInBar = null;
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
    const recordMode = track.recordMode || (isMidi ? 'midi' : 'audio');
    const monitorMode = track.monitorMode || 'auto';
    const inputRoute = track.inputRoute || defaultIn;
    const outputRoute = track.outputRoute || 'Master';

    const secHdr = (id, label) => {
      const closed = collapsedSections.has(id);
      return `<button type="button" class="insp-sec-toggle" data-sec="${id}">${closed ? '▸' : '▾'} ${label}</button>`;
    };

    const headerTitle = activeSubTab === 'inspector' ? 'Inspector' : 'Channel';
    let bodyHtml = '';

    if (activeSubTab === 'inspector') {
      bodyHtml = `
        <section class="insp-section">
          ${secHdr('track', 'PISTA')}
          ${collapsedSections.has('track') ? '' : `
            <input type="text" id="insp-track-name" class="insp-input" value="${track.name}" aria-label="Nombre de pista" />
            <div class="insp-sub-row">
              <span>${isMidi ? 'Pista MIDI · Don-Key GM' : 'Pista Audio'}</span>
              <button type="button" id="insp-save-preset" class="insp-inline-btn" title="Descargar preset de pista (.dkpreset.json)">Guardar preset</button>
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
              <button type="button" id="insp-mon-icon" class="ms-btn ${monitorMode === 'on' ? 'active-s' : ''}" title="Alternar Monitor (${monitorMode})">◐</button>
              <button type="button" id="insp-freeze" class="ms-btn ${track.frozen ? 'active-freeze' : ''}" title="Congelar / descongelar pista">❄</button>
            </div>

            <div class="insp-kv"><span>Retardo</span><span>0 ms</span></div>
            <div class="insp-kv"><span>Latencia</span><span>${audioEngine.getLatencyMs()} ms${store.state.lowLatencyMode ? ' (Baja)' : ''}</span></div>

            <div class="insp-seg-row">
              <span class="insp-seg-lbl">Grabar</span>
              <div class="insp-seg">
                ${['auto', 'midi', 'audio', 'both'].map((m) => `
                  <button type="button" class="insp-seg-item ${recordMode === m ? 'active' : ''}" data-rec-mode="${m}">${m === 'both' ? 'Ambos' : m.toUpperCase()}</button>
                `).join('')}
              </div>
            </div>

            <div class="insp-kv"><span>Entrada</span><span>${inputRoute}</span></div>
            <div class="insp-kv"><span>Salida</span><span>${outputRoute}</span></div>

            <div class="insp-seg-row">
              <span class="insp-seg-lbl">Monitor</span>
              <div class="insp-seg">
                ${['off', 'auto', 'on'].map((m) => `
                  <button type="button" class="insp-seg-item ${monitorMode === m ? 'active' : ''}" data-mon-mode="${m}">${m === 'off' ? 'No' : m === 'auto' ? 'Auto' : 'Sí'}</button>
                `).join('')}
              </div>
            </div>
          `}
        </section>

        ${isMidi ? `
          <section class="insp-section">
            ${secHdr('midi', 'MIDI')}
            ${collapsedSections.has('midi') ? '' : `
              <div class="insp-kv"><span>Canal</span><span>${track.midiChannel + 1}${isDrum ? ' (Batería)' : ''}</span></div>
              <label class="insp-field">
                <span>Transponer <strong id="insp-trans-val">${track.transpose || 0} st</strong></span>
                <input type="range" id="insp-trans" min="-24" max="24" step="1" value="${track.transpose || 0}" class="studio-range insp-range-teal" />
              </label>
            `}
          </section>
        ` : ''}

        <section class="insp-section">
          ${secHdr('sends', 'ENVÍOS')}
          ${collapsedSections.has('sends') ? '' : `
            <button type="button" id="insp-add-send" class="insp-mini-btn ${(track.reverbSend || 0) > 0 ? 'accent' : ''}">+ Envío (MJ Reverb ${Math.round((track.reverbSend || 0) * 100)}%)</button>
          `}
        </section>

        <section class="insp-section">
          ${secHdr('inst', 'INSTRUMENTO')}
          ${collapsedSections.has('inst') ? '' : (isMidi ? `
            <div class="insp-kv"><span>Asignado</span><span class="insp-val-ellipsis" title="${soundLabel}">${soundLabel}</span></div>
            <button type="button" id="insp-open-inst" class="insp-mini-btn accent">🎹 Abrir Don-Key GM</button>
          ` : `
            <div class="insp-empty-sm">Pista de audio (sin instrumento MIDI).</div>
          `)}
        </section>
      `;
    } else {
      const revOn = !store.state.mjReverb.bypass;
      const sendPct = Math.round((track.reverbSend || 0) * 100);
      bodyHtml = `
        <div class="insp-ch-strip" style="--track-color: ${track.color}">
          <div class="insp-ch-head">
            <div class="mx-strip-name" title="${track.name}">${track.name}</div>
            <div class="mx-strip-sub" title="${soundLabel}">${soundLabel}</div>
          </div>

          <div class="insp-ch-routing">
            <select id="insp-ch-in" class="mx-md-route-sel" title="Entrada de pista" aria-label="Entrada ${track.name}">
              <option value="${defaultIn}" ${inputRoute === defaultIn ? 'selected' : ''}>Ent: ${defaultIn}</option>
              <option value="Ninguna" ${inputRoute === 'Ninguna' ? 'selected' : ''}>Ent: Ninguna</option>
            </select>
            <select id="insp-ch-out" class="mx-md-route-sel" title="Salida de pista" aria-label="Salida ${track.name}">
              <option value="Master" ${outputRoute === 'Master' ? 'selected' : ''}>Sal: Master</option>
              <option value="Out 1/2" ${outputRoute === 'Out 1/2' ? 'selected' : ''}>Sal: Out 1/2</option>
            </select>
          </div>

          <div class="insp-ch-in-meter">
            <span class="insp-ch-in-lbl">IN</span>
            <div class="insp-ch-in-bar"><div class="insp-ch-in-fill" id="insp-ch-in-fill"></div></div>
            <span class="insp-ch-in-db" id="insp-ch-peak">-∞</span>
          </div>

          <div id="insp-ch-knobs" class="insp-ch-knobs"></div>

          <div class="insp-ch-slots">
            <button type="button" id="insp-ch-fx" class="mx-md-slot-btn ${revOn ? 'active' : ''}" title="Activar/Bypass MJ Reverb">${revOn ? 'FX: MJ Reverb ON' : '+ FX (Bypass)'}</button>
            <button type="button" id="insp-ch-send" class="mx-md-slot-btn ${sendPct > 0 ? 'active' : ''}" title="Alternar envío a MJ Reverb">${sendPct > 0 ? `Envío: ${sendPct}%` : '+ Envío (0%)'}</button>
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

    container.querySelectorAll('[data-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sec;
        if (collapsedSections.has(id)) collapsedSections.delete(id);
        else collapsedSections.add(id);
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
        const preset = {
          format: 'don-key-track-preset',
          name: track.name,
          type: track.type,
          soundIndex: track.soundIndex,
          volume: track.volume,
          pan: track.pan,
          reverbSend: track.reverbSend,
          transpose: track.transpose || 0,
          color: track.color
        };
        const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
        const safe = track.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
        downloadBlob(blob, `${safe}.dkpreset.json`);
        onToast(`Preset "${track.name}" descargado`);
      });

      container.querySelector('#insp-mon-icon')?.addEventListener('click', () => {
        const next = monitorMode === 'on' ? 'auto' : 'on';
        store.updateTrack(track.id, { monitorMode: next });
        onToast(`Monitor: ${next === 'on' ? 'Sí' : 'Auto'}`);
        render();
      });

      container.querySelector('#insp-freeze')?.addEventListener('click', () => {
        const next = !track.frozen;
        store.updateTrack(track.id, { frozen: next });
        onToast(next ? `Pista "${track.name}" congelada` : `Pista "${track.name}" descongelada`);
        render();
      });

      container.querySelectorAll('[data-rec-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          store.updateTrack(track.id, { recordMode: btn.dataset.recMode });
          render();
        });
      });

      container.querySelectorAll('[data-mon-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          store.updateTrack(track.id, { monitorMode: btn.dataset.monMode });
          render();
        });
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
        patchTrackQuiet(track.id, { volume: v });
        audioEngine.syncTracksGraph();
        volVal.textContent = linearToDb(v);
      });

      const panInput = container.querySelector('#insp-pan');
      const panVal = container.querySelector('#insp-pan-val');
      panInput?.addEventListener('input', () => {
        const v = Number(panInput.value);
        patchTrackQuiet(track.id, { pan: v });
        audioEngine.syncTracksGraph();
        panVal.textContent = formatPan(v);
      });
      panInput?.addEventListener('dblclick', () => {
        panInput.value = '0';
        patchTrackQuiet(track.id, { pan: 0 });
        audioEngine.syncTracksGraph();
        panVal.textContent = 'Centro';
      });

      const transInput = container.querySelector('#insp-trans');
      const transVal = container.querySelector('#insp-trans-val');
      transInput?.addEventListener('input', () => {
        const v = Number(transInput.value);
        patchTrackQuiet(track.id, { transpose: v });
        transVal.textContent = `${v} st`;
      });
    } else {
      container.querySelector('#insp-ch-in')?.addEventListener('change', (e) => {
        store.updateTrack(track.id, { inputRoute: e.target.value });
        onToast(`Entrada: ${e.target.value}`);
      });
      container.querySelector('#insp-ch-out')?.addEventListener('change', (e) => {
        store.updateTrack(track.id, { outputRoute: e.target.value });
        onToast(`Salida: ${e.target.value}`);
      });

      const knobsHost = container.querySelector('#insp-ch-knobs');
      let volKnob = null;
      let panKnob = null;
      if (knobsHost) {
        volKnob = createKnob({
          label: 'dB',
          min: 0, max: 1, value: track.volume, defaultValue: 0.85, size: 32,
          format: (v) => linearToDbShort(v),
          onChange: (v) => {
            patchTrackQuiet(track.id, { volume: v });
            audioEngine.syncTracksGraph();
            const f = container.querySelector('#insp-ch-fader');
            const fv = container.querySelector('#insp-ch-vol-val');
            if (f) f.value = String(v);
            if (fv) fv.textContent = linearToDbShort(v);
          }
        });
        knobsHost.appendChild(volKnob.el);

        panKnob = createKnob({
          label: 'PAN',
          min: -1, max: 1, value: track.pan || 0, defaultValue: 0, bipolar: true, size: 32,
          format: (v) => formatPan(v),
          onChange: (v) => {
            patchTrackQuiet(track.id, { pan: v });
            audioEngine.syncTracksGraph();
            const p = container.querySelector('#insp-ch-pan');
            const pv = container.querySelector('#insp-ch-pan-val');
            if (p) p.value = String(v);
            if (pv) pv.textContent = formatPan(v);
          }
        });
        knobsHost.appendChild(panKnob.el);
      }

      container.querySelector('#insp-ch-fx')?.addEventListener('click', () => {
        store.state.mjReverb.bypass = !store.state.mjReverb.bypass;
        audioEngine.updateMJReverb();
        store.emit('reverbChanged');
        onToast(store.state.mjReverb.bypass ? 'MJ Reverb en Bypass' : 'MJ Reverb Activo');
        render();
      });
      container.querySelector('#insp-ch-send')?.addEventListener('click', () => {
        const nextSend = (track.reverbSend || 0) > 0 ? 0 : 0.25;
        patchTrackQuiet(track.id, { reverbSend: nextSend });
        audioEngine.syncTracksGraph();
        render();
      });

      const chFader = container.querySelector('#insp-ch-fader');
      const chVolVal = container.querySelector('#insp-ch-vol-val');
      chFader?.addEventListener('input', () => {
        const v = Number(chFader.value);
        patchTrackQuiet(track.id, { volume: v });
        audioEngine.syncTracksGraph();
        chVolVal.textContent = linearToDbShort(v);
        volKnob?.setValue(v);
      });

      const chPan = container.querySelector('#insp-ch-pan');
      const chPanVal = container.querySelector('#insp-ch-pan-val');
      chPan?.addEventListener('input', () => {
        const v = Number(chPan.value);
        patchTrackQuiet(track.id, { pan: v });
        audioEngine.syncTracksGraph();
        chPanVal.textContent = formatPan(v);
        panKnob?.setValue(v);
      });
      chPan?.addEventListener('dblclick', () => {
        chPan.value = '0';
        patchTrackQuiet(track.id, { pan: 0 });
        audioEngine.syncTracksGraph();
        chPanVal.textContent = 'Centro';
        panKnob?.setValue(0);
      });

      chMeterBar = container.querySelector('#insp-ch-vu');
      chInBar = container.querySelector('#insp-ch-in-fill');
      chPeakLabel = container.querySelector('#insp-ch-peak');
    }
  }

  store.on('meters', ({ tracks }) => {
    if (!store.state.inspectorOpen || activeSubTab !== 'channel' || !chMeterBar) return;
    const track = store.getSelectedTrack();
    if (!track) return;
    const lvl = Math.min(1, tracks.get(track.id) || 0);
    const pct = `${Math.round(lvl * 100)}%`;
    chMeterBar.style.height = pct;
    chMeterBar.dataset.zone = lvl > 0.88 ? 'hot' : lvl > 0.68 ? 'warn' : 'good';
    if (chInBar) chInBar.style.width = pct;
    if (chPeakLabel) chPeakLabel.textContent = linearToDbShort(lvl);
  });

  store.on('inspectorChanged', render);
  store.on('selectionChanged', render);
  store.on('tracksChanged', render);
  store.on('trackUpdated', () => {
    if (!isInternalUpdate) render();
  });
  store.on('catalogLoaded', render);
  store.on('reverbChanged', render);
  store.on('transportChanged', render);

  render();
  return { render };
}
