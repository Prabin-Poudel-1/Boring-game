# Project Himalaya

A browser-based Himalayan driving and exploration sandbox. Phase 3 replaces the Phase 2 kinematic test body with a 240 Hz 6-DOF dynamic vehicle simulation (tire slip curves, four-corner suspension, Ackermann steering, ABS braking, 2WD/4WD/4L drivetrain, articulated GLB wheels, dust particles, and five camera modes) across the fictional 4 × 4 km Kali Gandaki–inspired region.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite in a hardware-accelerated browser. Three.js uses WebGPU when available and falls back to WebGL 2. Force the fallback renderer with `?backend=webgl`.

## Controls

| Input | Driving cameras | Free camera |
| --- | --- | --- |
| W / S or ↑ / ↓ | Accelerate or brake/reverse | Fly along view direction |
| A / D or ← / → | Steer | Strafe |
| Shift | Full throttle / sport shift | Fly faster |
| Space | Service brake (ABS) | Hold position |
| B | Handbrake (rear wheel lock) | — |
| G | Cycle drivetrain (`2WD` / `4WD` / `4L`) | — |
| L | Toggle headlights | Toggle headlights |
| V | Recover vehicle upright | — |
| Drag on scene | Orbit camera | Look around |
| Scroll | Adjust distance | Adjust FOV |
| C | Cycle camera (`Follow`, `ChaseFar`, `Hood`, `Wheel`, `Free`) | Same |
| R | Return to road start | Return to road start |
| M | Open or close regional map | Same |
| H | Toggle developer diagnostics | Same |
| Escape | Pause or resume | Same |

Graphics quality, vehicle setup (`Trail Scout`, `Mustang Hauler`, `Annapurna Rally`), drivetrain mode, headlights, and local IndexedDB checkpoints (v3 with migration from v1/v2) are accessible in the menu.

## Build and verification

```sh
npm run typecheck
npm run verify:world
npm run verify:physics
npm run verify:vehicle
npm run build
npm run preview
```

`npm run verify:world` validates deterministic terrain, route connectivity/grade, seams, and v1/v2/v3 checkpoint migration. `npm run verify:physics` verifies dynamic vehicle drops, driving, braking, building/bridge colliders, bridge crossing, tile unloading/budget, and world boundaries. `npm run verify:vehicle` runs unit assertions across every vehicle subsystem plus 8 repeatable mountain handling scenarios (see [PHASE_3_REPORT.md](PHASE_3_REPORT.md)).

For a 60-second automatic driving benchmark, open the production app with `?benchmark=1`. Regenerate the articulated GLB with `node tools/build-trail-scout.mjs`. Bundled Barlow fonts are under the SIL Open Font License in `public/fonts/`.

See [ARCHITECTURE.md](ARCHITECTURE.md), [PHASE_1_REPORT.md](PHASE_1_REPORT.md), [PHASE_2_REPORT.md](PHASE_2_REPORT.md), [PHASE_3_REPORT.md](PHASE_3_REPORT.md), and [ROADMAP.md](ROADMAP.md).
