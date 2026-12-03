# Project Himalaya

A local, browser-based Himalayan driving sandbox built with Three.js, Rapier and TypeScript. Phase 1 provides a playable engine test on **Kali Gandaki Pass**, a fictional road inspired by Nepal. Drive the ochre Trail Scout along the winding pass or leave it parked and explore with the free camera.

## Run locally

Use Node.js 22.12 or newer and npm. From this repository, run the following commands.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The simulation starts immediately. A hardware-accelerated desktop browser with WebGPU or WebGL 2 is required. Serve through localhost for WebGPU and browser storage. The app serves its model, fonts, generated world and WASM locally.

## Controls

| Input | Follow camera | Free camera |
| --- | --- | --- |
| W / S or ↑ / ↓ | Accelerate forward or reverse | Fly along the view direction |
| A / D or ← / → | Steer while moving | Strafe |
| Shift | Raise the forward speed limit | Fly faster |
| Space | Brake | Hold position |
| Drag on the scene | Orbit the vehicle | Look around |
| Scroll | Change follow distance | Change field of view |
| C | Switch camera | Switch camera |
| H | Toggle developer diagnostics | Same |
| Escape | Pause or resume | Same |

The settings button selects adaptive or fixed rendering resolution. The speaker button starts synthesized wind and motor audio. The pause menu can save or restore one checkpoint per browser origin, or return the body to the road start. Checkpoints restore position, bearing and trip distance with the body at rest.

## Build and verify

```sh
npm run typecheck
npm run verify:physics
npm run build
npm run preview
```

The production build is written to `dist/`. The physics check runs the production simulation classes against a real WASM world. The original vehicle GLB can be regenerated with `node tools/build-trail-scout.mjs`. Barlow fonts are bundled under the SIL Open Font License in `public/fonts/`.

Read [ARCHITECTURE.md](ARCHITECTURE.md) for engine ownership and update order, [PHASE_1_REPORT.md](PHASE_1_REPORT.md) for verification and limitations, and [ROADMAP.md](ROADMAP.md) for the phased development plan.
