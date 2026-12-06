# Phase 2 report — Himalayan world

## Implemented

- A deterministic fictional 4 × 4 km Himalayan-inspired region with 16 × 16 terrain tiles, three settlements, six connected named roads totalling 11.12 km, landmarks, roadside features and a drivable Seti bridge.
- Seeded mountain ridges, valleys, snow/high-elevation color, exposed rock, grassland, forest placement, terraces and a continuous river corridor.
- Worker-built 256 m terrain tiles with 4 m, 16 m and 32 m LOD interiors, shared 4 m tile borders, stitched LOD edges, distance-based vegetation, Rapier terrain meshes, streaming/unloading and disposal.
- Original instanced vegetation and procedural settlement buildings, plus road, river, bridge and feature collision geometry.
- Regional minimap and full map with roads, river, settlement names, zoom, player position/heading and a world scale.
- Checkpoint migration from the Phase 1 test patch and developer tile/render diagnostics.
- 60-second in-app automatic driving benchmark (`?benchmark=1`) plus `?backend=webgl` to exercise the compatibility renderer.

## Architecture decisions

Region functions are the shared source for terrain elevation, road graph, map drawing and physics. The tile manager owns both each visible tile and its Rapier collider and bounds residency to 81 tiles, allowing up to 16 temporary transition tiles. Two workers generate arrays; stale work is dropped, with time-sliced generation as a fallback. Repeated vegetation and building details use instancing.

The Phase 2 vehicle intentionally remains a simple road-follow test body: scripted speed and steering targets feed a rotation-locked Rapier body so gravity, terrain and bridge contact can be exercised. Tire forces and suspension remain Phase 3 work. See [ARCHITECTURE.md](ARCHITECTURE.md) for ownership, budgets and limitations.

## Verification

| Check | Result |
| --- | --- |
| TypeScript strict compilation | Pass (`npm run typecheck`) |
| Deterministic world and connected route data | Pass — 4,096 × 4,096 m, 6 roads, 11.12 km, 3 settlements, seed repeatability |
| Tile seam geometry and collision continuity | Pass — 65 shared edge vertices and Rapier contact across a streamed seam |
| Road grade validation | Pass — maximum sampled grade 0.105 (10.5%) |
| Tile generation sample | Pass — LOD 1 representative tile 15.55 ms and 26,263 transferred array bytes in the latest local run; hardware/runtime-specific |
| Physics integration | Pass — terrain contact, movement, steering, braking, building/bridge colliders, bridge crossing, tile unloading/budget and world boundary |
| Phase 1 checkpoint migration | Pass — version 1 preserves position/heading/trip and relocates height to Phase 2 terrain; invalid high Phase 2 elevations are rejected |
| Production build | Pass (`npm run build`); Vite reports the single application chunk exceeds its 500 kB advisory threshold |
| Production browser | Pass — WebGPU and forced WebGL 2 startup/render, map layout, drive input, camera toggle, Escape pause, IndexedDB save/load and road-start reset |

### Continuous driving benchmark

Run on the production build through the in-app browser at its default viewport. These measurements describe that browser session and should not be treated as an Apple M2 Pro or mobile hardware guarantee.

| Metric | Result |
| --- | --- |
| Renderer/backend | WebGPU |
| Average FPS | 110.3 |
| 95th-percentile frame time | 9.3 ms |
| Worst frame time | 482.9 ms |
| >50 ms frame intervals | 36 |
| Terrain tiles crossed / maximum active | 8 / 81 |
| Peak draw calls | 126 |
| Peak estimated tile resources | 8.2 MB; implementation estimate, not process memory |
| Distance | 1.19 km |

The average exceeds the 60 FPS target in this run, but the 36 long intervals and 482.9 ms worst frame show visible frame-pacing risk. This run establishes a baseline; it does not validate a smooth 60 FPS guarantee on the Apple M2 Pro target.

## Known limitations

- The region is procedural and fictional. It has no surveyed coordinates, real DEM, OpenStreetMap data or geographic validation.
- Buildings and terrain use an original low-poly/stylized art direction. Settlement types are represented through procedural structures and placement; bespoke Nepali architecture, prayer flags and authored landmark assets are not yet present.
- River rendering is a lightweight procedural surface; there is no animated flow/reflection system or detailed bank mesh.
- LOD controls terrain and vegetation placement density, but does not yet implement imposter trees or aggressive visibility-based draw-call batching. Frustum culling uses mesh bounds.
- The memory HUD reports CPU typed-array bytes plus estimated GPU buffers/instances, not total browser or driver allocation.
- Generation arrays run on workers, while GPU resource creation and Rapier collider creation run on the main thread. A single sampled LOD 1 build took 15.55 ms in the local verifier.
- The measured route includes occasional long frame intervals despite a high average. Tile activation, GPU compilation and the test browser's scheduling are possible contributors; the current benchmark does not isolate their individual costs.
- The current vehicle does not simulate tires or suspension. It follows road direction for the test drive and should not be read as realistic driving physics.
- No missions, economy, NPCs, traffic, weather simulation, multiplayer or unbounded world streaming are included in Phase 2.

## Local run

```sh
npm ci
npm run dev
```

Verification commands: `npm run typecheck`, `npm run verify:world`, `npm run verify:physics`, `npm run build`. Use `npm run preview` for the production bundle; add `?backend=webgl` for WebGL 2 fallback verification or `?benchmark=1` for the 60-second route benchmark.

## Phase 3 prerequisites

Use the current shared road/terrain functions and collider checks as handling test fixtures. Replace the scripted target-speed/heading controller with tire grip, steering geometry, suspension and braking; validate repeatable uphill, downhill, cornering, braking and bridge/rough-road cases before adding more vehicle classes.
