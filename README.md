# De Laval Nozzle Simulator

An interactive, browser-based model of steady flow through a converging-diverging
(de Laval) nozzle. Change the gas, chamber conditions, geometry and back pressure, and
the page shows the flow regime, the Mach, pressure, temperature and density
distributions along the nozzle, the normal-shock location (if any), and the exit
conditions, mass flow, thrust and thrust coefficient.

**Live page:** https://harshjoshi7.github.io/de-laval-nozzle-simulator/

![The simulator with an over-expanded air nozzle: flow regime bar, nozzle coloured by Mach number, exit conditions and thrust](docs/simulator.jpg)

It is a static site (plain HTML, CSS and JavaScript, no libraries, no build step), so it
runs from GitHub Pages or from any local web server.

## What it computes

| Input | Unit |
|---|---|
| Ratio of specific heats γ, gas constant R | –, J/(kg·K) |
| Chamber (stagnation) pressure p₀ and temperature T₀ | kPa, K |
| Throat area Aₜ, exit/throat area ratio Aₑ/Aₜ, inlet/throat area ratio Aᵢ/Aₜ | cm², –, – |
| Converging and diverging section lengths; wall contour | cm |
| Back (ambient) pressure p_b | kPa |

Outputs: flow regime; M, p/p₀, T/T₀ and ρ/ρ₀ against axial position; nozzle drawing
coloured by Mach number with the shock marked; exit Mach number, pressure,
temperature, density and velocity; mass flow rate (kg/s); thrust (N or kN); thrust
coefficient C_F; characteristic velocity c* (m/s); specific impulse I_sp (s); shock
position, area ratio, upstream/downstream Mach numbers and stagnation-pressure loss;
and the three critical back pressures.

Gas presets: air, nitrogen, helium, carbon dioxide, and an approximate "hot combustion
products" case (γ = 1.20, R = 378 J/(kg·K), roughly a 22 g/mol exhaust). The last is
an illustrative round-number case, not a specific propellant.

## Physics

The model is the classical quasi-one-dimensional nozzle theory found in, for example,
J. D. Anderson, *Modern Compressible Flow*, Ch. 5, and Sutton & Biblarz, *Rocket
Propulsion Elements*, Ch. 3.

**Isentropic relations** (ratios to stagnation values):

- T/T₀ = [1 + (γ−1)/2 · M²]⁻¹
- p/p₀ = (T/T₀)^(γ/(γ−1)),  ρ/ρ₀ = (T/T₀)^(1/(γ−1))
- A/A* = (1/M) · [(2/(γ+1)) · (1 + (γ−1)/2 · M²)]^((γ+1)/(2(γ−1)))

For a given A/A* there is one subsonic and one supersonic Mach number; both are found
by bisection.

**Normal shock** (upstream Mach M₁ > 1): the standard Rankine–Hugoniot results for
M₂, p₂/p₁, ρ₂/ρ₁, T₂/T₁ and the stagnation-pressure ratio p₀₂/p₀₁. Because the mass
flow is conserved, the sonic reference area grows across the shock:
A₂*/A₁* = p₀₁/p₀₂.

**Flow regimes.** For a fixed Aₑ/Aₜ the back-pressure ratio p_b/p₀ decides the regime,
through three critical values:

| Range of p_b/p₀ | Regime |
|---|---|
| p_b = p₀ (within 1e-12) | no flow: gas at rest, ṁ = F = C_F = 0 |
| p_b > p₀ | not modelled: the flow would reverse into the chamber. No mass flow, thrust or C_F is given; only the static pressure-area term (p₀ − p_b)Aₑ is shown, labelled as not thrust |
| p_e1 < p_b < p₀ | subsonic throughout; throat not sonic (venturi); mass flow depends on p_b |
| p_e2 ≤ p_b ≤ p_e1 | choked; normal shock in the diverging section (at the throat when p_b = p_e1, at the exit plane when p_b = p_e2) |
| p_e3 < p_b < p_e2 | over-expanded: nozzle flows full and supersonic; oblique shocks outside the exit |
| p_b ≈ p_e3 (±1 %) | ideally expanded (design condition) |
| p_b < p_e3 | under-expanded: expansion fans outside the exit |

where p_e1 = p/p₀ at the subsonic solution of A/A* = Aₑ/Aₜ, p_e3 = p/p₀ at the
supersonic solution, and p_e2 = p_e3 · (p₂/p₁ across a normal shock at the design exit
Mach number).

**Shock location.** In the shock regime the exit flow is subsonic and pₑ = p_b. Mass
conservation with A₁* = Aₜ gives the exit Mach number directly:

Mₑ² = −1/(γ−1) + √[ 1/(γ−1)² + (2/(γ−1)) · (2/(γ+1))^((γ+1)/(γ−1)) · (p₀Aₜ / (pₑAₑ))² ]

Then p₀₂/p₀₁ = (pₑ/p₀) / (pₑ/p₀₂ at Mₑ), M₁ follows from the normal-shock relation, and
the shock sits where A/Aₜ equals A/A* at M₁ on the supersonic branch.

**Subsonic (unchoked) case.** The exit Mach number follows from pₑ = p_b with
isentropic flow from p₀; a virtual sonic area A* = Aₑ / (A/A* at Mₑ) (larger than Aₜ)
then gives the Mach number everywhere.

**Performance.**

- Choked mass flow: ṁ = p₀ Aₜ √(γ/(R T₀)) · (2/(γ+1))^((γ+1)/(2(γ−1))). Unchoked: ṁ = ρₑuₑAₑ.
- Thrust: F = ṁ uₑ + (pₑ − p_b) Aₑ (the momentum and pressure terms are also listed separately)
- Thrust coefficient: C_F = F / (p₀ Aₜ);  c* = p₀Aₜ/ṁ;  I_sp = F / (ṁ g₀), g₀ = 9.80665 m/s²

For a conical contour the page also shows the half-angle α and the divergence factor
λ = (1 + cos α)/2, with C_F recomputed using λ on the momentum term. This is a
separate correction; the main results are the 1-D values.

**Geometry.** Cross-sections are circular. x = 0 is the throat. The converging
section is a smooth cosine blend from the inlet radius to the throat radius. The
diverging section is conical (straight wall), parabolic (bell-like: wall parallel to
the axis at the exit) or cosine (smooth at throat and exit). In quasi-1D theory the
contour changes only where along x each area ratio occurs; it does not change the exit
conditions, mass flow or thrust (except through the optional λ factor).

## Assumptions and limitations

- Steady, adiabatic, inviscid flow; no wall friction, heat transfer or boundary layer.
- Calorically perfect gas: constant γ and R; no dissociation, condensation or
  chemical reaction (frozen composition). Hot-gas results are therefore approximate.
- Quasi-one-dimensional: properties are uniform across each section; the flow is
  assumed axial. Divergence losses are only shown as the optional λ estimate.
- A shock inside the nozzle is a single normal shock. Real over-expanded nozzles with
  a shock inside often show shock–boundary-layer interaction, lambda shocks and flow
  separation instead.
- Flow separation is not modelled. When pₑ/p_b < about 0.4 in the over-expanded
  regime the page warns that separation is likely (Summerfield criterion, an
  empirical rule of thumb); the computed values still assume attached flow.
- The jet drawn outside the exit (oblique shocks, expansion fans, jet boundary) is a
  schematic only. The plume is not computed.
- The ±1 % band used to label "ideally expanded" is a display choice; physically the
  design point is a single back pressure.
- Very near p_b = p_e1 the shock Mach number is very sensitive to p_b (M₁ − 1 grows
  roughly as the cube root of the pressure change), so displayed shock values there
  carry more round-off.

## Validation

`tests/validate.js` checks the physics module against reference values and
independent relations. Run it with Node.js (no dependencies):

```
node tests/validate.js
```

It currently reports 87 passing checks, including:

- Isentropic table values for γ = 1.4 (NACA Report 1135; Anderson, *Modern
  Compressible Flow*, App. A): e.g. at M = 2, A/A* = 1.6875, p/p₀ = 0.12780,
  T/T₀ = 0.55556, ρ/ρ₀ = 0.23005; p*/p₀ = 0.52828.
- Inverse area–Mach relation: A/A* = 2 gives M = 0.30590 (subsonic) and 2.1972
  (supersonic).
- Normal-shock table values for γ = 1.4 (NACA 1135; Anderson App. B) at M₁ = 2 and 3:
  M₂, p₂/p₁, ρ₂/ρ₁, T₂/T₁, p₀₂/p₀₁.
- Anderson, *Modern Compressible Flow*, Example 5.4 (Aₑ/Aₜ = 10.25, p₀ = 5 atm,
  T₀ = 600 °R): Mₑ = 3.95, pₑ = 0.035 atm, Tₑ = 145 °R, to the book's three figures.
- Regime classification for Aₑ/Aₜ = 2 across all six regimes.
- Shock-in-nozzle consistency: exit pressure equals back pressure, upstream shock Mach
  matches the area ratio at the shock, exit mass flow equals the choked throat mass
  flow, and the pressure jump in the computed profile equals the normal-shock p₂/p₁;
  the shock moves to the exit at p_b = p_e2 and to the throat at p_b = p_e1.
- Thrust coefficient from F = ṁuₑ + (pₑ − p_b)Aₑ agrees with the closed-form ideal C_F
  expression (Sutton & Biblarz); the choked-flow coefficient for air (≈ 0.0404 in
  SI units) is reproduced.
- The closed-form ideal C_F (`CFideal` in the solver result) assumes a choked throat and isentropic flow from the chamber to the exit. It is reported only in the over-, ideally and under-expanded regimes, where it equals the computed C_F to 1e-9 (`CFidealValid: true`). With a shock in the nozzle or an unchoked (subsonic) nozzle it is `null`: the formula would overstate C_F by up to about 8× there. The computed C_F is always given. The page shows only the computed C_F.

These checks confirm that the code implements the textbook quasi-1D relations
correctly. They do not show that quasi-1D theory predicts a real nozzle well; see the
limitations above.

## Running locally

Open the folder with any static web server, for example:

```
python -m http.server 8000
```

then browse to http://localhost:8000/. Opening `index.html` directly from disk also
works in most browsers.

## Files

```
index.html        page layout and inputs
css/style.css     styling
js/physics.js     nozzle physics (no browser dependencies; also usable from Node)
js/plot.js        small SVG line-plot helper
js/app.js         input handling and drawing
tests/validate.js validation script
```

## References

- Ames Research Staff, *Equations, Tables, and Charts for Compressible Flow*, NACA
  Report 1135, 1953.
- J. D. Anderson, *Modern Compressible Flow: With Historical Perspective*, 3rd ed.,
  McGraw-Hill, 2003, Ch. 3 and 5.
- G. P. Sutton and O. Biblarz, *Rocket Propulsion Elements*, 9th ed., Wiley, 2017, Ch. 3.

## Licence

MIT, see [LICENSE](LICENSE).
