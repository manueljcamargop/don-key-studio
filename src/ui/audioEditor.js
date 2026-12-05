import { store } from '../state/store.js';
import { audioEngine } from '../audio/audioEngine.js';

export function mountAudioEditor(container, { onToast }) {
  function getAudioTarget() {
    const selClip = store.getSelectedClip();
    if (selClip && selClip.track.type === 'audio') return selClip;
    const selTrack = store.getSelectedTrack();
    if (selTrack && selTrack.type === 'audio') {
      return { track: selTrack, clip: selTrack.clips[0] || null };
    }
    const firstAudio = store.state.tracks.find((t) => t.type === 'audio');
    return firstAudio ? { track: firstAudio, clip: firstAudio.clips[0] || null } : null;
  }

  function render() {
    const target = getAudioTarget();
    if (!target) {
      container.innerHTML = `
        <div class="empty-panel">
          <p>Crea una pista de Audio para importar WAV/MP3/OGG o grabar directamente desde el micrófono.</p>
          <button id="ae-create-track" class="studio-btn accent">+ Crear pista de Audio</button>
        </div>
      `;
      container.querySelector('#ae-create-track')?.addEventListener('click', () => {
        store.addTrack('audio');
        audioEngine.syncTracksGraph();
        render();
      });
      return;
    }

    const { track, clip } = target;
    const buf = clip ? store.audioBuffers.get(clip.id) : null;

    container.innerHTML = `
      <div class="ae-layout">
        <div class="ae-toolbar">
          <div class="ae-tb-left">
            <span class="pr-clip-badge" style="border-left:3px solid ${track.color}">
              🎙 Audio · <strong>${track.name}</strong> ${clip ? `/ ${clip.name}` : '(sin clip seleccionado)'}
            </span>
            <button id="ae-import-btn" class="studio-btn sm accent">📂 Importar WAV / MP3 / OGG</button>
            <button id="ae-rec-btn" class="studio-btn sm ${store.state.isRecording ? 'danger' : 'rec-btn'}">
              ${store.state.isRecording ? '■ Detener grabación' : '● Grabar micrófono'}
            </button>
            <div class="ae-mic-meter" title="Nivel de entrada de micrófono">
              <div id="ae-mic-fill" class="ae-mic-fill"></div>
            </div>
            <input id="ae-file-input" type="file" accept="audio/wav,audio/mpeg,audio/ogg,.wav,.mp3,.ogg" hidden />
          </div>
          ${clip && buf ? `
            <div class="ae-tb-right">
              <button id="ae-normalize" class="studio-btn sm" title="Normalizar picos a -1 dBFS">Normalizar</button>
              <button id="ae-reverse" class="studio-btn sm ${clip.reversed ? 'accent' : ''}" title="Invertir reproducción de la onda">⇄ Invertir</button>
            </div>
          ` : ''}
        </div>

        ${clip && buf ? `
          <div class="ae-editor-body">
            <div class="ae-wave-wrap">
              <canvas id="ae-wave-canvas" width="960" height="128" class="ae-wave-canvas"></canvas>
              <div class="ae-wave-meta">
                <span>Duración: ${buf.duration.toFixed(2)} s · ${buf.sampleRate} Hz · ${buf.numberOfChannels} ch</span>
                <span>${clip.reversed ? 'INVERTIDO · ' : ''}Ganancia: ${(clip.gainDb || 0).toFixed(1)} dB · Fade-In: ${(clip.fadeInSec || 0).toFixed(2)}s · Fade-Out: ${(clip.fadeOutSec || 0).toFixed(2)}s</span>
              </div>
            </div>
            <div class="ae-controls-row">
              <label class="ae-slider-box">
                <span>GANANCIA (dB)</span>
                <input id="ae-gain" type="range" min="-24" max="12" step="0.5" value="${clip.gainDb || 0}" class="studio-range" />
                <strong id="ae-gain-val">${(clip.gainDb || 0).toFixed(1)} dB</strong>
              </label>
              <label class="ae-slider-box">
                <span>FADE-IN (s)</span>
                <input id="ae-fadein" type="range" min="0" max="${Math.min(5, buf.duration / 2).toFixed(2)}" step="0.05" value="${clip.fadeInSec || 0}" class="studio-range" />
                <strong id="ae-fadein-val">${(clip.fadeInSec || 0).toFixed(2)} s</strong>
              </label>
              <label class="ae-slider-box">
                <span>FADE-OUT (s)</span>
                <input id="ae-fadeout" type="range" min="0" max="${Math.min(5, buf.duration / 2).toFixed(2)}" step="0.05" value="${clip.fadeOutSec || 0}" class="studio-range" />
                <strong id="ae-fadeout-val">${(clip.fadeOutSec || 0).toFixed(2)} s</strong>
              </label>
            </div>
          </div>
        ` : `
          <div id="ae-dropzone" class="ae-dropzone">
            <div class="ae-dz-title">Arrastra aquí un archivo WAV, MP3 u OGG</div>
            <div class="ae-dz-sub">o usa "Importar" / "Grabar micrófono" para añadir audio a <strong>${track.name}</strong></div>
          </div>
        `}
      </div>
    `;

    const fileInput = container.querySelector('#ae-file-input');
    const importFile = async (file) => {
      if (!file) return;
      try {
        const decoded = await audioEngine.decodeAudioFile(file);
        store.addAudioClip(track.id, decoded, {
          name: file.name,
          startBeat: store.snapBeat(store.state.playheadBeat)
        });
        onToast(`Audio "${file.name}" cargado (${decoded.duration.toFixed(1)} s)`);
        render();
      } catch (err) {
        onToast('Error decodificando audio: ' + err.message, 'error');
      }
    };

    container.querySelector('#ae-import-btn')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      fileInput.value = '';
      importFile(f);
    });

    const dz = container.querySelector('#ae-dropzone');
    if (dz) {
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        importFile(e.dataTransfer?.files?.[0]);
      });
    }

    container.querySelector('#ae-rec-btn')?.addEventListener('click', async () => {
      if (store.state.isRecording) {
        audioEngine.stopRecording();
        onToast('Grabación finalizada.');
      } else {
        try {
          store.updateTrack(track.id, { armed: true });
          await audioEngine.startRecording(track.id);
          onToast(`Grabando desde micrófono en "${track.name}"…`);
        } catch (err) {
          onToast(err.message || 'No se pudo acceder al micrófono.', 'error');
        }
      }
      render();
    });

    if (clip && buf) {
      const drawWaveform = () => {
        const canvas = container.querySelector('#ae-wave-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        ctx.fillStyle = '#181818';
        ctx.fillRect(0, 0, w, h);

        // Center line
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();

        const data = buf.getChannelData(0);
        const gainLin = Math.pow(10, (clip.gainDb || 0) / 20);
        const step = Math.max(1, Math.floor(data.length / w));
        const mid = h / 2;

        ctx.strokeStyle = track.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let x = 0; x < w; x++) {
          const start = x * step;
          let min = 1;
          let max = -1;
          const end = Math.min(data.length, start + step);
          for (let j = start; j < end; j += Math.max(1, Math.floor(step / 24))) {
            const sample = clip.reversed ? data[data.length - 1 - j] : data[j];
            const v = Math.max(-1, Math.min(1, sample * gainLin));
            if (v < min) min = v;
            if (v > max) max = v;
          }
          ctx.moveTo(x + 0.5, mid + min * mid * 0.92);
          ctx.lineTo(x + 0.5, mid + max * mid * 0.92);
        }
        ctx.stroke();

        // Fade-In & Fade-Out visual envelopes
        const fiPx = Math.min(w * 0.5, ((clip.fadeInSec || 0) / buf.duration) * w);
        const foPx = Math.min(w * 0.5, ((clip.fadeOutSec || 0) / buf.duration) * w);

        if (fiPx > 1) {
          ctx.fillStyle = 'rgba(47, 143, 232, 0.22)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(fiPx, 0);
          ctx.lineTo(0, h);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#5aaaf0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, h);
          ctx.lineTo(fiPx, 0);
          ctx.stroke();
        }
        if (foPx > 1) {
          ctx.fillStyle = 'rgba(47, 143, 232, 0.22)';
          ctx.beginPath();
          ctx.moveTo(w, 0);
          ctx.lineTo(w - foPx, 0);
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#5aaaf0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(w - foPx, 0);
          ctx.lineTo(w, h);
          ctx.stroke();
        }
      };

      const gainEl = container.querySelector('#ae-gain');
      const fiEl = container.querySelector('#ae-fadein');
      const foEl = container.querySelector('#ae-fadeout');

      gainEl.addEventListener('input', () => {
        clip.gainDb = Number(gainEl.value);
        container.querySelector('#ae-gain-val').textContent = `${clip.gainDb.toFixed(1)} dB`;
        drawWaveform();
      });
      fiEl.addEventListener('input', () => {
        clip.fadeInSec = Number(fiEl.value);
        container.querySelector('#ae-fadein-val').textContent = `${clip.fadeInSec.toFixed(2)} s`;
        drawWaveform();
      });
      foEl.addEventListener('input', () => {
        clip.fadeOutSec = Number(foEl.value);
        container.querySelector('#ae-fadeout-val').textContent = `${clip.fadeOutSec.toFixed(2)} s`;
        drawWaveform();
      });

      container.querySelector('#ae-normalize')?.addEventListener('click', () => {
        if (audioEngine.normalizeClipBuffer(clip.id, -1.0)) {
          clip.gainDb = 0;
          onToast('Clip normalizado a -1.0 dBFS');
          store.emit('tracksChanged');
          render();
        }
      });

      container.querySelector('#ae-reverse')?.addEventListener('click', () => {
        clip.reversed = !clip.reversed;
        onToast(clip.reversed ? 'Clip invertido (Reverse)' : 'Dirección original restaurada');
        store.emit('tracksChanged');
        render();
      });

      drawWaveform();
    }
  }

  store.on('selectionChanged', () => {
    if (store.state.activeBottomTab === 'audio') render();
  });
  store.on('recordingFinished', () => {
    if (store.state.activeBottomTab === 'audio') render();
  });
  store.on('transportChanged', () => {
    if (store.state.activeBottomTab === 'audio') render();
  });
  store.on('meters', ({ mic }) => {
    const fill = container.querySelector('#ae-mic-fill');
    if (fill) fill.style.width = `${Math.round((mic || 0) * 100)}%`;
  });

  return { render };
}
