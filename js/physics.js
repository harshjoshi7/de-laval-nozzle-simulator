/*
 * Quasi-one-dimensional nozzle flow: isentropic relations, normal shocks,
 * flow-regime classification and axial distributions for a
 * converging-diverging (de Laval) nozzle.
 *
 * Calorically perfect gas, steady, adiabatic, inviscid flow. SI units
 * throughout (Pa, K, m, m^2, kg/s, N).
 *
 * Works in the browser (global `Nozzle`) and in Node (`require`).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Nozzle = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const G0 = 9.80665; // standard gravity, m/s^2 (for specific impulse)

  // ---------- Isentropic relations (ratios to stagnation values) ----------

  function tRatio(M, g) {           // T/T0
    return 1 / (1 + 0.5 * (g - 1) * M * M);
  }
  function pRatio(M, g) {           // p/p0
    return Math.pow(tRatio(M, g), g / (g - 1));
  }
  function rhoRatio(M, g) {         // rho/rho0
    return Math.pow(tRatio(M, g), 1 / (g - 1));
  }
  function areaRatio(M, g) {        // A/A*
    const t = (2 / (g + 1)) * (1 + 0.5 * (g - 1) * M * M);
    return Math.pow(t, (g + 1) / (2 * (g - 1))) / M;
  }

  // Generic bisection for a monotonic function f on [lo, hi] with f(lo), f(hi) of opposite sign.
  function bisect(f, lo, hi, tol) {
    let flo = f(lo);
    for (let i = 0; i < 200; i++) {
      const mid = 0.5 * (lo + hi);
      const fm = f(mid);
      if (fm === 0 || (hi - lo) < tol * Math.max(1, Math.abs(mid))) return mid;
      if ((fm < 0) === (flo < 0)) { lo = mid; flo = fm; } else { hi = mid; }
    }
    return 0.5 * (lo + hi);
  }

  const AR_TOL = 1e-12;   // machine-precision band around A/A* = 1

  /** Mach number for a given A/A* on the subsonic (supersonic=false) or supersonic branch. */
  function machFromAreaRatio(AR, g, supersonic) {
    // Areas rebuilt from radii (A = pi r^2, r = sqrt(At/pi)) carry roundoff of a few ulp,
    // so values within AR_TOL of 1 on either side are the sonic point. Anything further
    // below 1 is a genuinely invalid area ratio and is still rejected.
    if (!(AR >= 1 - AR_TOL)) throw new RangeError('A/A* must be >= 1 (got ' + AR + ')');
    if (AR <= 1 + AR_TOL) return 1;
    const f = (M) => areaRatio(M, g) - AR;
    if (!supersonic) return bisect(f, 1e-12, 1, 1e-14);
    let hi = 2;
    while (areaRatio(hi, g) < AR) hi *= 2;
    return bisect(f, 1, hi, 1e-14);
  }

  /** Mach number from p/p0 (isentropic). */
  function machFromPRatio(pr, g) {
    if (!(pr > 0 && pr <= 1)) throw new RangeError('p/p0 must be in (0, 1]');
    return Math.sqrt((2 / (g - 1)) * (Math.pow(pr, -(g - 1) / g) - 1));
  }

  // ---------- Normal shock relations (upstream Mach M1 > 1) ----------

  function normalShock(M1, g) {
    if (!(M1 >= 1)) throw new RangeError('Normal shock needs M1 >= 1');
    const M1s = M1 * M1;
    const M2 = Math.sqrt((1 + 0.5 * (g - 1) * M1s) / (g * M1s - 0.5 * (g - 1)));
    const p2p1 = 1 + (2 * g / (g + 1)) * (M1s - 1);
    const r2r1 = ((g + 1) * M1s) / (2 + (g - 1) * M1s);
    const T2T1 = p2p1 / r2r1;
    const p02p01 = Math.pow(r2r1, g / (g - 1)) * Math.pow(p2p1, -1 / (g - 1));
    return { M1, M2, p2p1, r2r1, T2T1, p02p01 };
  }

  /** Upstream Mach number giving a stagnation-pressure ratio p02/p01 across a normal shock. */
  function machFromShockP0Ratio(ratio, g) {
    if (!(ratio > 0 && ratio <= 1)) throw new RangeError('p02/p01 must be in (0, 1]');
    if (1 - ratio < 1e-14) return 1;
    const f = (M) => normalShock(M, g).p02p01 - ratio;
    let hi = 2;
    while (normalShock(hi, g).p02p01 > ratio) hi *= 2;
    return bisect(f, 1, hi, 1e-14);
  }

  /**
   * Exit Mach number of a choked nozzle whose exit flow is subsonic, from the
   * known group (pe*Ae)/(p01*At). Mass conservation with A1* = At gives a
   * quadratic in Me^2 (cf. Anderson, Modern Compressible Flow, Ch. 5).
   */
  function subsonicExitMachFromPeAe(peAe_p0At, g) {
    const k = 1 / (g - 1);
    const c = 2 * k * Math.pow(2 / (g + 1), (g + 1) / (g - 1)) / (peAe_p0At * peAe_p0At);
    return Math.sqrt(-k + Math.sqrt(k * k + c));
  }

  /** Choked mass-flow rate, kg/s. */
  function chokedMassFlow(p0, T0, At, g, R) {
    return p0 * At * Math.sqrt(g / (R * T0)) * Math.pow(2 / (g + 1), (g + 1) / (2 * (g - 1)));
  }

  /** Ideal thrust coefficient (closed form, e.g. Sutton & Biblarz) given pe/p0, pb/p0, Ae/At.
   *  Assumes a choked throat (choked mass flow) and isentropic flow from the chamber to the exit
   *  (exit velocity from pe/p0). solve() reports it only where both hold: the over-, ideally and
   *  under-expanded regimes. With a shock in the nozzle the exit stagnation pressure is p02 < p0, and
   *  with an unchoked (subsonic) nozzle the mass flow is below the choked value, so the formula
   *  does not describe those flows. */
  function idealThrustCoefficient(pe_p0, pb_p0, AeAt, g) {
    const mom = Math.sqrt((2 * g * g / (g - 1)) *
      Math.pow(2 / (g + 1), (g + 1) / (g - 1)) *
      (1 - Math.pow(pe_p0, (g - 1) / g)));
    return mom + (pe_p0 - pb_p0) * AeAt;
  }

  // ---------- Geometry ----------

  /**
   * Build A(x) for a nozzle with x = 0 at the throat, converging section on
   * [-Lc, 0] and diverging section on [0, Ld]. Circular cross-sections.
   * Contours: 'conical' (straight diverging wall), 'parabolic' (bell-like,
   * wall parallel to the axis at the exit), 'cosine' (smooth throat and exit).
   * The converging section is always a smooth cosine blend.
   */
  function makeGeometry(opts) {
    const At = opts.At, AeAt = opts.AeAt, AiAt = opts.AiAt;
    const Lc = opts.Lc, Ld = opts.Ld, contour = opts.contour || 'conical';
    const rt = Math.sqrt(At / Math.PI);
    const re = rt * Math.sqrt(AeAt);
    const ri = rt * Math.sqrt(AiAt);
    function radius(x) {
      if (x <= 0) {
        const s = Math.min(1, -x / Lc);
        return rt + (ri - rt) * 0.5 * (1 - Math.cos(Math.PI * s));
      }
      const s = Math.min(1, x / Ld);
      let f;
      if (contour === 'parabolic') f = 1 - (1 - s) * (1 - s);
      else if (contour === 'cosine') f = 0.5 * (1 - Math.cos(Math.PI * s));
      else f = s;
      return rt + (re - rt) * f;
    }
    // Scale by At rather than recomputing pi r^2 so that area(0) is exactly At.
    function area(x) { const f = radius(x) / rt; return At * f * f; }
    /** x in the diverging section where A/At = target (monotonic there). */
    function xFromDivergingAreaRatio(target) {
      if (target <= 1) return 0;
      if (target >= AeAt) return Ld;
      return bisect((x) => area(x) / At - target, 0, Ld, 1e-14);
    }
    // Conical half-angle and divergence-loss factor lambda = (1 + cos a)/2.
    const halfAngle = Math.atan((re - rt) / Ld);
    return { At, AeAt, AiAt, Lc, Ld, contour, rt, re, ri, radius, area,
             xFromDivergingAreaRatio, halfAngle,
             lambda: contour === 'conical' ? (1 + Math.cos(halfAngle)) / 2 : null };
  }

  // ---------- Regime classification and full solution ----------

  /**
   * Critical back pressures for a nozzle (all as ratios to p0):
   *   pe1: choked, subsonic everywhere downstream of the throat
   *   pe2: choked, normal shock standing at the exit plane
   *   pe3: design (fully supersonic, shock-free) exit pressure
   */
  function criticalPressures(AeAt, g) {
    const MeSub = machFromAreaRatio(AeAt, g, false);
    const MeSup = machFromAreaRatio(AeAt, g, true);
    const pe1 = pRatio(MeSub, g);
    const pe3 = pRatio(MeSup, g);
    const pe2 = pe3 * normalShock(MeSup, g).p2p1;
    return { MeSub, MeSup, pe1, pe2, pe3 };
  }

  const REGIMES = {
    none: 'No flow (back pressure equals chamber pressure)',
    reverse: 'Back pressure above chamber pressure: reverse flow, not modelled',
    subsonic: 'Subsonic throughout (not choked)',
    shock: 'Choked, normal shock in diverging section',
    over: 'Over-expanded (shocks outside the nozzle)',
    ideal: 'Ideally expanded (design condition)',
    under: 'Under-expanded (expansion outside the nozzle)'
  };

  /**
   * Solve the nozzle. Inputs (SI): gamma, R, p0, T0, pb, At, AeAt, AiAt, Lc, Ld,
   * contour, N (grid points), idealTol (relative band around design pb
   * treated as "ideally expanded", default 0.01).
   */
  function solve(inp) {
    const g = inp.gamma, R = inp.R, p0 = inp.p0, T0 = inp.T0, pb = inp.pb;
    const N = inp.N || 400;
    const tolIdeal = inp.idealTol == null ? 0.01 : inp.idealTol;
    validate(inp);
    const geo = makeGeometry(inp);
    const At = geo.At, AeAt = geo.AeAt, Ae = At * AeAt;
    const crit = criticalPressures(AeAt, g);
    const pbr = pb / p0;
    const rho0 = p0 / (R * T0);

    let regime, shock = null;
    // State descriptor used to evaluate any station.
    let AstarUp = At;          // sonic reference area upstream of any shock
    let choked = true;
    let MeSubUnchoked = null;

    if (pbr > 1 + 1e-12) {
      // pb > p0 would drive flow backwards into the chamber. This 1-D forward-flow model has no
      // solution for that case, so no flow results are reported (see 'reverse' below).
      regime = 'reverse';
      choked = false;
    } else if (pbr >= 1 - 1e-12) {
      regime = 'none';           // equal pressures: fluid at rest, zero thrust
      choked = false;
    } else if (pbr > crit.pe1) {
      regime = 'subsonic';
      choked = false;
      MeSubUnchoked = machFromPRatio(pbr, g);
      AstarUp = Ae / areaRatio(MeSubUnchoked, g); // virtual sonic area (> At)
    } else if (pbr >= crit.pe2) {
      regime = 'shock';
      // Exit is subsonic with pe = pb. Mass conservation fixes Me, then p02/p01.
      const Me = subsonicExitMachFromPeAe(pbr * AeAt, g);
      const p02p01 = Math.min(1, pbr / pRatio(Me, g));
      const M1 = machFromShockP0Ratio(p02p01, g);
      const ns = normalShock(M1, g);
      const AsAt = Math.min(AeAt, areaRatio(M1, g));
      shock = Object.assign({}, ns, {
        AsAt,
        x: geo.xFromDivergingAreaRatio(AsAt),
        A2starAt: 1 / ns.p02p01 // A2*/A1* = p01/p02
      });
    } else if (Math.abs(pbr - crit.pe3) <= tolIdeal * crit.pe3) {
      regime = 'ideal';
    } else if (pbr > crit.pe3) {
      regime = 'over';
    } else {
      regime = 'under';
    }

    // Local state at area ratio A/At and position x.
    function stateAt(x) {
      const A = geo.area(x);
      if (regime === 'none' || regime === 'reverse') return { M: 0, p0loc: p0 };
      if (!choked) {
        return { M: machFromAreaRatio(A / AstarUp, g, false), p0loc: p0 };
      }
      if (x < 0) return { M: machFromAreaRatio(A / At, g, false), p0loc: p0 };
      if (shock && x > shock.x) {
        const p02 = p0 * shock.p02p01;
        return { M: machFromAreaRatio(A / (At * shock.A2starAt), g, false), p0loc: p02 };
      }
      return { M: machFromAreaRatio(A / At, g, true), p0loc: p0 };
    }

    function pack(x, st) {
      const tr = tRatio(st.M, g);
      const p = st.p0loc * pRatio(st.M, g);
      const T = T0 * tr;
      const rho = p / (R * T);
      return { x, A: geo.area(x), r: geo.radius(x), M: st.M,
               p, T, rho, p_p0: p / p0, T_T0: tr, rho_rho0: rho / rho0,
               u: st.M * Math.sqrt(g * R * T) };
    }

    // Grid: uniform in x, plus the throat, plus both sides of any shock.
    const xs = [];
    const L = geo.Lc + geo.Ld;
    for (let i = 0; i <= N; i++) xs.push(-geo.Lc + L * i / N);
    xs.push(0);
    xs.sort((a, b) => a - b);
    const points = [];
    let shockInserted = false;
    function insertShock() {
      // The shock is a discontinuity: upstream then downstream state at the same x.
      points.push(pack(shock.x, { M: shock.M1, p0loc: p0 }));
      points.push(pack(shock.x, { M: shock.M2, p0loc: p0 * shock.p02p01 }));
      shockInserted = true;
    }
    for (const x of xs) {
      if (points.length && Math.abs(points[points.length - 1].x - x) < 1e-15) continue;
      if (shock && !shockInserted && x > shock.x) insertShock();
      points.push(pack(x, stateAt(x)));
    }
    if (shock && !shockInserted) insertShock(); // shock at the exit plane

    // Exit conditions.
    let exit;
    if (regime === 'none' || regime === 'reverse') {
      exit = pack(geo.Ld, { M: 0, p0loc: p0 });
    } else if (regime === 'shock' && shock.AsAt >= AeAt - 1e-12) {
      exit = pack(geo.Ld, { M: shock.M2, p0loc: p0 * shock.p02p01 });
    } else {
      exit = pack(geo.Ld, stateAt(geo.Ld));
    }

    const reverse = regime === 'reverse';
    const cfIdealValid = regime === 'over' || regime === 'ideal' || regime === 'under';
    const mdot = reverse ? null : regime === 'none' ? 0
      : choked ? chokedMassFlow(p0, T0, At, g, R)
      : exit.rho * exit.u * Ae;
    // Thrust = momentum term + pressure term, reported separately as well as summed.
    // In the 'none' band (|pb/p0 - 1| <= 1e-12) the pressures are equal by definition: both terms are 0.
    const thrustMomentum = reverse ? null : regime === 'none' ? 0 : mdot * exit.u;
    const thrustPressure = reverse ? null : regime === 'none' ? 0 : (exit.p - pb) * Ae;
    const thrust = reverse ? null : thrustMomentum + thrustPressure;
    const CF = reverse ? null : thrust / (p0 * At);
    const cstar = mdot > 0 ? p0 * At / mdot : null;
    const Isp = mdot > 0 ? thrust / (mdot * G0) : null;
    // With pb > p0 the only defined quantity is the static pressure difference acting on the exit
    // area, (p0 - pb) Ae. It is not a thrust and the real (reverse) flow is not computed.
    const pressureAreaTerm = reverse ? (p0 - pb) * Ae : null;

    const notes = [];
    if (reverse) notes.push('Back pressure exceeds chamber pressure (pb/p0 = ' + pbr.toFixed(4) + '). ' +
      'Gas would flow backwards into the chamber; this forward-flow model does not solve that case, ' +
      'so no mass flow, thrust or C<sub>F</sub> is given. The profiles show the chamber state only.');
    if (regime === 'over') {
      const ratio = exit.p / pb;
      // Summerfield criterion (empirical): separation likely when pe/pb < ~0.4.
      if (ratio < 0.4) notes.push('pe/pb = ' + ratio.toFixed(3) +
        ' < ~0.4: real nozzles are likely to separate (Summerfield criterion). ' +
        'This 1-D model does not include separation.');
    }
    if (regime === 'shock' && shock.AsAt >= AeAt - 1e-9)
      notes.push('Normal shock sits at the exit plane.');
    if (regime === 'shock' && shock.M1 - 1 < 1e-6)
      notes.push('Back pressure equals the first critical value: sonic throat, subsonic elsewhere.');

    return {
      inputs: inp, geometry: geo, critical: crit, regime, regimeLabel: REGIMES[regime],
      choked, shock, points, exit, mdot, thrust, CF, cstar, Isp, Ae, notes,
      thrustMomentum, thrustPressure, pressureAreaTerm, flowModelled: !reverse,
      // Closed-form C_F only where its assumptions hold (choked, shock-free); otherwise null.
      CFidealValid: cfIdealValid,
      CFideal: cfIdealValid ? idealThrustCoefficient(exit.p / p0, pbr, AeAt, g) : null
    };
  }

  function validate(inp) {
    const req = ['gamma', 'R', 'p0', 'T0', 'pb', 'At', 'AeAt', 'AiAt', 'Lc', 'Ld'];
    for (const k of req) {
      if (typeof inp[k] !== 'number' || !isFinite(inp[k])) throw new RangeError(k + ' must be a finite number');
    }
    if (!(inp.gamma > 1 && inp.gamma < 3)) throw new RangeError('gamma must be between 1 and 3');
    if (!(inp.R > 0)) throw new RangeError('R must be positive');
    if (!(inp.p0 > 0 && inp.T0 > 0)) throw new RangeError('p0 and T0 must be positive');
    if (!(inp.pb >= 0)) throw new RangeError('Back pressure must be >= 0');
    if (!(inp.At > 0)) throw new RangeError('Throat area must be positive');
    if (!(inp.AeAt > 1)) throw new RangeError('Ae/At must be greater than 1');
    if (!(inp.AiAt > 1)) throw new RangeError('Ai/At must be greater than 1');
    if (!(inp.Lc > 0 && inp.Ld > 0)) throw new RangeError('Section lengths must be positive');
  }

  return {
    G0, tRatio, pRatio, rhoRatio, areaRatio, machFromAreaRatio, machFromPRatio,
    normalShock, machFromShockP0Ratio, subsonicExitMachFromPeAe, chokedMassFlow,
    idealThrustCoefficient, makeGeometry, criticalPressures, solve, REGIMES
  };
});
