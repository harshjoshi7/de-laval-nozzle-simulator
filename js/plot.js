/*
 * Minimal dependency-free SVG line plot with a shared vertical cursor.
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // "Nice" tick values covering [lo, hi].
  function ticks(lo, hi, n) {
    const span = hi - lo || 1;
    const step0 = span / Math.max(1, n);
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const r = step0 / mag;
    const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
    const out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) {
      out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    }
    return { values: out, step };
  }

  function fmtTick(v, step) {
    const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return v.toFixed(Math.min(d, 4));
  }

  /**
   * Create a plot in `container`. Returns { draw(data), setCursor(x|null) }.
   * data = { x: [], y: [], xLabel, yLabel, yMin, yMax, color, markers: [{x, label, cls}] }
   */
  function LinePlot(container, opts) {
    const W = 460, H = 250, m = { l: 54, r: 14, t: 14, b: 40 };
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img' }, container);
    if (opts && opts.title) el('title', {}, svg).textContent = opts.title;
    const gGrid = el('g', { class: 'grid' }, svg);
    const gAxes = el('g', { class: 'axes' }, svg);
    const gMarks = el('g', { class: 'marks' }, svg);
    const path = el('path', { class: 'line', fill: 'none' }, svg);
    const cursor = el('line', { class: 'cursor', y1: m.t, y2: H - m.b, visibility: 'hidden' }, svg);
    const dot = el('circle', { class: 'cursor-dot', r: 3.5, visibility: 'hidden' }, svg);
    const hit = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b,
                             fill: 'transparent', class: 'hit' }, svg);
    let state = null;

    const sx = (x) => m.l + (x - state.x0) / (state.x1 - state.x0) * (W - m.l - m.r);
    const sy = (y) => H - m.b - (y - state.y0) / (state.y1 - state.y0) * (H - m.t - m.b);

    function draw(d) {
      const x0 = d.x[0], x1 = d.x[d.x.length - 1];
      let y0 = d.yMin, y1 = d.yMax;
      if (y0 == null) y0 = Math.min.apply(null, d.y);
      if (y1 == null) y1 = Math.max.apply(null, d.y);
      if (y1 - y0 < 1e-9) { y1 = y0 + 1; }
      const ty = ticks(y0, y1, 5);
      y0 = Math.min(y0, ty.values[0]);
      y1 = Math.max(y1, ty.values[ty.values.length - 1]);
      state = { d, x0, x1, y0, y1 };
      gGrid.textContent = ''; gAxes.textContent = ''; gMarks.textContent = '';

      for (const v of ty.values) {
        const y = sy(v);
        el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y }, gGrid);
        el('text', { x: m.l - 6, y: y + 3.5, 'text-anchor': 'end' }, gAxes).textContent = fmtTick(v, ty.step);
      }
      const tx = ticks(x0, x1, 6);
      for (const v of tx.values) {
        const x = sx(v);
        el('line', { x1: x, x2: x, y1: m.t, y2: H - m.b }, gGrid);
        el('text', { x, y: H - m.b + 15, 'text-anchor': 'middle' }, gAxes).textContent = fmtTick(v, tx.step);
      }
      el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, class: 'frame', fill: 'none' }, gAxes);
      el('text', { x: (m.l + W - m.r) / 2, y: H - 6, 'text-anchor': 'middle', class: 'label' }, gAxes).textContent = d.xLabel;
      el('text', { x: 12, y: (m.t + H - m.b) / 2, 'text-anchor': 'middle', class: 'label',
                   transform: `rotate(-90 12 ${(m.t + H - m.b) / 2})` }, gAxes).textContent = d.yLabel;

      for (const mk of d.markers || []) {
        if (mk.x < x0 || mk.x > x1) continue;
        const x = sx(mk.x);
        el('line', { x1: x, x2: x, y1: m.t, y2: H - m.b, class: 'marker ' + (mk.cls || '') }, gMarks);
        el('text', { x: x + 4, y: m.t + 12, class: 'marker-label ' + (mk.cls || '') }, gMarks).textContent = mk.label;
      }
      for (const h of d.hlines || []) {
        if (h.y < y0 || h.y > y1) continue;
        const y = sy(h.y);
        el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: 'marker ' + (h.cls || '') }, gMarks);
        el('text', { x: W - m.r - 4, y: y - 4, 'text-anchor': 'end', class: 'marker-label ' + (h.cls || '') }, gMarks).textContent = h.label;
      }

      let s = '';
      for (let i = 0; i < d.x.length; i++) s += (i ? 'L' : 'M') + sx(d.x[i]).toFixed(2) + ' ' + sy(d.y[i]).toFixed(2);
      path.setAttribute('d', s);
      path.style.stroke = d.color || '';
    }

    function setCursor(x) {
      if (x == null || !state) {
        cursor.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); return;
      }
      const d = state.d;
      // Nearest sample (if two samples share x, i.e. a shock, take the downstream one).
      let best = 0, bd = Infinity;
      for (let i = 0; i < d.x.length; i++) {
        const dd = Math.abs(d.x[i] - x);
        if (dd <= bd) { bd = dd; best = i; }
      }
      const px = sx(x);
      cursor.setAttribute('x1', px); cursor.setAttribute('x2', px);
      cursor.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', sx(d.x[best])); dot.setAttribute('cy', sy(d.y[best]));
      dot.setAttribute('visibility', 'visible');
    }

    function xFromEvent(ev) {
      const pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      if (!state) return null;
      const x = state.x0 + (p.x - m.l) / (W - m.l - m.r) * (state.x1 - state.x0);
      return Math.max(state.x0, Math.min(state.x1, x));
    }

    return { svg, hit, draw, setCursor, xFromEvent };
  }

  root.LinePlot = LinePlot;
  root.svgEl = el;
})(window);
