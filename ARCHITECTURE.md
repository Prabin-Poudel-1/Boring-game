# Engine architecture

## Ownership

The React entry point mounts one canvas and owns one Simulation lifetime. Simulation composes the world, renderer, physics, camera, input and audio. Presentation consumes snapshots and discrete state. Only the engine writes physical state.

| Module | Responsibility |
| --- | --- |
| `engine/renderer` | Initialize a Three.js WebGPURenderer, inspect its active backend after initialization, create the sky, manage light, fog, shadows, viewport size and resource disposal |
| `engine/GameLoop.ts` | Schedule animation frames and advance the fixed-step accumulator |
| `engine/physics` | Own Rapier WASM, gravity, terrain and edge colliders, test-body commands, pose snapshots and camera ray queries |
| `engine/input` | Translate keyboard, pointer and wheel events into movement axes and relative camera commands |
| `engine/camera` | Interpolate follow and free views, perform terrain clearance and adapt projection |
| `engine/performance` | Measure elapsed animation-frame intervals and choose rendering density |
| `world` | Build the finite test landscape from seeded geometry and shared metre-scale terrain functions |
| `gameplay/vehicles` | Load the original glTF binary visual shell and configure mesh shadows |
| `systems/audio` and `systems/persistence` | Synthesize gesture-enabled Web Audio and store versioned local checkpoints in IndexedDB |
| `ui` and `state` | Render the HUD and menus, manage discrete Zustand settings and publish sampled telemetry |

## Simulation and rendering

1. Browser input events update a held-key set and accumulate mouse deltas. Opening a menu, changing visibility or losing input focus clears held controls.
2. Animation frames accumulate elapsed time. Each fixed tick advances the simulation by 1/60 second. A frame can contribute at most six steps, which bounds catch-up work after a stall.
3. A longitudinal speed target, reverse command, yaw rate and brake command drive a rotation-locked dynamic rounded cuboid. Rapier resolves gravity, ground contact and the boundary walls. The previous and current body poses remain available to rendering.
4. The render pass interpolates those poses, places the GLB and updates the camera. Follow uses damped position and aim, a Rapier ray excluding the driven body, and terrain clearance. Free flight has terrain clearance and stays inside the bounded tile.
5. The frame monitor uses **unclamped** elapsed time. It publishes FPS, frame time, speed and navigation readings approximately twice a second. The HUD updates readout nodes and its map canvas imperatively. React and Zustand remain outside the per-frame path.
6. Hiding the tab or opening a dialog stops the animation loop and attenuates audio. Resuming starts with a fresh clock and accumulator. ResizeObserver updates projection and canvas backing size, including while paused.

## Coordinates and geometry

One world unit is one metre. Y points up, local north points along negative Z and positive driving heading turns toward positive X. A fictional 2,860 m datum offsets the elevation readout. A procedural road profile and seeded terrain elevation function feed the landscape, Rapier heightfield and topographic map. The terrain collision grid has 2 m cells. A thin visual road ribbon sits above the terrain.

The traversable patch spans 320 × 400 m. Distant peaks and ridges extend outside it as scenery. Instanced firs, grass, rocks and road furniture reduce repeated draw submissions. Three.js frustum-culls mesh bounds. The renderer uses PBR surfaces, hemispheric fill, a directional shadow map centered near the viewer and ACES filmic tone mapping. The atmospheric sky and snow patterns are generated locally. The original GLB and its authoring script are both in the repository.

## Backend and quality

Three.js tries WebGPU and initializes its WebGL 2 backend when WebGPU is unavailable. The HUD identifies the backend actually selected. High, Balanced and Low set pixel-ratio caps of 1.75, 1.15 and 0.75. Adaptive varies its cap between 0.65 and 1.75 using a three-second adjustment window. All modes respect the device pixel ratio. Resizing leaves simulation positions and time independent of display resolution.

## Persistence and lifetime

One versioned checkpoint is written in an IndexedDB transaction. A load validates bounds, elevation and finite numbers, restores the body at rest, and aligns the interpolation history. Storage failures leave the session playable. Save data is local to the browser and origin, including port.

Teardown cancels animation frames, aborts input listeners, removes subscriptions and visibility observers, closes the audio context, releases Rapier memory and disposes shared GPU objects once. An initialization in progress finishes acquiring its resources before releasing them on unmount.

## Extension points

Future terrain tiles can provide their own spatial bounds, height samples and scene groups. A future tick-indexed input or network adapter can feed the same movement command boundary without changing rendering. Multiplayer still requires authority, reconciliation and a defined state protocol. Wheel-level dynamics, streaming and network transport belong to later phases.
