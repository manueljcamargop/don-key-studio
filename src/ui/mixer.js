import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';
import { MJReverb } from '../audio/mjreverb-core.js';
import { MJ_REVERB_PRESETS } from '../state/constants.js';
import { createKnob } from './knob.js';

export function mountMixer(container, { onToast }) {
  const meterBars = new Map();
  let masterBarL = null;
  let masterBarR = null;

  function formatSpecVal(spec, val) {
    if (spec.key === 'materialPct') return MJReverb.materialName(val);
    return `${Number(val).toFixed(spec.precision)} ${spec.units}`;
  }

  function renderReverbGraph(svgEl) {
    if (!svgEl) return;
    const p = store.state.mjReverb.params;
    const taps = MJReverb.computeEarlyTaps(p.roomWidthM, p.heightM, p.depthM, p.materialPct);
    const hr = MJReverb.materialHighRatio(p.materialPct);
    const maxMs = Math.max(400, p.preDelayMs + p.decayS * 380);
    const W = 220;
    const H = 64;
    const toX = (ms) => 8 + (Math.min(maxMs, ms) / maxMs) * (W - 16);

    const preX = toX(p.preDelayMs);
    const tailEndX = toX(p.preDelayMs + p.decayS * 320);
    const highEndX = toX(p.preDelayMs + p.decayS * hr * 320);

    const tapLines = taps.slice(0, 18).map((t) => {
      const tx = toX(p.preDelayMs + t.delayMs);
      const amp = Math.min(1, Math.hypot(t.gainL, t.gainR) * (p.earlyPct / 100) * 1.1);
      const yTop = H - 8 - amp * (H - 18);
      return `<line x1="${tx.toFixed(1)}" y1="${H - 8}" x2="${tx.toFixed(1)}" y2="${yTop.toFixed(1)}" stroke="#5aaaf0" stroke-width="1.3" opacity="0.85" />`;
    }).join('');

    svgEl.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" rx="4" fill="#181818" />
      <line x1="8" y1="${H - 8}" x2="${W - 8}" y2="${H - 8}" stroke="#333" stroke-width="1" />
      <polygon points="${preX.toFixed(1)},${H - 8} ${preX.toFixed(1)},16 ${tailEndX.toFixed(1)},${H - 8}" fill="rgba(47,143,232,0.22)" />
      <line x1="${preX.toFixed(1)}" y1="16" x2="${tailEndX.toFixed(1)}" y2="${H - 8}" stroke="#2f8fe8" stroke-width="1.6" />
      <line x1="${preX.toFixed(1)}" y1="22" x2="${highEndX.toFixed(1)}" y2="${H - 8}" stroke="#3bc14a" stroke-width="1.2" stroke-dasharray="3 2" />
      ${tapLines}
      <line x1="8" y1="${H - 8}" x2="8" y2="10" stroke="#ededed" stroke-width="2" />
      <text x="${W - 8}" y="13" fill="#8b8b8b" font-size="9" text-anchor="end">RT60 ${p.decayS.toFixed(2)}s · ${Math.round(p.roomWidthM * p.heightM * p.depthM)} m³</text>
    `;
  }

  function render() {
    meterBars.clear();
    const s = store.state;
    const rev = s.mjReverb;

    container.innerHTML = `
      <div class="mx-layout">
        <div class="mx-strips-scroll">
          <div id="mx-strips" class="mx-strips"></div>
        </div>

        <div class="mx-reverb-rack">
          <div class="dk-card-header">
            <div class="dk-card-title-group">
              <span class="th-badge midi">DSP</span>
              <span class="dk-card-title">MJ REVERB · SALA VIRTUAL (9 PERILLAS)</span>
            </div>
            <div class="mx-rev-actions">
              <select id="mx-rev-preset" class="studio-select sm" aria-label="Preset de sala MJ Reverb">
                ${MJ_REVERB_PRESETS.map((pr) => `<option value="${pr.id}" ${rev.presetId === pr.id ? 'selected' : ''}>${pr.name}</option>`).join('')}
                <option value="custom" ${rev.presetId === 'custom' ? 'selected' : ''}>Personalizado</option>
              </select>
              <button id="mx-rev-bypass" class="studio-btn sm ${rev.bypass ? 'danger' : 'accent'}">${rev.bypass ? 'Bypass ON' : 'Activo'}</button>
            </div>
          </div>

          <div class="mx-rev-top">
            <svg id="mx-rev-graph" class="mx-rev-graph" viewBox="0 0 220 64" width="220" height="64"></svg>
            <div class="mx-rev-meta">
              <div class="mx-rev-stat">Material: <strong id="mx-rev-mat">${MJReverb.materialName(rev.params.materialPct)}</strong></div>
              <div class="mx-rev-stat">Volumen: <strong id="mx-rev-vol">${Math.round(rev.params.roomWidthM * rev.params.heightM * rev.params.depthM)} m³</strong></div>
              <div class="mx-rev-stat">Motor: <strong>mjreverb-core.js</strong></div>
            </div>
          </div>

          <div id="mx-rev-knobs" class="mx-rev-knobs"></div>
        </div>
      </div>
    `;

    const stripsHost = container.querySelector('#mx-strips');

    // Track channel strips
    for (const track of s.tracks) {
      const strip = document.createElement('div');
      strip.className = `mx-strip ${track.id === s.selectedTrackId ? 'selected' : ''}`;
      strip.style.setProperty('--track-color', track.color);

      strip.innerHTML = `
        <div class="mx-strip-head">
          <div class="mx-strip-color"></div>
          <div class="mx-strip-name" title="${track.name}">${track.name}</div>
        </div>
        <div class="mx-strip-knobs"></div>
        <div class="mx-strip-ms">
          <button class="ms-btn ${track.mute ? 'active-m' : ''}" data-act="mute">M</button>
          <button class="ms-btn ${track.solo ? 'active-s' : ''}" data-act="solo">S</button>
        </div>
        <div class="mx-fader-row">
          <div class="mx-vu"><div class="mx-vu-fill"></div></div>
          <input type="range" class="mx-fader" min="0" max="1" step="0.01" value="${track.volume}" orient="vertical" aria-label="Volumen ${track.name}" />
        </div>
        <div class="mx-fader-val">${Math.round(track.volume * 100)}%</div>
      `;

      strip.addEventListener('click', (e) => {
        if (e.target.closest('button, input')) return;
        store.selectTrack(track.id);
      });

      const knobWrap = strip.querySelector('.mx-strip-knobs');
      knobWrap.appendChild(createKnob({
        label: 'PAN',
        min: -1, max: 1, value: track.pan || 0, defaultValue: 0, bipolar: true, size: 34,
        format: (v) => (Math.abs(v) < 0.04 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`),
        onChange: (v) => {
          store.updateTrack(track.id, { pan: v });
          audioEngine.syncTracksGraph();
        }
      }).el);

      knobWrap.appendChild(createKnob({
        label: 'REV',
        min: 0, max: 1, value: track.reverbSend || 0, defaultValue: 0.2, size: 34,
        format: (v) => `${Math.round(v * 100)}%`,
        onChange: (v) => {
          store.updateTrack(track.id, { reverbSend: v });
          audioEngine.syncTracksGraph();
        }
      }).el);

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

      const fader = strip.querySelector('.mx-fader');
      const faderVal = strip.querySelector('.mx-fader-val');
      fader.addEventListener('input', () => {
        const val = Number(fader.value);
        store.updateTrack(track.id, { volume: val });
        audioEngine.syncTracksGraph();
        faderVal.textContent = `${Math.round(val * 100)}%`;
      });

      meterBars.set(track.id, strip.querySelector('.mx-vu-fill'));
      stripsHost.appendChild(strip);
    }

    // Master strip
    const masterStrip = document.createElement('div');
    masterStrip.className = 'mx-strip master-strip';
    masterStrip.innerHTML = `
      <div class="mx-strip-head">
        <div class="mx-strip-color master"></div>
        <div class="mx-strip-name">MASTER</div>
      </div>
      <div class="mx-master-badge">OUT 1–2</div>
      <div class="mx-fader-row master-row">
        <div class="mx-vu"><div class="mx-vu-fill" id="mx-vu-ml"></div></div>
        <div class="mx-vu"><div class="mx-vu-fill" id="mx-vu-mr"></div></div>
        <input type="range" class="mx-fader" id="mx-master-fader" min="0" max="1.25" step="0.01" value="${s.masterVolume}" orient="vertical" aria-label="Volumen Master" />
      </div>
      <div class="mx-fader-val" id="mx-master-val">${Math.round(s.masterVolume * 100)}%</div>
    `;
    const mFader = masterStrip.querySelector('#mx-master-fader');
    const mVal = masterStrip.querySelector('#mx-master-val');
    mFader.addEventListener('input', () => {
      const v = Number(mFader.value);
      s.masterVolume = v;
      audioEngine.updateMasterVolume(v);
      mVal.textContent = `${Math.round(v * 100)}%`;
    });
    masterBarL = masterStrip.querySelector('#mx-vu-ml');
    masterBarR = masterStrip.querySelector('#mx-vu-mr');
    stripsHost.appendChild(masterStrip);

    // MJ Reverb 9 Knobs
    const revKnobsHost = container.querySelector('#mx-rev-knobs');
    const revGraph = container.querySelector('#mx-rev-graph');
    const revPresetEl = container.querySelector('#mx-rev-preset');
    const revMatEl = container.querySelector('#mx-rev-mat');
    const revVolEl = container.querySelector('#mx-rev-vol');
    const knobRefs = {};

    const syncReverbVisuals = () => {
      renderReverbGraph(revGraph);
      revMatEl.textContent = MJReverb.materialName(rev.params.materialPct);
      revVolEl.textContent = `${Math.round(rev.params.roomWidthM * rev.params.heightM * rev.params.depthM)} m³`;
    };

    for (const spec of MJReverb.SPECS) {
      const range = MJReverb.RANGES[spec.key];
      const knob = createKnob({
        label: spec.label,
        min: range.min,
        max: range.max,
        value: rev.params[spec.key],
        defaultValue: range.def,
        scale: spec.scale,
        size: 38,
        title: `${spec.name}: ${spec.desc}`,
        format: (v) => formatSpecVal(spec, v),
        onChange: (v) => {
          rev.params[spec.key] = v;
          rev.presetId = 'custom';
          revPresetEl.value = 'custom';
          audioEngine.updateMJReverb();
          syncReverbVisuals();
        }
      });
      knobRefs[spec.key] = knob;
      revKnobsHost.appendChild(knob.el);
    }

    revPresetEl.addEventListener('change', () => {
      const preset = MJ_REVERB_PRESETS.find((pr) => pr.id === revPresetEl.value);
      if (!preset) return;
      rev.presetId = preset.id;
      Object.assign(rev.params, preset.params);
      for (const [k, kb] of Object.entries(knobRefs)) {
        kb.setValue(rev.params[k]);
      }
      audioEngine.updateMJReverb();
      syncReverbVisuals();
      onToast(`MJ Reverb: ${preset.name}`);
    });

    container.querySelector('#mx-rev-bypass').addEventListener('click', () => {
      rev.bypass = !rev.bypass;
      audioEngine.updateMJReverb();
      render();
    });

    syncReverbVisuals();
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
