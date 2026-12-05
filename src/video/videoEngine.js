import { store } from '../state/store.js';
import { MISSION_VIDEOS } from '../state/constants.js';

export class VideoEngine {
  constructor() {
    this.videoEl = document.createElement('video');
    this.videoEl.className = 'sync-video-el';
    this.videoEl.playsInline = true;
    this.videoEl.preload = 'auto';
    this.videoEl.muted = true;
    this.objectUrl = null;
    this.lastSyncAt = 0;
    this.thumbRunId = 0;

    store.on('playhead', (beat) => this.syncToBeat(beat, false));
    store.on('transportChanged', () => this.onTransportChange());
  }

  getVideoElement() {
    return this.videoEl;
  }

  beatToVideoTime(beat) {
    const secPerBeat = 60 / store.state.bpm;
    const dawSec = beat * secPerBeat;
    return dawSec - (store.state.video.offsetSec || 0);
  }

  syncToBeat(beat, force = false) {
    const v = store.state.video;
    if (!v.url || !this.videoEl.readyState || !isFinite(this.videoEl.duration)) return;

    const target = this.beatToVideoTime(beat);
    this.videoEl.muted = Boolean(v.muted);

    if (target < 0 || target > this.videoEl.duration) {
      if (!this.videoEl.paused) this.videoEl.pause();
      if (target < 0 && this.videoEl.currentTime > 0.05) {
        this.videoEl.currentTime = 0;
      }
      return;
    }

    if (store.state.isPlaying) {
      const drift = Math.abs(this.videoEl.currentTime - target);
      const now = performance.now();
      if (force || (drift > 0.14 && now - this.lastSyncAt > 180)) {
        this.videoEl.currentTime = target;
        this.lastSyncAt = now;
      }
      if (this.videoEl.paused) {
        this.videoEl.play().catch(() => {});
      }
    } else {
      if (!this.videoEl.paused) this.videoEl.pause();
      if (force || Math.abs(this.videoEl.currentTime - target) > 0.04) {
        this.videoEl.currentTime = target;
      }
    }
  }

  onTransportChange() {
    if (!store.state.video.url) return;
    if (store.state.isPlaying) {
      this.syncToBeat(store.state.playheadBeat, true);
    } else {
      if (!this.videoEl.paused) this.videoEl.pause();
      this.syncToBeat(store.state.playheadBeat, true);
    }
  }

  async loadUrl(url, { name = 'Video', missionId = null, isObjectUrl = false } = {}) {
    const v = store.state.video;
    const prevObjectUrl = this.objectUrl;

    let mediaUrl = url;
    let ownsObjectUrl = isObjectUrl;
    let diagInfo = 'direct';

    if (!isObjectUrl) {
      const resolved = new URL(url, window.location.href).href;
      try {
        const resp = await fetch(resolved, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        const fallbackMime = resolved.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'video/webm';
        const headerMime = resp.headers.get('content-type');
        const mime = headerMime && headerMime.startsWith('video/') ? headerMime.split(';')[0] : fallbackMime;
        mediaUrl = URL.createObjectURL(new Blob([buf], { type: mime }));
        ownsObjectUrl = true;
        diagInfo = `blob:${mime}:${buf.byteLength}B`;
      } catch (fetchErr) {
        console.warn('[VideoEngine] fetch fallback to direct URL:', fetchErr);
        mediaUrl = resolved;
        ownsObjectUrl = false;
        diagInfo = `direct:${fetchErr.message}`;
      }
    }

    try {
      await new Promise((resolve, reject) => {
        const onLoaded = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          const err = this.videoEl.error;
          console.error('[VideoEngine] load error:', { url: mediaUrl, diagInfo, code: err?.code, message: err?.message });
          cleanup();
          reject(new Error(`No se pudo cargar "${name}" (código ${err?.code || '?'}: ${err?.message || 'sin detalle'} · ${diagInfo})`));
        };
        const cleanup = () => {
          this.videoEl.removeEventListener('loadedmetadata', onLoaded);
          this.videoEl.removeEventListener('error', onError);
        };
        this.videoEl.addEventListener('loadedmetadata', onLoaded);
        this.videoEl.addEventListener('error', onError);
        this.videoEl.src = mediaUrl;
        this.videoEl.load();
      });
    } catch (err) {
      if (ownsObjectUrl && !isObjectUrl) URL.revokeObjectURL(mediaUrl);
      throw err;
    }

    if (prevObjectUrl && prevObjectUrl !== mediaUrl) {
      URL.revokeObjectURL(prevObjectUrl);
    }
    this.objectUrl = ownsObjectUrl ? mediaUrl : null;

    v.url = mediaUrl;
    v.name = name;
    v.missionId = missionId;
    v.duration = isFinite(this.videoEl.duration) ? this.videoEl.duration : 0;
    v.thumbnails = [];
    if (v.mode === 'hidden') v.mode = 'docked';

    this.videoEl.muted = Boolean(v.muted);
    this.syncToBeat(store.state.playheadBeat, true);
    store.emit('videoChanged', v);
    this.generateThumbnails(mediaUrl, v.duration);
  }

  async loadFile(file) {
    const url = URL.createObjectURL(file);
    await this.loadUrl(url, { name: file.name, missionId: null, isObjectUrl: true });
  }

  async loadMission(missionId) {
    const m = MISSION_VIDEOS.find((x) => x.id === missionId);
    if (!m) return;
    await this.loadUrl(m.url, { name: m.label, missionId: m.id, isObjectUrl: false });
  }

  clearVideo() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.videoEl.pause();
    this.videoEl.removeAttribute('src');
    this.videoEl.load();
    Object.assign(store.state.video, {
      url: null,
      name: '',
      missionId: null,
      duration: 0,
      offsetSec: 0,
      thumbnails: [],
      mode: 'hidden'
    });
    store.emit('videoChanged', store.state.video);
  }

  setOffset(offsetSec) {
    store.state.video.offsetSec = Number(offsetSec) || 0;
    this.syncToBeat(store.state.playheadBeat, true);
    store.emit('videoChanged', store.state.video);
  }

  setMuted(muted) {
    store.state.video.muted = Boolean(muted);
    this.videoEl.muted = Boolean(muted);
    store.emit('videoChanged', store.state.video);
  }

  setMode(mode) {
    store.state.video.mode = mode;
    store.emit('videoModeChanged', mode);
  }

  async generateThumbnails(url, duration, count = 12) {
    if (!duration || !isFinite(duration) || duration <= 0) return;
    const runId = ++this.thumbRunId;
    const probe = document.createElement('video');
    probe.muted = true;
    probe.playsInline = true;
    probe.src = url;

    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 54;
    const ctx = canvas.getContext('2d');

    try {
      await new Promise((res, rej) => {
        probe.onloadeddata = res;
        probe.onerror = rej;
      });
      const thumbs = [];
      for (let i = 0; i < count; i++) {
        if (runId !== this.thumbRunId) return;
        const t = Math.min(duration - 0.05, (i / count) * duration + 0.02);
        await new Promise((res) => {
          const onSeeked = () => {
            probe.removeEventListener('seeked', onSeeked);
            res();
          };
          probe.addEventListener('seeked', onSeeked);
          probe.currentTime = Math.max(0, t);
        });
        ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
        thumbs.push(canvas.toDataURL('image/jpeg', 0.6));
      }
      if (runId === this.thumbRunId) {
        store.state.video.thumbnails = thumbs;
        store.emit('videoThumbsReady', thumbs);
      }
    } catch (err) {
      console.warn('[VideoEngine] Miniaturas omitidas:', err);
    } finally {
      probe.src = '';
    }
  }

  /**
   * In-browser lightweight WebM VP9/VP8 video compressor using Canvas captureStream + MediaRecorder.
   */
  async compressToWebM(file, { maxWidth = 640, fps = 20, videoBitsPerSecond = 450000, onProgress = null } = {}) {
    const srcUrl = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.src = srcUrl;

    try {
      await new Promise((res, rej) => {
        v.onloadedmetadata = res;
        v.onerror = () => rej(new Error('No se pudo leer el video a comprimir.'));
      });

      const scale = Math.min(1, maxWidth / (v.videoWidth || maxWidth));
      const w = Math.max(160, Math.round((v.videoWidth || 640) * scale / 2) * 2);
      const h = Math.max(90, Math.round((v.videoHeight || 360) * scale / 2) * 2);

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      const mimeCandidates = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
      if (!mimeType) throw new Error('Este navegador no soporta grabación MediaRecorder a WebM.');

      const stream = canvas.captureStream(fps);
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond });
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const done = new Promise((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
        recorder.onerror = (e) => reject(e.error || new Error('Error al comprimir WebM'));
      });

      recorder.start(250);
      v.currentTime = 0;
      await v.play();

      let active = true;
      const draw = () => {
        if (!active) return;
        ctx.drawImage(v, 0, 0, w, h);
        if (onProgress && isFinite(v.duration) && v.duration > 0) {
          onProgress(Math.min(0.99, v.currentTime / v.duration));
        }
        if (!v.ended && !v.paused) {
          requestAnimationFrame(draw);
        }
      };
      requestAnimationFrame(draw);

      await new Promise((res) => {
        v.onended = res;
      });
      active = false;
      ctx.drawImage(v, 0, 0, w, h);
      recorder.stop();
      stream.getTracks().forEach((t) => t.stop());

      const blob = await done;
      onProgress?.(1);
      return {
        blob,
        width: w,
        height: h,
        mimeType,
        originalSize: file.size,
        compressedSize: blob.size
      };
    } finally {
      v.pause();
      URL.revokeObjectURL(srcUrl);
    }
  }
}

export const videoEngine = new VideoEngine();
export default videoEngine;
