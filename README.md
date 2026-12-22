# Project Himalaya

Drive a 4×4 through a fictional 4 × 4 km Himalayan region. Take paid jobs between Baglung Bazaar, Kagbeni Ridge and Marpha Ridge, or explore the valley freely.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite in a hardware-accelerated browser. Three.js uses WebGPU when available and falls back to WebGL 2. Force the fallback renderer with `?backend=webgl`.

## Play your first route

1. Press **J** and choose **Morning post**. Stay parked for one second at Baglung to collect the mail.
2. Follow the highlighted road for 240 m. Brake with **Space** and stop within 14 m of the gold marker for one second. The first delivery pays Rs 450.
3. Press **J** for the ridge shuttle, followed by a three-stop survey. Completed jobs can be replayed. The service menu sells fuel, repairs and an 8 L tank upgrade. An empty tank qualifies for a free emergency litre.
4. Use **Escape → Save checkpoint** before leaving. Return to the same browser and local URL, including port, then choose **Load checkpoint**. One manual slot stores position, setup, active stop, completed routes, cash, fuel, damage and tank size. Loading a previous checkpoint rolls back later progress.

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
| V | Right a tipped vehicle on the nearest road within 12 m, otherwise lift in place | Same |
| Drag on scene | Orbit camera | Look around |
| Scroll | Adjust distance | Adjust FOV |
| C | Cycle camera (`Follow`, `ChaseFar`, `Hood`, `Wheel`, `Free`) | Same |
| R | Return to road start | Return to road start |
| J | Jobs and roadside service | Same |
| M | Open or close regional map | Same |
| H | Toggle developer diagnostics | Same |
| Escape | Pause or resume | Same |

Graphics quality, vehicle setup (`Trail Scout`, `Mustang Hauler`, `Annapurna Rally`), drivetrain mode, headlights, and local IndexedDB checkpoints (v4 with migration from v1–v3) are accessible in the menu.

## Build and verification

```sh
npm run typecheck
npm run verify:world
npm run verify:roadbed
npm run verify:physics
npm run verify:vehicle
npm run verify:career
npm run build
npm run preview
```

`npm run verify:world` validates deterministic terrain, route connectivity/grade, seams, and v1/v2/v3 checkpoint migration. `npm run verify:roadbed` checks the full paved width near Kagbeni Ridge at all three terrain detail levels. `npm run verify:physics` verifies dynamic vehicle drops, driving, braking, building/bridge colliders, bridge crossing, tile unloading/budget, and world boundaries. `npm run verify:vehicle` runs unit assertions across every vehicle subsystem plus 8 repeatable mountain handling scenarios (see [PHASE_3_REPORT.md](PHASE_3_REPORT.md)).

`npm run verify:career` drives the first delivery after a simulated checkpoint restore, then checks route progression, invalid saves, service costs and fuel recovery. Run `npm run verify:career -- --tour` to drive all three routes using automated steering. See [PHASE_4_REPORT.md](PHASE_4_REPORT.md).

For a 60-second automatic driving benchmark, open the production app with `?benchmark=1`. Regenerate the articulated GLB with `node tools/build-trail-scout.mjs`. Bundled Barlow fonts are under the SIL Open Font License in `public/fonts/`.

See [ARCHITECTURE.md](ARCHITECTURE.md), [PHASE_1_REPORT.md](PHASE_1_REPORT.md), [PHASE_2_REPORT.md](PHASE_2_REPORT.md), [PHASE_3_REPORT.md](PHASE_3_REPORT.md), and [ROADMAP.md](ROADMAP.md).
