/**
 * Studio Graphite SVG Rotary Knob matching Don-Key GM Theme.h
 * Supports drag (Shift = fine), mouse wheel, keyboard arrows, double-click reset, and bipolar arcs.
 */
function arcPath(a0, a1, r = 22, cx = 28, cy = 28) {
  const pt = (deg) => [
    cx + r * Math.cos((deg * Math.PI) / 180),
    cy + r * Math.sin((deg * Math.PI) / 180)
  ];
  const [x0, y0] = pt(a0);
  const [x1, y1] = pt(a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const sweep = a1 >= a0 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function createKnob({
  label = '',
  min = 0,
  max = 1,
  value = 0.5,
  defaultValue = value,
  step = null,
  scale = 'lin',
  bipolar = false,
  size = 44,
  format = (v) => String(Math.round(v * 100)),
  onChange = () => {},
  title = ''
}) {
  const clamp = (v) => Math.min(max, Math.max(min, v));
  const toNorm = (v) => {
    const c = clamp(v);
    if (scale === 'log' && min > 0) {
      return Math.log(c / min) / Math.log(max / min);
    }
    return (c - min) / (max - min || 1);
  };
  const fromNorm = (n) => {
    const cn = Math.min(1, Math.max(0, n));
    let v = scale === 'log' && min > 0
      ? min * Math.pow(max / min, cn)
      : min + (max - min) * cn;
    if (step) v = Math.round(v / step) * step;
    return clamp(v);
  };

  let current = clamp(value);

  const root = document.createElement('div');
  root.className = 'dk-knob';
  if (title) root.title = title;

  root.innerHTML = `
    <div class="dk-knob-label">${label}</div>
    <button type="button" class="dk-knob-btn" aria-label="${label}" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 56 56" width="${size}" height="${size}" aria-hidden="true">
        <path class="dk-knob-track" d="${arcPath(135, 405)}" fill="none" stroke-width="4.2" stroke-linecap="round"/>
        <path class="dk-knob-arc" fill="none" stroke-width="4.2" stroke-linecap="round"/>
        <circle class="dk-knob-body" cx="28" cy="28" r="15.5" stroke-width="1.2"/>
        <line class="dk-knob-hand" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    </button>
    <div class="dk-knob-val"></div>
  `;

  const btn = root.querySelector('.dk-knob-btn');
  const arcEl = root.querySelector('.dk-knob-arc');
  const handEl = root.querySelector('.dk-knob-hand');
  const valEl = root.querySelector('.dk-knob-val');

  function paint() {
    const n = toNorm(current);
    const angle = 135 + 270 * n;
    if (bipolar) {
      const mid = 270;
      if (Math.abs(angle - mid) > 1.5) {
        const a0 = Math.min(mid, angle);
        const a1 = Math.max(mid, angle);
        arcEl.setAttribute('d', arcPath(a0, a1));
      } else {
        arcEl.setAttribute('d', '');
      }
    } else {
      arcEl.setAttribute('d', n > 0.005 ? arcPath(135, angle) : '');
    }

    const pt = (rr) => [
      28 + rr * Math.cos((angle * Math.PI) / 180),
      28 + rr * Math.sin((angle * Math.PI) / 180)
    ];
    const [x1, y1] = pt(5.5);
    const [x2, y2] = pt(13.5);
    handEl.setAttribute('x1', x1.toFixed(2));
    handEl.setAttribute('y1', y1.toFixed(2));
    handEl.setAttribute('x2', x2.toFixed(2));
    handEl.setAttribute('y2', y2.toFixed(2));

    const txt = format(current);
    valEl.textContent = txt;
    btn.setAttribute('aria-valuetext', txt);
  }

  function setValue(nextVal, notify = true) {
    const clamped = clamp(nextVal);
    if (Math.abs(clamped - current) < 1e-9 && notify) {
      paint();
      return;
    }
    current = clamped;
    paint();
    if (notify) onChange(current);
  }

  let drag = null;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drag = { y: e.clientY, n: toNorm(current) };
    btn.setPointerCapture(e.pointerId);
  });
  btn.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const sens = e.shiftKey ? 500 : 150;
    const nextN = drag.n + (drag.y - e.clientY) / sens;
    setValue(fromNorm(nextN), true);
  });
  const endDrag = () => { drag = null; };
  btn.addEventListener('pointerup', endDrag);
  btn.addEventListener('pointercancel', endDrag);

  btn.addEventListener('dblclick', (e) => {
    e.preventDefault();
    setValue(defaultValue, true);
  });

  btn.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = -Math.sign(e.deltaY) * (e.shiftKey ? 0.01 : 0.035);
    setValue(fromNorm(toNorm(current) + delta), true);
  }, { passive: false });

  btn.addEventListener('keydown', (e) => {
    const n = toNorm(current);
    const st = e.shiftKey ? 0.01 : 0.05;
    const map = {
      ArrowUp: n + st,
      ArrowRight: n + st,
      ArrowDown: n - st,
      ArrowLeft: n - st,
      Home: 0,
      End: 1
    };
    if (e.key in map) {
      e.preventDefault();
      setValue(fromNorm(map[e.key]), true);
    }
  });

  paint();
  return {
    el: root,
    setValue: (v) => setValue(v, false),
    getValue: () => current
  };
}
