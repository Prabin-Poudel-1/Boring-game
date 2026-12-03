# Phase 1 report

**Status** — Implemented and verified locally on 3 December 2026. The playable deliverable is the core engine and one fictional Himalayan test tile.

![Production WebGPU render of the verified test pass](docs/phase-1-scene.jpg)

## Implemented features

- Three.js WebGPU rendering with WebGL 2 fallback, responsive canvas, adaptive resolution, PBR materials, directional shadows, distance haze, generated sky and tone mapping.
- A 60 Hz Rapier WASM simulation with gravity, a sampled terrain heightfield, perimeter collisions and an original GLB visual shell on the controllable body.
- A requestAnimationFrame rendering loop with interpolation, bounded catch-up, pause and resume, visibility handling, input clearing and resource teardown.
- Follow and free cameras with drag rotation, wheel zoom and terrain clearance. Follow performs collision queries against the physics world.
- A seeded mountain test environment with a short marked road, snowy ridges, vegetation, rocks and prayer flags.
- HUD readouts for speed, frame rate, frame time, backend and camera mode, plus a route map, compass, trip meter and local elevation. Diagnostics can be hidden.
- Graphics presets, controls reference, optional synthesized audio and a versioned IndexedDB checkpoint.

## Verification

One desktop Chrome session exercised the production build on loopback. The same tab was reused for both backends and the targeted fallback correction.

| Check | Observed result |
| --- | --- |
| TypeScript and production build | Strict compilation and Vite production build passed. Local production server returned HTTP 200. |
| Startup and assets | The scene opened, the original GLB appeared, terrain and HUD rendered, and the pause menu became available. |
| Rendering backend | Chrome selected WebGPU on the Apple Metal adapter. Masking navigator.gpu before reload selected WebGL 2. The final fallback capture showed terrain, road, shadows, vehicle and instanced vegetation. |
| Physics initialization and collisions | The repeatable WASM test dropped the body onto three terrain locations. It settled near the sampled ground, moved and turned under command, stopped under braking and contacted the northern wall. |
| Movement | Arrow-up accelerated the body to a sampled 36 km/h. W, D and Shift advanced and turned the body. Space reduced speed to the stopped threshold. |
| Camera | C switched between follow and free camera. Drag changed the measured bearing. A wheel event changed the rendered vehicle crop. Free camera accepted movement input. |
| Pause and resume | Escape opened the modal. Movement input during pause left the trip reading fixed. Escape resumed the loop. |
| Visibility | A simulated visibility-change event froze the trip reading. Restoring visibility allowed travel to continue. Actual OS sleep/wake was outside this check. |
| Resizing and quality | Low quality changed the backing width from 1,360 to 1,020 px. Resizing to an 850 × 540 viewport while paused produced a 637 × 315 canvas. |
| HUD and audio controls | H hid and restored diagnostics. Settings and the control reference opened and closed. The sound toggle changed state successfully. Audio quality was not auditioned. |
| Persistence | Saved a pose after 25.49 m of travel, returned to the road start, loaded the checkpoint and compared the restored position and trip distance. |
| Visual review | Inspected the initial view, revised snow/rock contrast and camera framing, and checked the final scene on both backends. |

The first WebGL 2 run exposed a 16 KiB uniform-block limit in the instance transform shader. Batching up to 256 transforms and grouping them by longitudinal position fixed the failure. A fresh fallback initialization completed without shader or runtime errors.

## Measured performance

**Test setup** — Apple M2 Pro, arm64 macOS, Chrome 158, production build on localhost. Each sample used the stationary follow camera after initialization, Adaptive quality, a 1360 × 820 CSS viewport, device pixel ratio 1 and a 1360 × 701 drawing buffer.

| Backend | Sample | Mean frame interval | 95th percentile | Mean animation frame rate |
| --- | --- | --- | --- | --- |
| WebGPU | 720 intervals over approximately 6 s | 8.33 ms | 9.30 ms | 120.0 FPS |
| WebGL 2 | 720 intervals over approximately 6 s | 8.33 ms | 9.30 ms | 120.0 FPS |

These are browser animation-frame timestamps from short observations on one machine. They exclude startup and shader compilation. GPU execution time, long-run driving, thermal behavior and mobile performance still need measurement. The desktop 60 FPS and future mobile 30 FPS figures remain engineering targets.

## Limitations and remaining issues

- The bounded test world uses a 2 m physics grid. Road paint, vegetation, rocks and posts are visual details. Decorative props have no individual collision shapes. The camera can pass through them.
- The body uses a direct speed and yaw controller. Wheel rotation, suspension, tire grip and full chassis dynamics belong to Phase 3. The metre-scale GLB is original to this project.
- The simulation uses desktop keyboard and pointer input. Mobile controls, Safari, Edge, Firefox, discrete-GPU machines and native WebGL-only devices need separate coverage.
- The production JavaScript bundle is approximately 3.29 MB before compression and 1.14 MB gzipped, including the renderer and embedded Rapier WASM. Vite emits its standard large-chunk advisory. Terrain baking and shader compilation add startup work. A larger world will need load-time and memory profiling.
- Adaptive quality currently scales drawing resolution. Shadows and scene density remain fixed. Device loss, prolonged memory pressure and repeated mount/unmount stress testing remain open.
- IndexedDB stores one manual checkpoint per origin. Refresh starts at the road entrance until the player loads a checkpoint. Storage settings or a different port affect save availability.

## Phase 2 entry criteria

Select the first expanded route, tile dimensions and representative test devices. Define tile resource ownership and collider boundaries. Establish budgets for terrain generation time, loaded memory, geometry and draw calls. Extend automated contact tests to tile seams and road transitions before increasing world size.
