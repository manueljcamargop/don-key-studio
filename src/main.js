import './styles/theme.css';
import { store } from './state/store.js';
import { audioEngine } from './audio/audioEngine.js';
import { webMidi } from './audio/midiIO.js';
import { PC_KEYBOARD_MAP } from './state/constants.js';
import { mountTransportBar } from './ui/transportBar.js';
import { mountTimeline } from './ui/timeline.js';
import { mountDonKeyPanel } from './ui/donKeyPanel.js';
import { mountPianoRoll } from './ui/pianoRoll.js';
import { mountAudioEditor } from './ui/audioEditor.js';
import { mountMixer } from './ui/mixer.js';
import { mountVideoSystem } from './ui/videoPanel.js';
import { mountInspectorPanel } from './ui/inspectorPanel.js';
import { mountRightBrowser } from './ui/rightBrowser.js';

const BOTTOM_TABS = [
  { id: 'pianoroll', label: '🎼 Piano Roll / Batería' },
  { id: 'mixer', label: '🎚 Mezclador + MJ Reverb' }
];

function showToast(text, type = 'info') {
  const host = document.getElementById('toast-container');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function showCreditsModal() {
  const modalRoot = document.getElementById('modal-root');
  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-box">
      <h2>
        <img src="./assets/don-key-icon-256.png" alt="" width="26" height="26" style="border-radius:5px" />
        Don-Key Studio · Acerca de y Licencias
      </h2>
      <p>
        <strong>Don-Key Studio</strong> es un DAW multipista web creado por <strong>Manuel Camargo</strong>
        con la identidad visual <em>Studio Graphite</em> de Don-Key GM.
      </p>
      <ul>
        <li><strong>Sonidos (136 .sf3):</strong> MuseScore General 0.2 (licencia MIT — FluidR3 por Frank Wen, adaptación por S. Christian Collins), divididos por sonido desde <a href="https://github.com/manueljcamargop/Don-Key-GM" target="_blank" rel="noopener">manueljcamargop/Don-Key-GM</a>.</li>
        <li><strong>Motor SoundFont en navegador:</strong> <code>spessasynth_lib</code> (<code>WorkletSynthesizer</code>, Apache-2.0) + respaldo Web Audio inmediato.</li>
        <li><strong>Motor de reverberación:</strong> <strong>MJ Reverb</strong> (<code>mjreverb-core.js</code>) de <a href="https://github.com/manueljcamargop/synth-fx" target="_blank" rel="noopener">manueljcamargop/synth-fx</a>, algoritmo FDN Hadamard + reflexiones tempranas por fuentes espejo.</li>
        <li><strong>Escenas mudas de práctica:</strong> 4 escenas convertidas a WebM VP9 ligero desde <a href="https://github.com/manueljcamargop/synth-fx" target="_blank" rel="noopener">manueljcamargop/synth-fx</a>.</li>
        <li><strong>Slot modular MJ-Synth:</strong> Arquitectura preparada para integrar <code>manueljcamargop/MJ-Synth</code> como segundo motor MIDI por pista.</li>
      </ul>
      <p><strong>Atajos de teclado:</strong> Espacio = Play/Pausa · Enter = Stop · L = Bucle · M = Metrónomo · S = Dividir clip · Ctrl+D = Duplicar · Ctrl+Z/Y = Deshacer/Rehacer · A–L / W–P = Teclado musical · Z/X = Octava.</p>
      <div class="modal-footer">
        <button id="modal-close-btn" class="studio-btn accent">Cerrar</button>
      </div>
    </div>
  `;
  const close = () => {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#modal-close-btn').addEventListener('click', close);
  modalRoot.addEventListener('click', (e) => {
    if (e.target === modalRoot) close();
  }, { once: true });
}

async function boot() {
  // Load 136-sound catalog.json from public/sounds/
  try {
    const resp = await fetch('./sounds/catalog.json');
    if (resp.ok) {
      const catalog = await resp.json();
      store.setCatalog(catalog);
    } else {
      throw new Error(`HTTP ${resp.status}`);
    }
  } catch (err) {
    console.error('[Don-Key Studio] Error cargando catalog.json:', err);
    showToast('No se pudo cargar catalog.json (usando respaldo básico).', 'error');
  }

  // Mount Transport Bar & Timeline
  mountTransportBar(document.getElementById('transport-bar'), {
    onShowCredits: showCreditsModal,
    onToast: showToast
  });

  mountInspectorPanel(document.getElementById('left-inspector'), { onToast: showToast });
  mountRightBrowser(document.getElementById('right-browser'), { onToast: showToast });

  mountTimeline(
    document.getElementById('timeline-toolbar'),
    document.getElementById('timeline-container'),
    { onToast: showToast }
  );

  // Mount Bottom Drawer Panels
  const drawerEl = document.getElementById('bottom-drawer');
  const tabsBar = document.getElementById('bottom-tabs');
  const contentHost = document.getElementById('bottom-content');
  const videoDock = document.getElementById('video-dock');
  const floatingVideo = document.getElementById('floating-video-host');

  const resizerEl = document.createElement('div');
  resizerEl.id = 'bottom-resizer';
  resizerEl.className = 'bottom-resizer hidden';
  resizerEl.title = 'Arrastra para cambiar la altura del panel';
  drawerEl.prepend(resizerEl);

  let drawerHeightPx = 330;
  resizerEl.addEventListener('pointerdown', (e) => {
    if (!store.state.activeBottomTab) return;
    e.preventDefault();
    const startY = e.clientY;
    const startH = drawerEl.getBoundingClientRect().height;
    resizerEl.classList.add('dragging');
    document.body.style.cursor = 'ns-resize';

    const onMove = (ev) => {
      const maxH = Math.max(260, window.innerHeight - 150);
      const nextH = Math.max(220, Math.min(maxH, Math.round(startH + (startY - ev.clientY))));
      drawerHeightPx = nextH;
      drawerEl.style.height = `${nextH}px`;
    };
    const onUp = () => {
      resizerEl.classList.remove('dragging');
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  const panelInstrument = mountDonKeyPanel(contentHost, { onToast: showToast });
  const panelPianoRoll = mountPianoRoll(contentHost, { onToast: showToast });
  const panelAudio = mountAudioEditor(contentHost, { onToast: showToast });
  const panelMixer = mountMixer(contentHost, { onToast: showToast });
  const videoSystem = mountVideoSystem(videoDock, floatingVideo, contentHost, { onToast: showToast });

  function renderTabsAndActivePanel() {
    const active = store.state.activeBottomTab;
    const isOpen = Boolean(active);
    drawerEl.classList.toggle('open', isOpen);
    drawerEl.style.height = isOpen ? `${drawerHeightPx}px` : '';
    resizerEl.classList.toggle('hidden', !isOpen);
    contentHost.classList.toggle('hidden', !isOpen);

    tabsBar.innerHTML = BOTTOM_TABS.map((t) => `
      <button type="button" role="tab" aria-selected="${active === t.id}" class="bottom-tab ${active === t.id ? 'active' : ''}" data-tab="${t.id}">
        ${t.label}
      </button>
    `).join('') + (isOpen ? `<button type="button" id="btn-close-drawer" class="bottom-tabs-close" title="Cerrar panel inferior">✕</button>` : '');

    tabsBar.querySelectorAll('.bottom-tab').forEach((btn) => {
      btn.addEventListener('click', () => store.toggleBottomTab(btn.dataset.tab));
    });
    tabsBar.querySelector('#btn-close-drawer')?.addEventListener('click', () => store.setBottomTab(null));

    if (!isOpen) {
      contentHost.innerHTML = '';
      return;
    }

    if (active === 'instrument') panelInstrument.render();
    else if (active === 'pianoroll') panelPianoRoll.render();
    else if (active === 'audio') panelAudio.render();
    else if (active === 'mixer') panelMixer.render();
    else if (active === 'video') videoSystem.renderTab();
  }

  store.on('tabChanged', renderTabsAndActivePanel);
  store.on('toast', ({ text, type }) => showToast(text, type));

  renderTabsAndActivePanel();

  // Initialize Web MIDI API (non-blocking)
  webMidi.init();

  // Global Keyboard Shortcuts + PC Musical Keyboard (A-L / W-P / Z-X)
  const heldPcKeys = new Map(); // code -> { track, pitch }

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    // Transport & Editing shortcuts
    if (e.code === 'Space') {
      e.preventDefault();
      if (store.state.isPlaying) audioEngine.pause();
      else audioEngine.play();
      return;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      audioEngine.stop();
      return;
    }
    if (e.code === 'Home') {
      e.preventDefault();
      audioEngine.seek(0);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
      e.preventDefault();
      store.redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') {
      e.preventDefault();
      const sel = store.getSelectedClip();
      if (sel) {
        store.duplicateClip(sel.clip.id);
        showToast('Clip duplicado');
      }
      return;
    }
    if (e.code === 'Delete' || e.code === 'Backspace') {
      const sel = store.getSelectedClip();
      if (sel) {
        e.preventDefault();
        store.deleteClip(sel.clip.id);
        showToast('Clip eliminado');
      }
      return;
    }

    if (e.shiftKey && e.code === 'KeyS') {
      e.preventDefault();
      const sel = store.getSelectedClip();
      if (sel && store.splitClipAt(sel.clip.id, store.state.playheadBeat)) {
        showToast('Clip dividido en el cursor');
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Octave shift Z / X
    if (e.code === 'KeyZ') {
      store.state.octaveOffset = Math.max(1, store.state.octaveOffset - 1);
      if (store.state.activeBottomTab === 'instrument') panelInstrument.render();
      showToast(`Octava teclado PC: C${store.state.octaveOffset}`);
      return;
    }
    if (e.code === 'KeyX') {
      store.state.octaveOffset = Math.min(7, store.state.octaveOffset + 1);
      if (store.state.activeBottomTab === 'instrument') panelInstrument.render();
      showToast(`Octava teclado PC: C${store.state.octaveOffset}`);
      return;
    }

    // Musical PC Keyboard A-L / W-P
    if (e.code in PC_KEYBOARD_MAP) {
      if (e.repeat || heldPcKeys.has(e.code)) return;
      const track = store.getSelectedTrack()?.type === 'midi'
        ? store.getSelectedTrack()
        : store.state.tracks.find((t) => t.type === 'midi');
      if (!track) return;
      const pitch = store.state.octaveOffset * 12 + PC_KEYBOARD_MAP[e.code];
      heldPcKeys.set(e.code, { track, pitch });
      audioEngine.playNoteLive(track, pitch, 102);
      if (store.state.isRecording) audioEngine.recordMidiNoteOn(pitch, 102);
      return;
    }

    // Quick toggles (avoid colliding with musical keys!)
    if (e.code === 'KeyM') {
      store.state.metronomeEnabled = !store.state.metronomeEnabled;
      store.emit('transportChanged');
    } else if (e.code === 'KeyB') {
      store.state.loopEnabled = !store.state.loopEnabled;
      store.emit('transportChanged');
    }
  });

  window.addEventListener('keyup', (e) => {
    const held = heldPcKeys.get(e.code);
    if (held) {
      audioEngine.stopNoteLive(held.track, held.pitch);
      if (store.state.isRecording) audioEngine.recordMidiNoteOff(held.pitch);
      heldPcKeys.delete(e.code);
    }
  });
}

boot();
