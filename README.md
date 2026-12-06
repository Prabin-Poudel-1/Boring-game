# Project Himalaya

A browser-based Himalayan driving and exploration sandbox. Phase 2 replaces the Phase 1 test patch with a fictional, seed-driven 4 × 4 km region inspired by the Annapurna foothills, Mustang and the Kali Gandaki valley. The terrain, roads, settlements, vegetation and water are generated locally; no keys, paid services or external geographic data are needed.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite in a hardware-accelerated browser. Three.js uses WebGPU when available and falls back to WebGL 2. You can force the fallback path for a browser check with `?backend=webgl`.

## Controls

| Input | Driving camera | Free camera |
| --- | --- | --- |
| W / S or ↑ / ↓ | Accelerate or reverse | Fly along the view direction |
| A / D or ← / → | Steer | Strafe |
| Shift | Accelerate | Fly faster |
| Space | Brake | Hold position |
| Drag on the scene | Orbit the vehicle | Look around |
| Scroll | Change follow distance | Change field of view |
| C | Switch camera | Switch camera |
| R | Return to road start | Return to road start |
| M | Open or close the regional map | Open or close the regional map |
| H | Hide or show developer diagnostics | Same |
| Escape | Pause or resume | Same |

The map button opens the 4 × 4 km topographic view. The inset map has zoom controls. Graphics settings offer Adaptive, High, Balanced and Low resolution modes. The pause menu saves and restores a local checkpoint, or returns the test vehicle to the Baglung road start. Phase 1 checkpoints migrate to the Phase 2 terrain.

## Build and verification

```sh
npm run typecheck
npm run verify:world
npm run verify:physics
npm run build
npm run preview
```

`npm run verify:world` checks deterministic terrain generation, route connectivity and grade, tile seams and Rapier contact across a seam. `npm run verify:physics` loads the application physics modules with Rapier WASM and checks terrain contact, driving, steering, braking, building and bridge colliders, bridge crossing, tile unloading and the world boundary.

For a 60-second automatic driving benchmark, open the production app with `?benchmark=1`. It reports measured frame intervals, crossed terrain tiles, active-tile peak, draw calls and an estimate of streamed tile resources in the HUD. Run `?backend=webgl&benchmark=1` to benchmark the fallback backend. The captured WebGPU run averaged 110.3 FPS (P95 9.3 ms) over 1.19 km and 8 tiles, with a 482.9 ms worst interval; frame pacing needs more work. These figures depend on the browser, display size and GPU; see [PHASE_2_REPORT.md](PHASE_2_REPORT.md) for limits and detail.

The production output is written to `dist/`. The original vehicle GLB can be regenerated with `node tools/build-trail-scout.mjs`. Bundled Barlow fonts are under the SIL Open Font License in `public/fonts/`.

See [ARCHITECTURE.md](ARCHITECTURE.md) for module ownership, streaming budgets and collision design, [PHASE_1_REPORT.md](PHASE_1_REPORT.md) for the earlier engine milestone, [PHASE_2_REPORT.md](PHASE_2_REPORT.md) for current verification and limitations, and [ROADMAP.md](ROADMAP.md) for all planned phases.
