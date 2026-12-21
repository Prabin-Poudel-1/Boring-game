# Phase 3 report — Vehicle simulation

## Implemented

- Replaced the Phase 2 rotation-locked kinematic test body with a full 6-DOF dynamic Rapier rigid-body `VehicleController` running at **240 Hz** (4 internal physics substeps per 1/60 s simulation tick).
- **Tire & surface model** (`src/engine/vehicle/surface.ts`, `src/engine/vehicle/tire.ts`):
  - World-aware surface classification across `asphalt`, `bridge`, `gravel`, `dirt`, `grass`, `rock`, `mud`, and `snow`, including deterministic micro-bumpiness on unpaved terrain and road shoulders.
  - Pacejka-style longitudinal and lateral slip curves, combined-slip friction ellipse normalization, load-sensitive grip scaling, and surface rolling resistance/sinkage drag.
  - Stabilized quasi-static wheel-road torque balance eliminating explicit-Euler slip oscillation while preserving wheelspin near and beyond peak surface grip.
- **Four-corner suspension** (`src/engine/vehicle/suspension.ts`):
  - Raycast hardpoints with progressive bump stops, asymmetric bump/rebound damping, front/rear anti-roll bar roll coupling, and vertical normal-load clamping.
  - Widened the flat roadbed shoulder transition in `src/world/region/index.ts` (`ramp(half + 1.6, half + 13, d)`) after 6-DOF raycasts revealed diagonal 4 m terrain cliff drops beside the Seti bridge abutment.
- **Steering geometry** (`src/engine/vehicle/steering.ts`):
  - Ackermann inner/outer front angles, speed-sensitive steering lock curve, rack rate limiting with speed-scaled self-centering, and subtle counter-steer damping.
- **Drivetrain, aero & braking** (`src/engine/vehicle/drivetrain.ts`, `src/engine/vehicle/aero.ts`, `src/engine/vehicle/brakes.ts`):
  - Interpolated engine torque curve, 5-speed automatic transmission with shift hysteresis and reverse/neutral logic, launch clutch smoothing, lift-off engine braking, `2WD` / `4WD` / `4L` transfer-case torque splitting, and limited-slip axle bias.
  - Himalayan barometric air density scaling aerodynamic drag, downforce, and turbocharged altitude engine derating.
  - Separate `Space` ABS service brake vs `S` reverse intent, `B` rear handbrake lockup, static hill-hold on steep mountain grades, and brake rotor heating/fade modeling.
- **Vehicle presets, articulated GLB & visual feedback**:
  - Three selectable tuning presets (`Trail Scout`, `Mustang Hauler`, `Annapurna Rally`) in `src/engine/vehicle/spec.ts` and the Settings menu.
  - Regenerated `public/assets/trail-scout.glb` with articulated wheel/steering pivots (`steer-fl`/`wheel-fl`, `steer-fr`/`wheel-fr`, `wheel-rl`, `wheel-rr`) and active brake, reverse, and headlight lenses.
  - Pooled gravel/dirt/snow dust particles (`src/gameplay/vehicles/dust.ts`) driven by wheel slip and surface type.
- **Cameras, audio, HUD & persistence**:
  - Five camera modes (`Follow`, `ChaseFar`, `Hood`, `Wheel`, `Free`) with speed-reactive FOV, turn look-ahead, and suspension head movement.
  - RPM/load-driven engine harmonics, speed-scaled wind, and surface-aware tire scrub/gravel noise in `Soundscape.ts`.
  - Live HUD gear, RPM redline bar, drive mode chip, surface/grade/brake temp badges, ABS/HOLD alert, and 4-wheel suspension compression/slip indicator.
  - Version 3 checkpoints persisting `driveMode` and `presetId` with backward migration from v1 and v2.

## Verification

| Check | Result |
| --- | --- |
| TypeScript strict compilation (`npm run typecheck`) | Pass |
| World & checkpoint v1/v2/v3 checks (`npm run verify:world`) | Pass — 4,096 × 4,096 m, 6 roads, 11.12 km, seam continuous, v1/v2/v3 migration validated |
| Physics integration (`npm run verify:physics`) | Pass — terrain drops, controls, braking, building/bridge colliders, bridge crossing, tile unload/budget (max 20), world boundary |
| Vehicle unit & handling scenarios (`npm run verify:vehicle`) | Pass — all unit assertions and 8/8 dynamic scenarios |

### Repeatable mountain handling scenarios (`npm run verify:vehicle`)

| Scenario | Result | Measured outcome |
| --- | --- | --- |
| `hill-hold-grade` | Pass | Drifted **2.2 cm** over 3 s on steep grade with handbrake |
| `uphill-grade-4l` | Pass | Climbed **5.37 m** in 6 s (`4L`), peak pitch **9.0°** |
| `downhill-engine-brake` | Pass | Decelerated **9.6 → 2.0 m/s** lifting off downhill |
| `braking-asphalt` | Pass | Stopped from **43 km/h** in **8.3 m** on asphalt (`ABS=true`) |
| `braking-dirt` | Pass | Stopped from **38 km/h** in **7.8 m** on dirt trail (`ABS=true`) |
| `hairpin-cornering` | Pass | Turned **49°** with peak body roll **6.3°** |
| `rough-dirt-suspension` | Pass | **53%** active suspension travel span on dirt (`slip active=true`) |
| `seti-bridge-crossing` | Pass | Crossed **212.4 m** over Seti bridge (`min Y=76.7 m`) |

Note on braking comparison: `braking-asphalt` runs on the slightly downhill Seti–Kali Gandaki Road while `braking-dirt` runs on the slightly uphill Dhaulagiri Viewpoint Trail, which accounts for the shorter absolute stopping distance on dirt despite lower `muPeak` (`0.68` vs `1.02`).

## Known limitations

- Tire forces use a quasi-static wheel-road torque balance rather than a fully implicit 1 kHz tire relaxation-length solver, so transient clutch-kick wheelspin and skid-mark decals are simplified.
- Only one GLB body (`trail-scout.glb`) is authored; presets change suspension, drivetrain, steering, mass, and tire tuning rather than mesh geometry.
- Headlights cast local spotlights and emissive lens glow, but dynamic day/night cycles, weather wetness, and spatialized 3D audio remain Phase 5 work.
- The automated benchmark autopilot follows the first road centerline dynamically; interactive production-browser frame pacing and visual inspection across WebGPU/WebGL 2 are still recommended on target hardware.
- Missions, fuel consumption, mechanical damage, currency, and upgrades remain Phase 4 work.

## Local commands

```sh
npm run typecheck
npm run verify:world
npm run verify:physics
npm run verify:vehicle
npm run build
```
