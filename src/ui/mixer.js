import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';

function linearToDbText(lin) {
  if (!lin || lin <= 0.001) return '-∞';
  const db = 20 * Math.log10(lin);
  return (db >= 0 ? '+' : '') + db.toFixed(1);
}

function formatPanText(v) {
  if (Math.abs(v) < 0.04) return 'C';
  return v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`;
}

const DB_SCALE_HTML = `
  <div class="mx-db-scale" aria-hidden="true">
    <span>+6</span>
    <span>0</span>
    <span>-12</span>
    <span>-24</span>
    <span>-48</span>
  </div>
`;

export function mountMixer(container, { onToast }) {
  const meterBars = new Map();
  let masterBarL = null;
  let masterBarR = null;

  function render() {
    meterBars.clear();
    const s = store.state;
    const rev = s.mjReverb;

    container.innerHTML = `
      <div class="mx-layout">
        <div class="mx-strips-scroll">
          <div id="mx-strips" class="mx-strips"></div>
        </div>
      </div>
    `;

    const stripsHost = container.querySelector('#mx-strips');

    // Track channel strips (MorningDAW 1.9.1 style)
    for (const track of s.tracks) {
      const strip = document.createElement('div');
      strip.className = `mx-strip ${track.id === s.selectedTrackId ? 'selected' : ''}`;
      strip.style.setProperty('--track-color', track.color);

      const soundLabel = track.type === 'midi'
        ? (store.getSound(track.soundIndex)?.name || 'Don-Key GM')
        : 'Audio';
      const defaultIn = track.type === 'midi' ? 'MIDI All' : 'Mic 1/2';

      strip.innerHTML = `
        <div class="mx-md-head">
          <div class="mx-strip-name" title="${track.name}">${track.name}</div>
          <div class="mx-strip-sub" title="${soundLabel}">${soundLabel}</div>
        </div>

        <div class="mx-md-routing">
          <select class="mx-md-route-sel" data-route="in" title="Entrada de pista" aria-label="Entrada ${track.name}">
            <option value="${defaultIn}" selected>Ent: ${defaultIn}</option>
            <option value="Sin entrada">Ent: Ninguna</option>
          </select>
          <select class="mx-md-route-sel" data-route="out" title="Salida de pista" aria-label="Salida ${track.name}">
            <option value="Master" selected>Sal: Master</option>
            <option value="Out 1/2">Sal: Out 1/2</option>
          </select>
          <button type="button" class="mx-md-slot-btn" data-act="fx" title="Insertar efecto (próximamente)">+ FX</button>
          <button type="button" class="mx-md-slot-btn" data-act="send-toggle" title="Envíos auxiliares (próximamente)">+ Envío</button>
        </div>

        <div class="mx-md-pan-block">
          <input type="range" class="mx-md-pan-slider" min="-1" max="1" step="0.02" value="${track.pan || 0}" aria-label="Panorama ${track.name}" />
          <div class="mx-md-readout-row">
            <span class="mx-fader-val">${linearToDbText(track.volume)}</span>
            <span class="mx-md-pan-val">${formatPanText(track.pan || 0)}</span>
          </div>
        </div>

        <div class="mx-fader-row">
          ${DB_SCALE_HTML}
          <input type="range" class="mx-fader" min="0" max="1" step="0.01" value="${track.volume}" orient="vertical" aria-label="Volumen ${track.name}" />
          <div class="mx-vu"><div class="mx-vu-fill"></div></div>
        </div>

        <div class="mx-strip-ms">
          <button class="ms-btn ${track.mute ? 'active-m' : ''}" data-act="mute" title="Silenciar">M</button>
          <button class="ms-btn ${track.solo ? 'active-s' : ''}" data-act="solo" title="Solo">S</button>
          <button class="ms-btn ${track.armed ? 'active-r' : ''}" data-act="arm" title="Armar para grabar (R)">R</button>
        </div>
      `;

      strip.addEventListener('click', (e) => {
        if (e.target.closest('button, input, select')) return;
        store.selectTrack(track.id);
      });

      strip.querySelector('[data-act="fx"]')?.addEventListener('click', () => {
        onToast(`Inserts FX en "${track.name}": disponible en próxima actualización`);
      });

      strip.querySelector('[data-act="send-toggle"]')?.addEventListener('click', () => {
        onToast(`Envíos en "${track.name}": disponible en próxima actualización`);
      });

      const panSlider = strip.querySelector('.mx-md-pan-slider');
      const panValEl = strip.querySelector('.mx-md-pan-val');
      panSlider.addEventListener('input', () => {
        const v = Number(panSlider.value);
        store.updateTrack(track.id, { pan: v });
        audioEngine.syncTracksGraph();
        panValEl.textContent = formatPanText(v);
      });
      panSlider.addEventListener('dblclick', () => {
        panSlider.value = '0';
        store.updateTrack(track.id, { pan: 0 });
        audioEngine.syncTracksGraph();
        panValEl.textContent = 'C';
      });

      strip.querySelector('[data-act="mute"]').addEventListener('click', () => {
        store.updateTrack(track.id, { mute: !track.mute });
        audioEngine.syncTracksGraph();
        render();
      });
      strip.querySelector('[data-act="solo"]').addEventListener('click', () => {
        store.updateTrack(track.id, { solo: !track.solo });
        audioEngine.syncTracksGraph();
        render();
      });
      strip.querySelector('[data-act="arm"]').addEventListener('click', () => {
        store.updateTrack(track.id, { armed: !track.armed });
        render();
      });

      const fader = strip.querySelector('.mx-fader');
      const faderVal = strip.querySelector('.mx-fader-val');
      fader.addEventListener('input', () => {
        const val = Number(fader.value);
        store.updateTrack(track.id, { volume: val });
        audioEngine.syncTracksGraph();
        faderVal.textContent = linearToDbText(val);
      });

      meterBars.set(track.id, strip.querySelector('.mx-vu-fill'));
      stripsHost.appendChild(strip);
    }

    // Master strip (MorningDAW 1.9.1 warm amber style)
    const masterStrip = document.createElement('div');
    masterStrip.className = 'mx-strip master-strip';
    masterStrip.innerHTML = `
      <div class="mx-md-head master-head">
        <div class="mx-strip-name">Máster</div>
        <div class="mx-strip-sub">Channel 1/2</div>
      </div>

      <div class="mx-md-routing">
        <div class="mx-md-master-pill">MASTER</div>
        <button type="button" id="mx-master-fx-btn" class="mx-md-fx-btn" title="MJ Reverb Aux">${rev.bypass ? 'FX Off' : '+ FX (MJ)'}</button>
      </div>

      <div class="mx-md-pan-block">
        <div class="mx-md-readout-row">
          <span class="mx-fader-val" id="mx-master-val">${linearToDbText(s.masterVolume)}</span>
          <span class="mx-md-pan-val">OUT 1–2</span>
        </div>
      </div>

      <div class="mx-fader-row master-row">
        ${DB_SCALE_HTML}
        <input type="range" class="mx-fader" id="mx-master-fader" min="0" max="1.25" step="0.01" value="${s.masterVolume}" orient="vertical" aria-label="Volumen Master" />
        <div class="mx-vu"><div class="mx-vu-fill" id="mx-vu-ml"></div></div>
        <div class="mx-vu"><div class="mx-vu-fill" id="mx-vu-mr"></div></div>
      </div>

      <div class="mx-strip-ms">
        <span class="mx-md-master-foot">dB</span>
      </div>
    `;
    const mFader = masterStrip.querySelector('#mx-master-fader');
    const mVal = masterStrip.querySelector('#mx-master-val');
    mFader.addEventListener('input', () => {
      const v = Number(mFader.value);
      s.masterVolume = v;
      audioEngine.updateMasterVolume(v);
      mVal.textContent = linearToDbText(v);
    });
    masterStrip.querySelector('#mx-master-fx-btn')?.addEventListener('click', () => {
      rev.bypass = !rev.bypass;
      audioEngine.updateMJReverb();
      render();
    });
    masterBarL = masterStrip.querySelector('#mx-vu-ml');
    masterBarR = masterStrip.querySelector('#mx-vu-mr');
    stripsHost.appendChild(masterStrip);
  }

  function updateMeters({ tracks, master }) {
    if (store.state.activeBottomTab !== 'mixer') return;
    for (const [id, bar] of meterBars.entries()) {
      const lvl = Math.min(1, tracks.get(id) || 0);
      bar.style.height = `${Math.round(lvl * 100)}%`;
      bar.dataset.zone = lvl > 0.88 ? 'hot' : lvl > 0.68 ? 'warn' : 'good';
    }
    if (masterBarL) {
      const l = Math.min(1, master.l || 0);
      masterBarL.style.height = `${Math.round(l * 100)}%`;
      masterBarL.dataset.zone = l > 0.88 ? 'hot' : l > 0.68 ? 'warn' : 'good';
    }
    if (masterBarR) {
      const r = Math.min(1, master.r || 0);
      masterBarR.style.height = `${Math.round(r * 100)}%`;
      masterBarR.dataset.zone = r > 0.88 ? 'hot' : r > 0.68 ? 'warn' : 'good';
    }
  }

  store.on('tracksChanged', () => {
    if (store.state.activeBottomTab === 'mixer') render();
  });
  store.on('selectionChanged', () => {
    if (store.state.activeBottomTab === 'mixer') render();
  });
  store.on('reverbChanged', () => {
    if (store.state.activeBottomTab === 'mixer') render();
  });
  store.on('meters', updateMeters);

  return { render };
}
