/* UI wiring for the nozzle simulator. Physics lives in physics.js. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = window.svgEl;

  const GASES = {
    air: { gamma: 1.4, R: 287.05 },
    n2: { gamma: 1.4, R: 296.8 },
    he: { gamma: 1.667, R: 2077.1 },
    co2: { gamma: 1.29, R: 188.92 },
    hot: { gamma: 1.2, R: 378 }
  };
  const REGIME_COLOR = {
    none: 'var(--c-none)', reverse: 'var(--c-reverse)', subsonic: 'var(--c-subsonic)', shock: 'var(--c-shock)',
    over: 'var(--c-over)', ideal: 'var(--c-ideal)', under: 'var(--c-under)'
  };
  const REGIME_SHORT = {
    none: 'No flow', reverse: 'pb > p0: not modelled', subsonic: 'Subsonic', shock: 'Shock in nozzle',
    over: 'Over-expanded', ideal: 'Ideally expanded', under: 'Under-expanded'
  };
  const REGIME_TEXT = {
    none: 'Back pressure equals chamber pressure: the gas is at rest, so mass flow, thrust and C<sub>F</sub> are zero.',
    reverse: 'Back pressure is above chamber pressure. Gas would flow backwards into the chamber; this model only solves forward flow, so no mass flow, thrust or C<sub>F</sub> is given.',
    subsonic: 'Back pressure is above the first critical value p<sub>e1</sub>. The throat is not sonic; the nozzle acts as a venturi and the mass flow depends on p<sub>b</sub>.',
    shock: 'The throat is choked. A normal shock stands in the diverging section; the flow behind it is subsonic and leaves at p<sub>e</sub> = p<sub>b</sub>.',
    over: 'The nozzle flows full and supersonic, but p<sub>e</sub> &lt; p<sub>b</sub>. Oblique shocks outside the exit raise the jet pressure to ambient.',
    ideal: 'Exit pressure matches the back pressure (within 1 %): the design condition, giving the maximum thrust for this p<sub>0</sub> and p<sub>b</sub>.',
    under: 'The nozzle flows full and supersonic with p<sub>e</sub> &gt; p<sub>b</sub>. The jet keeps expanding through expansion fans outside the exit.'
  };

  // Source of truth for back pressure (Pa); the number box shows a rounded copy.
  let pbPa = 101325;
  let last = null;

  // ---------- Formatting ----------
  function fmt(v, sig) {
    sig = sig || 4;
    if (v == null || !isFinite(v)) return '&ndash;';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-3) return v.toExponential(sig - 1).replace('e+', 'e');
    if (a >= Math.pow(10, sig)) return v.toFixed(0);
    return v.toPrecision(sig);
  }
  function row(label, value, unit) {
    return `<tr><td>${label}</td><td class="v">${value}</td><td class="u">${unit || ''}</td></tr>`;
  }

  // ---------- Inputs ----------
  function num(id) { return parseFloat($(id).value); }
  function readInputs() {
    return {
      gamma: num('gamma'), R: num('R'),
      p0: num('p0') * 1e3, T0: num('T0'),
      pb: pbPa,
      At: num('At') * 1e-4, AeAt: num('AeAt'), AiAt: num('AiAt'),
      Lc: num('Lc') * 1e-2, Ld: num('Ld') * 1e-2,
      contour: $('contour').value, N: 500
    };
  }
  function setPb(pa, fromBox) {
    pbPa = Math.max(0, pa);
    if (!fromBox) $('pb').value = +(pbPa / 1e3).toPrecision(6);
  }

  // ---------- Colour map (viridis, sampled) ----------
  const VIRIDIS = ['#440154', '#482878', '#3e4989', '#31688e', '#26828e',
                   '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725'];
  function colour(t) {
    t = Math.max(0, Math.min(1, t)) * (VIRIDIS.length - 1);
    const i = Math.min(VIRIDIS.length - 2, Math.floor(t)), f = t - i;
    const a = parseInt(VIRIDIS[i].slice(1), 16), b = parseInt(VIRIDIS[i + 1].slice(1), 16);
    const mix = (s) => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f);
    return `rgb(${mix(16)},${mix(8)},${mix(0)})`;
  }

  // ---------- Pressure map ----------
  function pmapRange(crit) {
    return Math.max(-5, Math.min(-2, Math.floor(Math.log10(crit.pe3)) - 0.5));
  }
  // On a phone the drawings use a narrower canvas, so their text is not shrunk below reading size.
  const phone = matchMedia('(max-width: 600px)');
  const drawingWidth = () => phone.matches ? 380 : 900;
  function drawPressureMap(res) {
    const host = $('pmap');
    host.textContent = '';
    const W = drawingWidth(), H = 70, x0 = 10, x1 = W - 10, y0 = 4, h = 28;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img',
      'aria-label': 'Flow regime versus back pressure ratio, log scale' }, host);
    const crit = res.critical, lo = pmapRange(crit);
    const X = (r) => x0 + (Math.log10(Math.max(r, Math.pow(10, lo))) - lo) / (0 - lo) * (x1 - x0);
    const tol = 0.01;
    const zones = [
      ['under', Math.pow(10, lo), crit.pe3 * (1 - tol)],
      ['ideal', crit.pe3 * (1 - tol), crit.pe3 * (1 + tol)],
      ['over', crit.pe3 * (1 + tol), crit.pe2],
      ['shock', crit.pe2, crit.pe1],
      ['subsonic', crit.pe1, 1]
    ];
    for (const [k, a, b] of zones) {
      let xa = X(a), xb = X(b);
      if (xb - xa < 3) { const c = (xa + xb) / 2; xa = c - 1.5; xb = c + 1.5; }
      el('rect', { x: xa, y: y0, width: xb - xa, height: h, style: `fill:${REGIME_COLOR[k]}` }, svg);
      if (xb - xa > 90) {
        el('text', { x: (xa + xb) / 2, y: y0 + 18, 'text-anchor': 'middle', class: 'zone-label' }, svg)
          .textContent = REGIME_SHORT[k];
      }
    }
    const crits = [['pₑ₃', crit.pe3], ['pₑ₂', crit.pe2], ['pₑ₁', crit.pe1]];
    const rowEnd = [-1e9, -1e9];                      // centre of the last label in each of the two rows
    for (const [lab, r] of crits) {
      const x = X(r);
      el('line', { x1: x, x2: x, y1: y0, y2: y0 + h, class: 'crit' }, svg);
      const xt = Math.min(x1 - 32, Math.max(x0 + 32, x));      // keep the label inside the drawing
      const line = xt - rowEnd[0] < 70 ? 1 : 0;
      el('text', { x: xt, y: y0 + h + 13 + 12 * line, 'text-anchor': 'middle' }, svg)
        .textContent = lab + ' ' + fmt(r, 3);
      rowEnd[line] = xt;
    }
    // Current back pressure.
    const r = res.inputs.pb / res.inputs.p0;
    const xp = Math.min(x1, X(r));
    el('path', { d: `M${xp} ${y0 + h + 1} l-6 9 h12 z`, class: 'pb-marker' }, svg);
    el('line', { x1: xp, x2: xp, y1: y0, y2: y0 + h, stroke: '#111', 'stroke-width': 2 }, svg);
    el('text', { x: x0, y: H - 2 }, svg).textContent = 'pb/p0 = ' + fmt(Math.pow(10, lo), 2);
    el('text', { x: x1, y: H - 2, 'text-anchor': 'end' }, svg).textContent = '1   (log scale; click or tap to set pb)';
    svg.addEventListener('click', (ev) => {
      const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const lg = lo + (p.x - x0) / (x1 - x0) * (0 - lo);
      setPb(Math.pow(10, Math.min(0, lg)) * res.inputs.p0);
      update();
    });
  }

  // ---------- Nozzle drawing ----------
  let nozzleCursor = null, nozzleX = null;
  function drawNozzle(res) {
    const host = $('nozzle');
    host.textContent = '';
    const geo = res.geometry, pts = res.points;
    const W = drawingWidth(), H = 300, cx0 = W === 900 ? 30 : 20, cx1 = W * 0.711, cy = 130, plumeEnd = W - 20;
    const kx = (cx1 - cx0) / (geo.Lc + geo.Ld);
    const maxR = Math.max(geo.ri, geo.re);
    let ky = Math.min(110 / maxR, Math.max(kx, 45 / maxR));
    const exaggerated = ky > kx * 1.01;
    const X = (x) => cx0 + (x + geo.Lc) * kx;
    nozzleX = X;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img',
      'aria-label': 'Nozzle contour coloured by Mach number' }, host);
    const defs = el('defs', {}, svg);
    const grad = el('linearGradient', { id: 'machGrad', gradientUnits: 'userSpaceOnUse',
      x1: X(-geo.Lc), x2: X(geo.Ld), y1: 0, y2: 0 }, defs);
    const Mmax = Math.max(1, Math.ceil(Math.max.apply(null, pts.map((p) => p.M)) * 2) / 2);
    const L = geo.Lc + geo.Ld;
    const step = Math.max(1, Math.floor(pts.length / 120));
    pts.forEach((p, i) => {
      const isShock = (i > 0 && pts[i - 1].x === p.x) || (i < pts.length - 1 && pts[i + 1].x === p.x);
      if (i % step && !isShock && i !== pts.length - 1) return;
      el('stop', { offset: ((p.x + geo.Lc) / L).toFixed(5), 'stop-color': colour(p.M / Mmax) }, grad);
    });

    // Wall contour.
    const n = 160, upper = [], lower = [];
    for (let i = 0; i <= n; i++) {
      const x = -geo.Lc + L * i / n, r = geo.radius(x);
      upper.push([X(x), cy - r * ky]); lower.push([X(x), cy + r * ky]);
    }
    const poly = upper.concat(lower.slice().reverse()).map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ');
    el('polygon', { points: poly, fill: 'url(#machGrad)' }, svg);
    const line = (arr) => 'M' + arr.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L');
    el('path', { d: line(upper), class: 'wall' }, svg);
    el('path', { d: line(lower), class: 'wall' }, svg);
    el('line', { x1: cx0 - 10, x2: plumeEnd, y1: cy, y2: cy, class: 'axis' }, svg);

    // Throat and exit labels.
    const xt = X(0), rtp = geo.rt * ky;
    el('line', { x1: xt, x2: xt, y1: cy - rtp - 14, y2: cy + rtp + 14, class: 'throat' }, svg);
    el('text', { x: xt, y: cy + rtp + 28, 'text-anchor': 'middle' }, svg).textContent = 'throat';
    const xe = X(geo.Ld), rep = geo.re * ky;
    el('text', { x: xe, y: cy + Math.max(rep, geo.ri * ky) + 28, 'text-anchor': 'middle' }, svg).textContent = 'exit';

    // Normal shock inside the nozzle.
    if (res.shock) {
      const xs = X(res.shock.x), rs = geo.radius(res.shock.x) * ky;
      el('line', { x1: xs, x2: xs, y1: cy - rs, y2: cy + rs, class: 'shock' }, svg);
      el('text', { x: xs, y: cy - rs - 8, 'text-anchor': 'middle', class: 'shock-label' }, svg)
        .textContent = `normal shock  M ${fmt(res.shock.M1, 3)} → ${fmt(res.shock.M2, 3)}`;
    }

    // Schematic jet beyond the exit (not computed).
    const len = plumeEnd - xe, top = cy - rep, bot = cy + rep;
    if (res.regime === 'over') {
      const d = Math.min(len * 0.55, rep * 2.2);
      el('path', { d: `M${xe} ${top} L${xe + d} ${cy} L${xe + 2 * d} ${top + rep * 0.25}` +
                      `M${xe} ${bot} L${xe + d} ${cy} L${xe + 2 * d} ${bot - rep * 0.25}`, class: 'plume-shock' }, svg);
      el('path', { d: `M${xe} ${top} Q${xe + len * 0.5} ${top + rep * 0.35} ${plumeEnd} ${top + rep * 0.1}` +
                      `M${xe} ${bot} Q${xe + len * 0.5} ${bot - rep * 0.35} ${plumeEnd} ${bot - rep * 0.1}`, class: 'plume' }, svg);
    } else if (res.regime === 'under') {
      const spread = Math.min(70, rep * 0.9 + 15);
      let fan = '';
      for (const a of [0.25, 0.5, 0.8]) {
        fan += `M${xe} ${top} l${len * 0.45} ${-spread * (1 - a) + rep * a * 0.9}`;
        fan += `M${xe} ${bot} l${len * 0.45} ${spread * (1 - a) - rep * a * 0.9}`;
      }
      el('path', { d: fan, class: 'plume-fan' }, svg);
      el('path', { d: `M${xe} ${top} Q${xe + len * 0.4} ${top - spread} ${plumeEnd} ${top - spread * 0.7}` +
                      `M${xe} ${bot} Q${xe + len * 0.4} ${bot + spread} ${plumeEnd} ${bot + spread * 0.7}`, class: 'plume' }, svg);
    } else if (res.flowModelled && res.regime !== 'none') {
      el('path', { d: `M${xe} ${top} L${plumeEnd} ${top}M${xe} ${bot} L${plumeEnd} ${bot}`, class: 'plume' }, svg);
    }
    if (res.flowModelled && res.regime !== 'none') {
      el('text', { x: plumeEnd, y: H - 46, 'text-anchor': 'end' }, svg).textContent = 'jet outside exit: schematic only';
    }

    // Colour bar.
    const bx = cx0, by = H - 30, bw = Math.min(240, W * 0.4), bh = 10;
    const cg = el('linearGradient', { id: 'barGrad' }, defs);
    VIRIDIS.forEach((c, i) => el('stop', { offset: i / (VIRIDIS.length - 1), 'stop-color': c }, cg));
    el('rect', { x: bx, y: by, width: bw, height: bh, fill: 'url(#barGrad)' }, svg);
    el('text', { x: bx, y: by - 4 }, svg).textContent = 'Mach 0';
    el('text', { x: bx + bw, y: by - 4, 'text-anchor': 'end' }, svg).textContent = fmt(Mmax, 2);
    el('text', { x: bx + bw * (1 / Mmax), y: by + bh + 12, 'text-anchor': 'middle' }, svg).textContent = 'M = 1';
    el('line', { x1: bx + bw / Mmax, x2: bx + bw / Mmax, y1: by, y2: by + bh, stroke: '#fff' }, svg);
    if (exaggerated) {
      el('text', { x: plumeEnd, y: H - 30, 'text-anchor': 'end' }, svg).textContent = 'radial scale exaggerated';
    }
    nozzleCursor = el('line', { y1: 10, y2: H - 60, stroke: '#111', 'stroke-opacity': 0.45, visibility: 'hidden' }, svg);
  }

  // ---------- Tables ----------
  function fillTables(res) {
    const e = res.exit, crit = res.critical, p0 = res.inputs.p0, geo = res.geometry;
    const none = res.regime === 'none' || res.regime === 'reverse';
    const na = '&ndash;';
    const ev = (s) => res.flowModelled ? s : na;      // no exit state for pb > p0
    const eu = (u) => res.flowModelled ? u : '';
    $('exitTable').innerHTML =
      row('Mach number M<sub>e</sub>', ev(fmt(e.M))) +
      row('Static pressure p<sub>e</sub>', ev(fmt(e.p / 1e3)), eu('kPa')) +
      row('p<sub>e</sub> / p<sub>b</sub>', ev(res.inputs.pb > 0 ? fmt(e.p / res.inputs.pb) : '&infin;')) +
      row('Static temperature T<sub>e</sub>', ev(fmt(e.T)), eu('K')) +
      row('Density &rho;<sub>e</sub>', ev(fmt(e.rho)), eu('kg/m&sup3;')) +
      row('Velocity u<sub>e</sub>', ev(fmt(e.u)), eu('m/s')) +
      row('Exit area A<sub>e</sub>', fmt(res.Ae * 1e4), 'cm&sup2;');
    const force = (v) => v == null ? [na, ''] : Math.abs(v) >= 1e3 ? [fmt(v / 1e3), 'kN'] : [fmt(v), 'N'];
    let perf;
    if (!res.flowModelled) {
      // pb > p0: only the static pressure difference on the exit area is defined; it is not thrust.
      perf =
        row('Mass flow rate &#7745;', na + ' (reverse flow, not modelled)') +
        row('Thrust F', na) +
        row('Thrust coefficient C<sub>F</sub>', na) +
        row('Static pressure-area term (p<sub>0</sub> &minus; p<sub>b</sub>)A<sub>e</sub> (not thrust)', ...force(res.pressureAreaTerm));
    } else perf =
      row('Mass flow rate &#7745;', fmt(res.mdot), 'kg/s') +
      row('Choked?', none ? 'no' : res.choked ? 'yes' : 'no') +
      row('Thrust F', ...force(res.thrust)) +
      row('&nbsp;&nbsp;momentum term &#7745;u<sub>e</sub>', ...force(res.thrustMomentum)) +
      row('&nbsp;&nbsp;pressure term (p<sub>e</sub> &minus; p<sub>b</sub>)A<sub>e</sub>', ...force(res.thrustPressure)) +
      row('Thrust coefficient C<sub>F</sub>', fmt(res.CF)) +
      row('Characteristic velocity c*', res.choked ? fmt(res.cstar) : '&ndash;', 'm/s') +
      row('Specific impulse I<sub>sp</sub>', none ? '&ndash;' : fmt(res.Isp), 's');
    if (!res.flowModelled) perf += row('Characteristic velocity c*', na) + row('Specific impulse I<sub>sp</sub>', na);
    if (geo.lambda != null && !none) {
      const Fl = geo.lambda * res.mdot * e.u + (e.p - res.inputs.pb) * res.Ae;
      perf += row('Conical half-angle', fmt(geo.halfAngle * 180 / Math.PI, 3), 'deg') +
              row('Divergence factor &lambda;', fmt(geo.lambda)) +
              row('C<sub>F</sub> with &lambda; on momentum', fmt(Fl / (p0 * geo.At)));
    }
    $('perfTable').innerHTML = perf;
    let sh = '';
    if (res.shock) {
      sh += row('Shock position x<sub>s</sub>', fmt(res.shock.x * 100), 'cm') +
            row('A<sub>s</sub> / A<sub>t</sub>', fmt(res.shock.AsAt)) +
            row('M<sub>1</sub> &rarr; M<sub>2</sub>', fmt(res.shock.M1) + ' &rarr; ' + fmt(res.shock.M2)) +
            row('p<sub>2</sub> / p<sub>1</sub>', fmt(res.shock.p2p1)) +
            row('p<sub>02</sub> / p<sub>01</sub>', fmt(res.shock.p02p01));
    } else {
      sh += row('Normal shock in nozzle', 'none');
    }
    sh += row('p<sub>e1</sub> (sonic throat, subsonic exit)', fmt(crit.pe1 * p0 / 1e3), 'kPa') +
          row('p<sub>e2</sub> (shock at exit)', fmt(crit.pe2 * p0 / 1e3), 'kPa') +
          row('p<sub>e3</sub> (design)', fmt(crit.pe3 * p0 / 1e3), 'kPa') +
          row('Design exit Mach', fmt(crit.MeSup));
    $('shockTable').innerHTML = sh;
  }

  // ---------- Plots ----------
  const plots = {
    M: LinePlot($('plotM'), { title: 'Mach number along the nozzle' }),
    P: LinePlot($('plotP'), { title: 'Static pressure ratio along the nozzle' }),
    T: LinePlot($('plotT'), { title: 'Static temperature ratio along the nozzle' }),
    R: LinePlot($('plotR'), { title: 'Density ratio along the nozzle' })
  };
  function drawPlots(res) {
    const x = res.points.map((p) => p.x * 100);
    const markers = [{ x: 0, label: 'throat' }];
    if (res.shock) markers.push({ x: res.shock.x * 100, label: 'shock', cls: 'shock' });
    const common = { x, xLabel: 'x from throat (cm)', markers };
    plots.M.draw(Object.assign({}, common, { y: res.points.map((p) => p.M), yLabel: 'Mach number M', yMin: 0,
      hlines: [{ y: 1, label: 'M = 1' }] }));
    const pbr = res.inputs.pb / res.inputs.p0;
    plots.P.draw(Object.assign({}, common, { y: res.points.map((p) => p.p_p0), yLabel: 'p / p₀', yMin: 0, yMax: 1,
      hlines: pbr > 0 && pbr < 1 ? [{ y: pbr, label: 'pb/p0' }] : [] }));
    plots.T.draw(Object.assign({}, common, { y: res.points.map((p) => p.T_T0), yLabel: 'T / T₀', yMin: 0, yMax: 1 }));
    plots.R.draw(Object.assign({}, common, { y: res.points.map((p) => p.rho_rho0), yLabel: 'ρ / ρ₀', yMin: 0, yMax: 1 }));
  }
  function setCursor(xcm) {
    for (const k in plots) plots[k].setCursor(xcm);
    if (xcm == null || !last) {
      $('readout').textContent = 'Hover or tap a plot to read values.';
      if (nozzleCursor) nozzleCursor.setAttribute('visibility', 'hidden');
      return;
    }
    let best = last.points[0], bd = Infinity;
    for (const p of last.points) { const d = Math.abs(p.x * 100 - xcm); if (d <= bd) { bd = d; best = p; } }
    $('readout').textContent =
      `x ${fmt(best.x * 100, 3)} cm   A/At ${fmt(best.A / last.geometry.At)}   M ${fmt(best.M)}   ` +
      `p/p0 ${fmt(best.p_p0)}   T/T0 ${fmt(best.T_T0)}   ρ/ρ0 ${fmt(best.rho_rho0)}`;
    if (nozzleCursor) {
      const X = nozzleX(xcm / 100);
      nozzleCursor.setAttribute('x1', X); nozzleCursor.setAttribute('x2', X);
      nozzleCursor.setAttribute('visibility', 'visible');
    }
  }
  for (const k in plots) {
    const p = plots[k];
    for (const type of ['pointerdown', 'pointermove']) {
      p.hit.addEventListener(type, (ev) => setCursor(p.xFromEvent(ev)));
    }
    // After a tap the reading stays; a mouse clears it on leaving the plot.
    p.hit.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') setCursor(null); });
  }

  // ---------- Main update ----------
  function update() {
    const inp = readInputs();
    let res;
    try {
      res = Nozzle.solve(inp);
    } catch (err) {
      $('error').hidden = false;
      $('error').textContent = 'Input error: ' + err.message;
      document.querySelector('main').classList.add('stale');
      return;
    }
    $('error').hidden = true;
    document.querySelector('main').classList.remove('stale');
    last = res;

    // Sync back-pressure slider (log scale) to the current pb.
    const lo = pmapRange(res.critical);
    const slider = $('pbRange');
    slider.min = lo;
    const pbr = inp.pb / inp.p0;
    slider.value = pbr > 0 ? Math.max(lo, Math.min(0, Math.log10(pbr))) : lo;
    $('pbrOut').textContent = fmt(pbr, 4);

    const chip = $('regimeChip');
    chip.textContent = REGIME_SHORT[res.regime];
    chip.style.background = REGIME_COLOR[res.regime];
    $('regimeText').innerHTML = REGIME_TEXT[res.regime];
    $('notes').innerHTML = res.notes.map((n) => `<li>${n}</li>`).join('');

    drawPressureMap(res);
    drawNozzle(res);
    fillTables(res);
    drawPlots(res);
  }

  // ---------- Events ----------
  $('gas').addEventListener('change', () => {
    const g = GASES[$('gas').value];
    if (g) { $('gamma').value = g.gamma; $('R').value = g.R; }
    update();
  });
  for (const id of ['gamma', 'R']) {
    $(id).addEventListener('input', () => { $('gas').value = 'custom'; update(); });
  }
  for (const id of ['p0', 'T0', 'At', 'AiAt', 'Lc', 'Ld', 'contour']) {
    $(id).addEventListener('input', update);
  }
  $('AeAt').addEventListener('input', () => { $('AeAtRange').value = $('AeAt').value; update(); });
  $('AeAtRange').addEventListener('input', () => { $('AeAt').value = $('AeAtRange').value; update(); });
  $('pb').addEventListener('input', () => {
    // Pass empty or negative entries through unchanged so solve() rejects them and the
    // page shows the input-error state instead of silently keeping or clamping a value.
    const v = parseFloat($('pb').value);
    pbPa = isFinite(v) ? v * 1e3 : NaN;
    update();
  });
  $('pbRange').addEventListener('input', () => {
    setPb(Math.pow(10, parseFloat($('pbRange').value)) * num('p0') * 1e3);
    update();
  });
  document.querySelectorAll('.presets button').forEach((b) => b.addEventListener('click', () => {
    const p0 = num('p0') * 1e3;
    let crit;
    try { crit = Nozzle.criticalPressures(num('AeAt'), num('gamma')); } catch (e) { return; }
    const k = b.dataset.pb;
    if (k === 'sea') setPb(101325);
    else if (k === 'vac') setPb(0);
    else if (k === 'pe3') setPb(crit.pe3 * p0);
    else if (k === 'pe2') setPb(crit.pe2 * p0 * (1 + 1e-9));
    else if (k === 'mid') setPb(0.5 * (crit.pe1 + crit.pe2) * p0);
    else if (k === 'pe1') setPb(crit.pe1 * p0 * (1 - 1e-9));
    update();
  }));

  phone.addEventListener('change', update);

  setPb(101325);
  update();
})();
