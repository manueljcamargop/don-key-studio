# Don-Key Studio

**DAW multipista web** estilo BandLab con identidad visual **Studio Graphite**, 136 sonidos General MIDI (`.sf3`), pistas de audio, Piano Roll interactivo, Mezclador con **MJ Reverb** y pista de video sincronizada.

[Abrir Don-Key Studio en GitHub Pages](https://manueljcamargop.github.io/don-key-studio/)

## Características principales

1. **Identidad visual "Studio Graphite"**
   - Paleta fiel a [`Don-Key-GM/Source/ui/Theme.h`](https://github.com/manueljcamargop/Don-Key-GM/blob/main/Source/ui/Theme.h) y el icono `don-key-icon-256.png`.
2. **Canales MIDI con Don-Key GM (136 `.sf3`)**
   - Banco `MuseScore_General 0.2` (licencia MIT) dividido en **136 archivos `.sf3`** (17 familias en español, 128 programas General MIDI + 8 kits de batería GS) + `catalog.json`.
   - Reproducción real `.sf3` bajo demanda con `spessasynth_lib` (`WorkletSynthesizer`, worklet cargado desde Blob URL) y respaldo polifónico Web Audio inmediato.
   - Panel fiel de Don-Key GM: Familia, Sonido, `‹ ›`, buscador instantáneo, perillas Volumen/Reverb/Transponer/Panorama, teclado PC (`A–L` blancas, `W–P` negras, `Z/X` octava), **Web MIDI API** y carga de `.sf2`/`.sf3` propios.
   - **Slot modular `MJ-Synth`**: arquitectura lista por pista para conectar `manueljcamargop/MJ-Synth` cuando esté disponible en el proyecto.
3. **Línea de tiempo, Piano Roll, Audio y Mezclador**
   - Timeline multipista: arrastrar, redimensionar, dividir, duplicar, bucle, metrónomo, BPM, compás y LCD con **Compás + SMPTE 24fps**.
   - Piano Roll interactivo con cuadrícula, cuantización, resaltado de escalas, carril de velocidad y **Mapa de Batería GM** automático para kits del banco 128.
   - Pistas de Audio: importación WAV/MP3/OGG, grabación directa por micrófono, forma de onda, ganancia, fade-in/out, normalizar e invertir.
   - Mezclador con medidores VU y el motor real **MJ Reverb** (`mjreverb-core.js` de `manueljcamargop/synth-fx`) con sus **9 perillas** y presets de sala.
   - Guardar/abrir proyectos `.dkproj`, importar `.mid` y exportar mezcla Master a **WAV 16-bit estéreo**.
4. **Pista de Video ligero sincronizada**
   - Soporta WebM (VP9/VP8/AV1) y MP4 locales, monitor acoplable o flotante sincronizado al transporte y cursor, offset, silencio de audio original, tira de miniaturas en el timeline y compresor en navegador a WebM ligero.
   - Incluye las **4 escenas mudas** de `manueljcamargop/synth-fx` convertidas a WebM VP9 ligero listas para probar en un clic.

## Desarrollo local

```bash
npm install
npm run dev
```

Compilación de producción (rutas relativas con `base: './'`):

```bash
npm run build
```

## Licencias y créditos

- **Don-Key Studio** © 2026 Manuel Camargo.
- **MuseScore_General 0.2** (136 `.sf3`): licencia MIT (`public/licenses/`).
- **MJ Reverb** (`src/audio/mjreverb-core.js`) y **Escenas Mudas 01–04**: procedentes de [`manueljcamargop/synth-fx`](https://github.com/manueljcamargop/synth-fx).
- **spessasynth_lib**: licencia Apache-2.0.
