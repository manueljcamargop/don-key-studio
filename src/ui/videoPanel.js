import { store } from '../state/store.js';
import { videoEngine } from '../video/videoEngine.js';
import { MISSION_VIDEOS } from '../state/constants.js';
import { downloadBlob } from '../io/projectIO.js';

export function mountVideoSystem(dockEl, floatingEl, tabContainerEl, { onToast }) {
  let floatingPos = { x: Math.max(260, window.innerWidth - 390), y: 74 };
  let compressedResult = null;
  let compressing = false;
  let compressProgress = 0;

  function renderMonitorHost() {
    const v = store.state.video;
    const videoEl = videoEngine.getVideoElement();

    dockEl.classList.toggle('hidden', v.mode !== 'docked');
    floatingEl.classList.toggle('hidden', v.mode !== 'floating');

    const buildMonitorMarkup = (isFloat) => `
      <div class="vm-header ${isFloat ? 'draggable' : ''}">
        <span class="vm-title">🎬 ${v.name || 'Monitor de Video'}</span>
        <div class="vm-btns">
          <button class="icon-btn xs" data-vm="toggle-mode" title="${isFloat ? 'Acoplar al lateral' : 'Desacoplar ventana flotante'}">${isFloat ? '◧' : '⧉'}</button>
          <button class="icon-btn xs" data-vm="close" title="Ocultar monitor">✕</button>
        </div>
      </div>
      <div class="vm-stage"></div>
      <div class="vm-footer">
        <span class="vm-time" id="vm-tc">Offset: ${(v.offsetSec || 0).toFixed(2)}s</span>
        <label class="vm-mute-lbl">
          <input type="checkbox" data-vm="mute" ${v.muted ? 'checked' : ''} /> Silenciar audio original
        </label>
      </div>
    `;

    const targetHost = v.mode === 'floating' ? floatingEl : v.mode === 'docked' ? dockEl : null;
    if (!targetHost) return;

    targetHost.innerHTML = buildMonitorMarkup(v.mode === 'floating');
    const stage = targetHost.querySelector('.vm-stage');
    if (v.url) {
      stage.appendChild(videoEl);
    } else {
      stage.innerHTML = `<div class="vm-empty">Sin video cargado.<br/>Elige Misión 01–04 o carga un archivo WebM / MP4.</div>`;
    }

    if (v.mode === 'floating') {
      floatingEl.style.left = `${floatingPos.x}px`;
      floatingEl.style.top = `${floatingPos.y}px`;
      const header = floatingEl.querySelector('.vm-header');
      header.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        const sx = e.clientX - floatingPos.x;
        const sy = e.clientY - floatingPos.y;
        const onMove = (ev) => {
          floatingPos.x = Math.max(8, Math.min(window.innerWidth - 320, ev.clientX - sx));
          floatingPos.y = Math.max(54, Math.min(window.innerHeight - 220, ev.clientY - sy));
          floatingEl.style.left = `${floatingPos.x}px`;
          floatingEl.style.top = `${floatingPos.y}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    targetHost.querySelector('[data-vm="toggle-mode"]').addEventListener('click', () => {
      videoEngine.setMode(v.mode === 'floating' ? 'docked' : 'floating');
    });
    targetHost.querySelector('[data-vm="close"]').addEventListener('click', () => {
      videoEngine.setMode('hidden');
    });
    targetHost.querySelector('[data-vm="mute"]').addEventListener('change', (e) => {
      videoEngine.setMuted(e.target.checked);
    });
  }

  function renderTab() {
    const v = store.state.video;
    tabContainerEl.innerHTML = `
      <div class="vp-grid">
        <div class="dk-card vp-card">
          <div class="dk-card-header">
            <span class="dk-card-title">ESCENAS MUDAS SYNTH FX (WEBM VP9 · 1 CLIC)</span>
            <div class="vp-mode-btns">
              <button id="vp-dock-btn" class="studio-btn xs ${v.mode === 'docked' ? 'accent' : ''}">Acoplado</button>
              <button id="vp-float-btn" class="studio-btn xs ${v.mode === 'floating' ? 'accent' : ''}">Flotante</button>
              <button id="vp-hide-btn" class="studio-btn xs ${v.mode === 'hidden' ? 'accent' : ''}">Oculto</button>
            </div>
          </div>

          <div class="vp-missions-grid">
            ${MISSION_VIDEOS.map((m) => `
              <button type="button" class="vp-mission-btn ${v.missionId === m.id ? 'active' : ''}" data-mission="${m.id}">
                <strong>${m.short}</strong>
                <span>${m.label.replace(/^Misión \d+ · /, '')}</span>
              </button>
            `).join('')}
          </div>

          <div class="vp-sync-controls">
            <button id="vp-load-local" class="studio-btn sm accent">📂 Cargar WebM / MP4 local</button>
            ${v.url ? `<button id="vp-clear" class="studio-btn sm danger">Quitar video</button>` : ''}
            <label class="tl-inline-label">
              Offset (s):
              <input id="vp-offset" type="number" step="0.05" value="${(v.offsetSec || 0).toFixed(2)}" class="studio-input xs" />
            </label>
            <label class="vp-check-lbl">
              <input id="vp-mute" type="checkbox" ${v.muted ? 'checked' : ''} /> Silenciar audio original
            </label>
            <input id="vp-local-input" type="file" accept="video/webm,video/mp4,.webm,.mp4" hidden />
          </div>
        </div>

        <div class="dk-card vp-card">
          <div class="dk-card-header">
            <span class="dk-card-title">COMPRESOR WEBM LIGERO EN NAVEGADOR (VP9/VP8)</span>
            <span class="dk-card-hint">Optimiza videos MP4/WebM para trabajo fluido en DAW</span>
          </div>

          <div class="vp-comp-body">
            <div class="vp-comp-row">
              <label class="tl-inline-label">
                Ancho máx.
                <select id="vp-comp-width" class="studio-select sm">
                  <option value="480">480 px (Ultra ligero)</option>
                  <option value="640" selected>640 px (Recomendado)</option>
                  <option value="768">768 px (HD ligero)</option>
                </select>
              </label>
              <label class="tl-inline-label">
                Bitrate
                <select id="vp-comp-br" class="studio-select sm">
                  <option value="250000">250 kbps</option>
                  <option value="450000" selected>450 kbps</option>
                  <option value="800000">800 kbps</option>
                </select>
              </label>
              <button id="vp-comp-pick" class="studio-btn sm accent" ${compressing ? 'disabled' : ''}>
                ${compressing ? `Comprimiendo ${Math.round(compressProgress * 100)}%…` : '⚡ Elegir video y comprimir'}
              </button>
              <input id="vp-comp-input" type="file" accept="video/*" hidden />
            </div>

            <div class="vp-progress-track">
              <div id="vp-progress-bar" class="vp-progress-bar" style="width:${Math.round(compressProgress * 100)}%"></div>
            </div>

            ${compressedResult ? `
              <div class="vp-comp-result">
                <span>Listo (${compressedResult.width}×${compressedResult.height}): <strong>${(compressedResult.originalSize / 1024).toFixed(0)} KB → ${(compressedResult.compressedSize / 1024).toFixed(0)} KB</strong></span>
                <div class="vp-comp-actions">
                  <button id="vp-comp-use" class="studio-btn xs accent">Usar en pista</button>
                  <button id="vp-comp-dl" class="studio-btn xs">Descargar .webm</button>
                </div>
              </div>
            ` : `
              <div class="vp-comp-tip">Procesamiento 100 % local en tu navegador (sin subir archivos a servidores).</div>
            `}
          </div>
        </div>
      </div>
    `;

    tabContainerEl.querySelector('#vp-dock-btn').addEventListener('click', () => videoEngine.setMode('docked'));
    tabContainerEl.querySelector('#vp-float-btn').addEventListener('click', () => videoEngine.setMode('floating'));
    tabContainerEl.querySelector('#vp-hide-btn').addEventListener('click', () => videoEngine.setMode('hidden'));

    tabContainerEl.querySelectorAll('.vp-mission-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await videoEngine.loadMission(btn.dataset.mission);
          onToast(`Video sincronizado: ${store.state.video.name}`);
        } catch (err) {
          onToast(err.message, 'error');
        }
      });
    });

    const localInput = tabContainerEl.querySelector('#vp-local-input');
    tabContainerEl.querySelector('#vp-load-local').addEventListener('click', () => localInput.click());
    localInput.addEventListener('change', async () => {
      const f = localInput.files?.[0];
      localInput.value = '';
      if (!f) return;
      try {
        await videoEngine.loadFile(f);
        onToast(`Video "${f.name}" cargado`);
      } catch (err) {
        onToast(err.message, 'error');
      }
    });

    tabContainerEl.querySelector('#vp-clear')?.addEventListener('click', () => {
      videoEngine.clearVideo();
      onToast('Pista de video limpiada');
    });

    tabContainerEl.querySelector('#vp-offset').addEventListener('change', (e) => {
      videoEngine.setOffset(Number(e.target.value) || 0);
    });

    tabContainerEl.querySelector('#vp-mute').addEventListener('change', (e) => {
      videoEngine.setMuted(e.target.checked);
    });

    // In-browser WebM Compressor
    const compInput = tabContainerEl.querySelector('#vp-comp-input');
    tabContainerEl.querySelector('#vp-comp-pick').addEventListener('click', () => compInput.click());
    compInput.addEventListener('change', async () => {
      const f = compInput.files?.[0];
      compInput.value = '';
      if (!f) return;
      const maxWidth = Number(tabContainerEl.querySelector('#vp-comp-width').value);
      const videoBitsPerSecond = Number(tabContainerEl.querySelector('#vp-comp-br').value);
      compressing = true;
      compressProgress = 0;
      compressedResult = null;
      renderTab();
      try {
        const res = await videoEngine.compressToWebM(f, {
          maxWidth,
          videoBitsPerSecond,
          onProgress: (p) => {
            compressProgress = p;
            const bar = tabContainerEl.querySelector('#vp-progress-bar');
            const btn = tabContainerEl.querySelector('#vp-comp-pick');
            if (bar) bar.style.width = `${Math.round(p * 100)}%`;
            if (btn) btn.textContent = `Comprimiendo ${Math.round(p * 100)}%…`;
          }
        });
        compressedResult = { ...res, name: f.name.replace(/\.[^.]+$/, '') + '_ligero.webm' };
        onToast(`Video comprimido a WebM (${(res.compressedSize / 1024).toFixed(0)} KB)`);
      } catch (err) {
        onToast(err.message || 'Error comprimiendo video', 'error');
      } finally {
        compressing = false;
        renderTab();
      }
    });

    tabContainerEl.querySelector('#vp-comp-dl')?.addEventListener('click', () => {
      if (compressedResult) downloadBlob(compressedResult.blob, compressedResult.name);
    });
    tabContainerEl.querySelector('#vp-comp-use')?.addEventListener('click', async () => {
      if (!compressedResult) return;
      const file = new File([compressedResult.blob], compressedResult.name, { type: 'video/webm' });
      await videoEngine.loadFile(file);
      onToast(`Video comprimido "${compressedResult.name}" cargado en la pista`);
    });
  }

  store.on('videoChanged', () => {
    renderMonitorHost();
    if (store.state.activeBottomTab === 'video') renderTab();
  });
  store.on('videoModeChanged', () => {
    renderMonitorHost();
    if (store.state.activeBottomTab === 'video') renderTab();
  });

  renderMonitorHost();
  return { renderTab, renderMonitorHost };
}
