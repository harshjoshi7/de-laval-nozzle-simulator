/*
 * Validation of js/physics.js against published table values and
 * independent closed-form relations. Run with:  node tests/validate.js
 * Exits with code 1 if any check fails. No dependencies.
 */
'use strict';
const path = require('path');
const N = require(path.join(__dirname, '..', 'js', 'physics.js'));

let pass = 0, fail = 0;
function check(name, got, want, relTol) {
  const err = Math.abs(got - want) / Math.max(Math.abs(want), 1e-12);
  const ok = err <= relTol;
  if (ok) pass++; else fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name.padEnd(58) +
    ' got ' + got.toPrecision(6).padStart(10) + '  ref ' + String(want).padStart(9) +
    '  rel.err ' + err.toExponential(1));
}
function checkTrue(name, cond) {
  if (cond) pass++; else fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name);
}

const g = 1.4;
// Table values are quoted to 4-5 significant figures, so compare at 5e-4 relative.
const T = 5e-4;

console.log('\n-- Isentropic flow, gamma = 1.4 (NACA Report 1135 / Anderson MCF App. A) --');
check('M=2.0  A/A*', N.areaRatio(2, g), 1.6875, T);
check('M=2.0  p/p0', N.pRatio(2, g), 0.12780, T);
check('M=2.0  T/T0', N.tRatio(2, g), 0.55556, T);
check('M=2.0  rho/rho0', N.rhoRatio(2, g), 0.23005, T);
check('M=3.0  A/A*', N.areaRatio(3, g), 4.2346, T);
check('M=3.0  p/p0', N.pRatio(3, g), 0.027224, T);
check('M=0.5  A/A*', N.areaRatio(0.5, g), 1.3398, T);
check('M=0.5  p/p0', N.pRatio(0.5, g), 0.84302, T);
check('M=1.0  p*/p0 (critical pressure ratio)', N.pRatio(1, g), 0.52828, T);
check('M=1.0  A/A*', N.areaRatio(1, g), 1.0, 1e-12);

console.log('\n-- Inverse area-Mach relation, gamma = 1.4 --');
check('A/A*=2  subsonic M', N.machFromAreaRatio(2, g, false), 0.30590, T);
check('A/A*=2  supersonic M', N.machFromAreaRatio(2, g, true), 2.1972, T);
check('A/A*=1.6875 supersonic M (round trip)', N.machFromAreaRatio(N.areaRatio(2, g), g, true), 2, 1e-10);
check('p/p0=0.12780 -> M', N.machFromPRatio(0.12780, g), 2.0, T);

console.log('\n-- Normal shock, gamma = 1.4 (NACA 1135 / Anderson MCF App. B) --');
let s = N.normalShock(2, g);
check('M1=2  M2', s.M2, 0.57735, T);
check('M1=2  p2/p1', s.p2p1, 4.5, T);
check('M1=2  rho2/rho1', s.r2r1, 2.6667, T);
check('M1=2  T2/T1', s.T2T1, 1.6875, T);
check('M1=2  p02/p01', s.p02p01, 0.72087, T);
s = N.normalShock(3, g);
check('M1=3  M2', s.M2, 0.47519, T);
check('M1=3  p2/p1', s.p2p1, 10.333, T);
check('M1=3  rho2/rho1', s.r2r1, 3.8571, T);
check('M1=3  T2/T1', s.T2T1, 2.6790, T);
check('M1=3  p02/p01', s.p02p01, 0.32834, T);
check('p02/p01=0.72087 -> M1', N.machFromShockP0Ratio(0.72087, g), 2.0, T);

console.log('\n-- Anderson MCF Example 5.4: Ae/At = 10.25, p0 = 5 atm, T0 = 600 R --');
// Book answers (3 significant figures): Me = 3.95, pe = 0.035 atm, Te = 145 R.
const Me = N.machFromAreaRatio(10.25, g, true);
check('exit Mach', Me, 3.95, 5e-3);
check('exit pressure, atm', 5 * N.pRatio(Me, g), 0.035, 2e-2);
check('exit temperature, R', 600 * N.tRatio(Me, g), 145, 5e-3);

console.log('\n-- Full nozzle solver: regime boundaries for Ae/At = 2, gamma = 1.4 --');
const base = { gamma: g, R: 287.05, p0: 1e6, T0: 500, At: 1e-3, AeAt: 2, AiAt: 4,
               Lc: 0.08, Ld: 0.15, contour: 'conical', N: 400 };
const crit = N.criticalPressures(2, g);
check('pe1/p0 = p/p0 at M_sub(A/A*=2)', crit.pe1, N.pRatio(0.30590, g), T);
check('pe3/p0 = p/p0 at M_sup(A/A*=2)', crit.pe3, N.pRatio(2.1972, g), T);
check('pe2/p0 = pe3/p0 * p2/p1(Me)', crit.pe2, crit.pe3 * N.normalShock(2.1972, g).p2p1, T);
const regimeAt = (pbr) => N.solve(Object.assign({}, base, { pb: pbr * base.p0 })).regime;
checkTrue('pb/p0 = 0.99      -> subsonic', regimeAt(0.99) === 'subsonic');
checkTrue('pb/p0 = 0.70      -> shock in nozzle', regimeAt(0.70) === 'shock');
checkTrue('pb/p0 = 0.30      -> over-expanded', regimeAt(0.30) === 'over');
checkTrue('pb/p0 = pe3/p0    -> ideally expanded', regimeAt(crit.pe3) === 'ideal');
checkTrue('pb/p0 = 0.02      -> under-expanded', regimeAt(0.02) === 'under');
checkTrue('pb/p0 = 1         -> no flow', regimeAt(1) === 'none');

console.log('\n-- Shock-in-nozzle solution: independent consistency checks --');
for (const pbr of [0.85, 0.70, 0.60]) {
  const r = N.solve(Object.assign({}, base, { pb: pbr * base.p0 }));
  const sh = r.shock;
  // 1) Exit static pressure must equal the back pressure (subsonic exit).
  check('pb/p0=' + pbr + '  exit p = pb', r.exit.p, pbr * base.p0, 1e-8);
  // 2) Shock jump: M1 from the isentropic area ratio at the shock location.
  check('pb/p0=' + pbr + '  M1 matches A_s/A_t on supersonic branch',
        N.machFromAreaRatio(sh.AsAt, g, true), sh.M1, 1e-8);
  // 3) Mass flow at exit (rho u A) equals the choked throat mass flow.
  check('pb/p0=' + pbr + '  mdot exit = mdot throat',
        r.exit.rho * r.exit.u * r.Ae, r.mdot, 1e-8);
  // 4) Static pressure jump across the shock in the computed profile.
  const i = r.points.findIndex((p, k) => k > 0 && p.x === r.points[k - 1].x && p.x > 0);
  check('pb/p0=' + pbr + '  profile p2/p1 at shock = normal-shock p2/p1',
        r.points[i].p / r.points[i - 1].p, sh.p2p1, 1e-8);
}
// Shock at exit plane when pb = pe2, and shock at throat when pb = pe1.
let r = N.solve(Object.assign({}, base, { pb: crit.pe2 * base.p0 }));
check('pb = pe2 -> shock area ratio = Ae/At', r.shock.AsAt, 2, 1e-6);
r = N.solve(Object.assign({}, base, { pb: crit.pe1 * base.p0 * (1 - 1e-9) }));
check('pb = pe1 -> shock Mach M1 = 1 (at throat)', r.shock.M1, 1, 1e-3);

console.log('\n-- Closed-form ideal CF: reported only where it applies --');
{
  const reg = {};
  for (const AeAt of [1.5, 2, 4, 10]) for (const gg of [1.2, 1.4]) for (let i = 1; i < 200; i++) {
    const rr = N.solve(Object.assign({}, base, { gamma: gg, AeAt, pb: (i / 200) * base.p0 }));
    const k = rr.regime, ok = ['over', 'ideal', 'under'].includes(k);
    reg[k] = reg[k] || { n: 0, bad: 0 };
    reg[k].n++;
    const good = ok ? rr.CFidealValid === true && Math.abs(rr.CFideal - rr.CF) <= 1e-9 * Math.abs(rr.CF)
                    : rr.CFidealValid === false && rr.CFideal === null && Number.isFinite(rr.CF);
    if (!good) reg[k].bad++;
  }
  for (const k of ['subsonic', 'shock', 'over', 'ideal', 'under'])
    checkTrue(`${k}: ideal CF ${['over', 'ideal', 'under'].includes(k) ? 'equals CF (1e-9)' : 'null (choked/isentropic assumption fails), CF still finite'} in ${reg[k] ? reg[k].n : 0} cases`, reg[k] && reg[k].n > 0 && reg[k].bad === 0);
}
console.log('\n-- Mass flow and thrust: two independent routes --');
for (const pbr of [0.30, crit.pe3, 0.02]) {
  r = N.solve(Object.assign({}, base, { pb: pbr * base.p0 }));
  check('pb/p0=' + pbr.toFixed(4) + '  CF (mdot*ue + (pe-pb)Ae) vs closed form', r.CF, r.CFideal, 1e-9);
  check('pb/p0=' + pbr.toFixed(4) + '  exit rho*u*A vs choked formula', r.exit.rho * r.exit.u * r.Ae, r.mdot, 1e-8);
}
// Choked mass flow, air, p0 = 1 MPa, T0 = 500 K, At = 10 cm^2:
// mdot = 0.040418 * p0 * At / sqrt(T0)  (the 0.0404 coefficient for air, Anderson/Sutton)
check('choked mdot coefficient for air (kg K^0.5 / (N s))',
      N.chokedMassFlow(1e6, 500, 1e-3, 1.4, 287.05) * Math.sqrt(500) / (1e6 * 1e-3), 0.040418, 1e-3);
// Subsonic (unchoked) flow: exit Mach from pb, mass flow from exit state.
r = N.solve(Object.assign({}, base, { pb: 0.99 * base.p0 }));
check('subsonic: exit Mach from pe/p0 = 0.99', r.exit.M, N.machFromPRatio(0.99, g), 1e-8);
checkTrue('subsonic: throat Mach < 1', r.points.find((p) => p.x === 0).M < 1);


console.log('\n-- Throat-area roundoff (integer throat areas 1..100 cm^2, default case) --');
{
  const base = { gamma: 1.4, R: 287.05, p0: 1e6, T0: 500, pb: 101325, AeAt: 3, AiAt: 4,
                 Lc: 0.08, Ld: 0.15, N: 200 };
  for (const contour of ['conical', 'parabolic', 'cosine']) {
    let solved = 0, worst = 0;
    for (let a = 1; a <= 100; a++) {
      try {
        const r = N.solve(Object.assign({}, base, { contour, At: a * 1e-4 }));
        solved++;
        // Choked mdot is linear in At: mdot/At must be the same for every size.
        const ref = N.chokedMassFlow(base.p0, base.T0, 1, base.gamma, base.R);
        worst = Math.max(worst, Math.abs(r.mdot / (a * 1e-4) - ref) / ref);
      } catch (e) { /* counted as not solved */ }
    }
    checkTrue(contour + ': all 100 throat areas solve (got ' + solved + ')', solved === 100);
    check(contour + ': mdot/At constant across sizes (max rel. dev.)', 1 + worst, 1, 1e-12);
  }
  let threw = false;
  try { N.machFromAreaRatio(0.999, 1.4, true); } catch (e) { threw = true; }
  checkTrue('A/A* = 0.999 is still rejected as invalid', threw);
  checkTrue('A/A* = 1 - 2e-16 is treated as sonic (M = 1)', N.machFromAreaRatio(1 - 2e-16, 1.4, true) === 1);
  threw = false;
  try { N.solve(Object.assign({}, base, { contour: 'conical', At: 1e-3, pb: -1000 })); } catch (e) { threw = true; }
  checkTrue('negative back pressure is rejected', threw);
  threw = false;
  try { N.solve(Object.assign({}, base, { contour: 'conical', At: 1e-3, pb: NaN })); } catch (e) { threw = true; }
  checkTrue('empty (NaN) back pressure is rejected', threw);
}

console.log('\n-- Back pressure at or above chamber pressure --');
{
  const base = { gamma: 1.4, R: 287.05, p0: 1e6, T0: 500, At: 10e-4, AeAt: 3, AiAt: 4,
                 Lc: 0.08, Ld: 0.15, contour: 'conical', N: 200 };
  // Equal pressures: fluid at rest, everything zero.
  let r = N.solve(Object.assign({}, base, { pb: 1e6 }));
  checkTrue('pb = p0: regime none, flow modelled', r.regime === 'none' && r.flowModelled === true);
  // Expectation changed (Dec 2026): the closed-form ideal CF assumes a choked, isentropic nozzle,
  // which does not hold at rest, so it is now null there (it was 0).
  checkTrue('pb = p0: mdot, thrust and CF exactly 0; closed-form ideal CF not applicable (null)',
            r.mdot === 0 && r.thrust === 0 && r.CF === 0 && r.CFideal === null && r.CFidealValid === false && r.thrustPressure === 0);
  // pb > p0 (audit case 1,000 kPa / 1,100 kPa, At 10 cm^2, Ae/At 3): reverse flow, not modelled.
  r = N.solve(Object.assign({}, base, { pb: 1.1e6 }));
  checkTrue('pb > p0: regime reverse, flow not modelled', r.regime === 'reverse' && r.flowModelled === false);
  checkTrue('pb > p0: no mass flow, thrust, CF, ideal CF, Isp (null, not a number)',
            [r.mdot, r.thrust, r.CF, r.CFideal, r.Isp, r.thrustMomentum, r.thrustPressure].every((v) => v === null));
  check('pb > p0: static pressure-area term (p0 - pb) Ae = -300 N, reported separately',
        r.pressureAreaTerm, -300, 1e-12);
  checkTrue('pb > p0: note explains the unsupported case', r.notes.some((n) => /reverse|backwards/.test(n)));
  // Just below p0: ordinary subsonic flow; thrust = momentum + pressure terms.
  r = N.solve(Object.assign({}, base, { pb: 0.999e6 }));
  checkTrue('pb = 0.999 p0: subsonic with positive mass flow', r.regime === 'subsonic' && r.mdot > 0);
  for (const pbr of [0.999, 0.5, 0.2, 0.05, 0.01]) {
    r = N.solve(Object.assign({}, base, { pb: pbr * base.p0 }));
    check('pb/p0=' + pbr + '  thrust = momentum term + pressure term', r.thrust, r.thrustMomentum + r.thrustPressure, 1e-12);
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
