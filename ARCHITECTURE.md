# Project Himalaya architecture

## Current phase

Phase 4 layers paid jobs and persistent vehicle condition onto the 240 Hz substepped 6-DOF vehicle simulation (`src/engine/vehicle/`) on top of the deterministic, finite 4 × 4 km region inspired by Nepal's Kali Gandaki valley and Annapurna foothills. One world unit is one metre; X/Z span −2,048 to +2,048 m. The world is fictional and locally generated. It does not read external map data.

## Module ownership

| Module | Responsibility |
| --- | --- |
| `engine/renderer` | Three.js WebGPU initialization with WebGL 2 fallback, sky, lighting, fog, shadows, resize and GPU disposal |
| `engine/GameLoop.ts` | Animation scheduling, fixed 1/60 s simulation steps and visibility/pause handling |
| `engine/physics` | Rapier WASM world, `TestWorld` adapter hosting `VehicleController`, terrain/bridge/building colliders and raycast queries |
| `engine/vehicle` | Surface model, presets, Ackermann steering, altitude aero, drivetrain, 4-corner suspension, Pacejka tires, ABS/thermal brakes and handling scenarios |
| `engine/input` | Keyboard, pointer and wheel events translated into sampled drive and camera commands |
| `engine/camera` | Interpolated follow and free cameras, camera collision ray checks and terrain clearance |
| `engine/performance` | Frame timing and adaptive render scale |
| `world/region` | Seeded height, road graph, settlements, buildings, river and landmark data shared by rendering, map and physics |
| `world/tiles` | Worker-based terrain/vegetation generation, LOD selection, Rapier terrain mesh ownership and streamed resource disposal |
| `world/features.ts` | Instanced roadside vegetation, building visuals, road ribbons, bridge, river, terraces and static feature colliders |
| `gameplay/activities` | Trail stop locations, challenge rules, scoring and solution checks |
| `gameplay/missions` | Road stops, navigation, career rules, service prices, drive adapter and destination marker |
| `systems/persistence` | Validated, versioned local checkpoints in IndexedDB, including Phase 1 save migration |
| `systems/audio` | Gesture-enabled synthesized engine and environmental sound |
| `ui` and `state` | HUD, route maps, menus, discrete settings and sampled telemetry outside the per-frame React render path |

The React root owns a single Simulation lifetime. Rendering, physics, world generation and UI retain separate ownership. Zustand carries settings and sampled telemetry; it does not carry per-frame poses.

## Region and streaming

The same seed and coordinate functions produce matching terrain heights, road elevations, map shading and collision meshes. Six connected roads span approximately 11.12 km. The region has three named settlements, 68 procedural houses, one bridge over the Seti river and named landmarks. These names and geography are fictionalized rather than surveyed locations.

Terrain uses 256 m square tiles on a 16 × 16 grid. The immediate 3 × 3 neighborhood uses 4 m interior spacing (LOD 0); the next two rings (one on touch devices) use 16 m (LOD 1); the outer ring uses 32 m (LOD 2). Cells touching roads keep 4 m spacing in all three levels. Coarser cells use triangle fans along refined edges and tile perimeters so neighbouring tiles share the same 4 m boundary samples. There are no terrain skirts.

Two module workers build tile arrays. Requests are prioritized by distance, outdated queued work is discarded, and a worker failure falls back to time-sliced main-thread generation. TileManager owns each visual group and Rapier trimesh collider and releases both on unload. The desired grid is rebuilt only when the camera or vehicle enters a new tile. Worker completions drain the existing queue without resetting the exploration camera's anchor. A replacement unloads its previous detail level before installation. At most 81 tiles are resident on desktop and 49 on touch devices, with up to two additional requests in flight. A 4 km region bounds the stream; this is not an unbounded world streamer.

Instance meshes are used for repeated vegetation and house details. Road and bridge meshes use segment data derived from the same route graph as vehicle pitch. The vehicle runs on a dynamic Rapier rigid body with four raycast suspension corners and Pacejka-style tire forces interacting directly with streamed terrain trimeshes and bridge deck colliders. The graded shoulder extends by one full grid diagonal beyond the visible pavement so uphill triangles cannot cut across a lane. Deeper cuts transition into the hillside over a wider area. Rendering and Rapier share the resulting triangles.

## Performance accounting

The HUD exposes active and pending tiles, generated tile time, terrain triangles, vegetation instances, draw calls and an estimated stream-resource size. The memory estimate sums transferred CPU array byte lengths and estimated geometry/instance GPU allocations; it does not measure browser or driver allocations and is not a total process-memory reading. Terrain is frustum culled by Three.js. Worker generation keeps normal mesh construction off the main thread, but receiving and creating Rapier colliders and GPU buffers still occur on the main thread.

Tile limits are scene budgets. Measure phone performance on the target hardware. Benchmark results must include browser, backend, display size and hardware. Adaptive resolution adjusts pixel ratio from measured frame time; it does not currently lower terrain LOD or vegetation density dynamically.

## Rendering and interaction

The renderer attempts WebGPU and falls back to WebGL 2. `?backend=webgl` forces the fallback for verification. PBR terrain and feature surfaces use a directional sun, a local shadow map, atmospheric haze and restrained tone mapping. High, Balanced and Low modes cap pixel ratio; Adaptive adjusts that cap over time.

The skyline combines a camera-centred sky sphere, four sectors of alpine relief and two lower rings of foothills. The sectors share a slope-derived rock and snow texture. Their projection preserves the skyline while keeping the peaks behind the foothills and outside streamed terrain. These distant meshes provide scenery only. The camera far plane is 3,600 m. If the streaming radius changes, check the radial separation in `engine/renderer/ranges.ts`.

Road and terrain materials use seeded, mipmapped textures. Road UVs follow distance along the route, and meadow UVs use world coordinates across tile seams. Workers place extra verge detail only in the nearest level of detail. Streamed plant batches use instanced vertex attributes for position, scale, sine/cosine of yaw and tint. All tiles of the same plant type share a material and shader layout, regardless of population. Batch bounds include the transformed plants so frustum culling and shadows remain active. The immutable shape arrays are shared on the CPU. Each tile owns its GPU buffers and releases them on unload. Timber galleries and windows share one instanced mesh per settlement. Vehicle contact shading fits a translucent plane to existing suspension contacts and hides it when fewer than three wheels are grounded. No extra physics queries are required.

### Surface and lighting costs

- Five seeded material sets derive albedo, tangent-space normals and a shared linear mask from periodic noise. Red stores local cavity occlusion and green stores roughness. Pavement paint is kept out of the relief calculation. Texture coordinates account for elevation along steep riverbanks.
- Thin foliage uses Three.js subsurface lighting. The 2048² soft directional shadow map, antialiasing, ACES filmic tone mapping, field of view and terrain detail distances are preserved.
- Fog integrates an exponential density profile and a sun-aligned scattering pattern along the view ray. These analytic shafts approximate broken sunlight without tracing scene shadows through the volume.
- The river uses two moving samples of a baked cellular texture for caustics, ripples and bank foam. A Fresnel term controls a planar reflection aligned with the channel grade. The reflection renders at a quarter of each drawing-buffer dimension, fades to sky between 120 and 190 m and stops beyond that distance. The river clock advances once per rendered frame.
- Vehicle bloom uses a depth-tested additive Gaussian kernel on each emissive lens. It responds to braking, reversing and headlights. Unrelated bright surfaces do not trigger bloom.
- Startup draws the ordinary scene and the river reflection behind the loading overlay. WebGPU waits for submitted work only during initialization. This trades some load time for fewer shader stalls during the drive.

### Controls and timing

Keyboard input updates held commands. The game loop runs fixed physics ticks at 60 Hz with at most six catch-up steps per rendered frame, while rendering interpolates previous/current poses. Escape pauses. Hidden pages stop updates and reset the clock on resume. The topographic map draws from shared road and river data and resizes in world metres. Both maps overlay the selected road segment and current target. New subscribers receive the latest sample immediately so the paused map opens at the current location.

## Career simulation

`Career` owns accepted work, the next required stop, money, unlocks and vehicle condition. `routes.ts` samples road distances to build the itinerary. On the assigned road the arrow looks 25 metres ahead or behind along the road. Off route it indicates the destination directly. The map highlights the contract segment. The marker uses a single reusable depth-tested sprite.

At 60 Hz the drive adapter applies an engine power limit, advances Rapier, then measures actual displacement, velocity and abrupt velocity changes. Tank consumption is scaled for short journeys. A half-second cooldown groups impact impulses. Damage reduces forward power by up to 60%. With no fuel both drive directions are disabled. The vehicle can still coast and brake. Free camera, pause and benchmark driving bypass career simulation.

A stop requires one continuous second within 14 horizontal metres, five vertical metres and 0.8 m/s. Advancing past the last stop clears the assignment and credits the payout in one synchronous tick. Completing earlier contracts again earns money without advancing the unlock count. Paused menu actions use the same command validation as the simulation. React renders service changes only in the open panel. The driving HUD reads sampled snapshots.

## Persistence and lifetime

Version 5 stores the pose and career, including unique trail stop IDs, in one IndexedDB write. Version 4 careers retain their existing route progress and start with an empty stamp collection. The decoder validates bounds, capacity, route unlock and stop index before applying either part. Versions 1–3 receive a fresh career. Loading waits for the destination collision tile. Partial dwell time and impact cooldown are transient. A Phase 1 checkpoint keeps its local X/Z, heading and trip distance, while its height is recalculated on Phase 2 terrain. Restored positions must be finite and inside the new region. Data remains browser-origin-specific.

Simulation teardown cancels frames, removes input/listener subscriptions, terminates tile workers, unloads colliders, disposes tile geometry and shared instanced resources, frees Rapier memory and closes audio. Initialization paths release resources if the owning view is removed before setup finishes.

## Extension points and constraints

Region graph data, tile data, physics ownership and presentation are separate so future chunks can be streamed without rewriting UI. A future multiplayer input adapter can feed a tick-indexed command boundary, but the current client remains authoritative and has no networking, replication or reconciliation. Geographic imports, terrain streaming beyond this bounded region and dynamic weather remain later phases.

## Trail stops

The region defines nine pull-ins by road and fractional distance. Map pins, activity proximity, fast travel and instanced stalls share these coordinates. Stalls have separate solid colliders set back from the road. The map marker gives a direct bearing. A paid job takes navigation priority and blocks fast travel. Travel reuses the checkpoint tile-loading path while preserving vehicle settings, trip and career.

Activity panels pause the driving simulation. Local input controls each attempt. Archery updates only the sight transform on animation frames. The simulation checks the parked vehicle's location before accepting an attempt. Career validates the solution and awards cash once per stamp. Unfinished attempts and map selections are transient.


## Touch input and mobile rendering

At startup the pointer media query and touch-point count select the compact HUD. Touch-enabled laptops retain keyboard and mouse controls. Each pad captures a separate pointer. Steering position maps to a signed analog input with a neutral zone. Presses feed the existing fixed-step input smoother. Pointer cancellation, loss of capture, pause, focus loss, resizing and visibility changes release held inputs. Canvas pointers track orbit and pinch independently.

The mobile profile keeps the 3 × 3 inner terrain grid. It uses a 1024² shadow map over 64 m, a shorter reflection range and 18% linear mirror resolution. Adaptive mode starts at 1.1× with a 1.55× ceiling and a 1.1 megapixel budget. The full map opens on demand. Frame rate, browser support and thermal behavior require device testing.

## Village life

`gameplay/characters/residents.ts` samples shoulder paths at one-metre intervals, checking road clearance, stalls, houses, bridge spans and changes in grade. Nine hosts share stop identifiers with the activity panel. Walkers, hosts and neighbors have deterministic poses derived from elapsed simulation time, with procedural steps, greetings and short turns. The renderer prioritizes nearby residents and fits up to ten people in a shared 240-instance mesh. Circling birds share a single dynamic vertex buffer. Both systems freeze while paused and are disposed with the viewport. These characters have no rigid bodies or persistent schedules. The hosts provide authored tips through the activity panels.


## Road traffic and speech

Five closed lanes cover the six roads. Lane samples use the same elevation and tangent data as the road ribbons. Short cubic links join legs. Traffic follows the left lane and takes turns at shared crossings. Decisions run at 10 Hz. Only vehicles within 310 metres of the camera or 60 metres of the rover get full fixed-step movement. Nearby motion interpolates between ticks.

The mobile profile draws at most ten vehicles within 180 metres, with one instanced batch per type and a shared batch of contact shadows. Desktop allows eighteen within 260 metres. The renderer excludes distant vehicles outside the camera frustum. A pool of eight kinematic Rapier boxes handles player contact inside 22 metres, with a 26-metre release radius. Traffic reacts by changing its target speed. It does not simulate crash deformation or receive collision impulses from the player. Repositioning the rover clears the contact assignments. Newly overlapping boxes stay disabled until clear.

Each visible resident provides a reusable head position. One speech bubble follows a nearby speaker for up to 3.15 seconds. Speed above 9 m/s selects the warning. A cooldown prevents the same person from speaking repeatedly. Traffic and conversation state are transient. The game pauses them along with driving.

On touch screens the frame monitor recognizes a steady 30 Hz cadence so a browser frame cap alone does not force resolution to its minimum. Missing frames can still lower the adaptive pixel ratio.

## Spoken NPC dialogue

`gameplay/characters/lines.ts` pairs each Romanized caption with a Nepali script. Chatter issues one sequence number per new line. Simulation consumes it once, independently of render frequency. The sound toggle unlocks the existing Web Audio context and loads a single 590 kB mono MP3 containing 38 cues. The two fictional generated voices have separate offsets and durations in `voiceCues.ts`. Each resident keeps one voice. Only available passengers ask for a lift.

`ResidentSpeech` decodes once, fades interrupted lines and ignores stale loads after muting. It uses local audio assets with no platform voice or speech service dependency. Captions remain available on load failure. The game stops playback on mute, pause, hiding, camera detachment, player relocation and teardown.

## Vehicle repair

The repair panel reads a paused telemetry snapshot. Both full and field repairs use the same price calculation in `Career`, which checks funds and updates damage and cash together without touching the current job. The engine and the repair panel share the damage multiplier. A completed repair queues a mechanic line for the next driving frame.

## Passenger fares

Ten repeatable rides use the same assignment record and navigation marker as delivery work. Stage zero marks the pickup and stage one means the passenger is on board. A nearby pickup can also start directly at stage one. The assigned road takes precedence at junctions. Both directions use the same map highlight.

`Career.passenger` checks speed (at most 0.8 m/s), horizontal distance (14 m) and height (5 m) on each interaction. Only an explicit drop-off pays. The fare is Rs 80 plus Rs 0.42 per route metre rounded to the nearest Rs 10. Clearing the assignment and crediting cash happen in one call. Regular job unlocks are independent. Checkpoint v5 stores the active ride and balance.

Passengers share the existing ten-person visible pool. Boarding and alighting are short visual transitions. Saves restore occupancy from the assignment. They skip any unfinished walking animation.
