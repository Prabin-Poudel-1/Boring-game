# Project Himalaya

Drive a 4×4 through a fictional 4 × 4 km Himalayan region. Take paid jobs between Baglung Bazaar, Kagbeni Ridge and Marpha Ridge, or explore the valley freely.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite in a hardware-accelerated browser. Three.js uses WebGPU when available and falls back to WebGL 2. Force the fallback renderer with `?backend=webgl`.

## Drive on a phone

Use landscape for the widest view. On a touch screen, steer with your left thumb and hold **Gas** with your right. Slide up on the gas pedal for full throttle. **Brake** slows you down, **R** reverses, and **Ⓟ** applies the handbrake while held. Drag the scenery to look around and pinch to zoom in chase or free view.

Tap the job title for work and repairs. The icons at the top right open the map, switch camera, recover the rover and pause. Open **Pause → Settings** for graphics, audio, headlights and drivetrain. **Adaptive** adjusts resolution while you drive.

For a local phone test, run `npm run dev -- --host 0.0.0.0` on a trusted network and open Vite’s network URL on the phone over the same Wi-Fi. Plain HTTP on a LAN typically uses WebGL 2. Use HTTPS for WebGPU. Run `npm run verify:mobile` for input and resident checks.

## Share the roads

Keep left. Buses and cargo trucks run between Baglung, Kagbeni and Seti Bend. Cars and motorbikes also travel the Marpha switchbacks, and motorbikes use the viewpoint trail. Brake early behind slower vehicles. Traffic can stop for you, but a moving rover can still hit it.

### Hear the villagers

Tap the **speaker** icon on the driving screen to enable sound. You can also use **Pause → Settings → Nepali voices and game audio**. At Baglung Bazaar, wait near the stall to hear “k xa hjr”, “malai tya samma xodinuna” and “kati handsome driver”. Drive past a group above 32.4 km/h to hear rotating warnings including “bistarai chala marlas” and “bistrai chala, jatha”.

Two fictional, computer-generated Nepali voices cover 19 lines each. Their audio loads once when you enable sound. Romanized captions work even if audio is unavailable. Muting, pausing, hiding the page or entering free camera stops playback. Run `npm run verify:speech` to check both voices and playback cancellation.

### Earn passenger fares

1. Stop at **Baglung Bazaar**. Tap **Pick up Asha** or press **F**. The fare button turns on when you are within 14 m and nearly stationary.
2. Follow the marker 240 m to **Terrace Bend**. Brake and tap **Drop off Asha** or press **F** again to collect **Rs 180**. Suman waits there for the next ride.
3. Find all ten repeatable fares in **Jobs → Passenger fares**. Choosing a fare marks its pickup. Only one job or passenger can be active at a time. Fares pay by route distance and leave your three regular route unlocks unchanged.
4. Use **Pause → Save checkpoint** to keep the active ride or earnings. Cancelling a ride or returning to the road start forfeits that fare.

Run `npm run verify:traffic` to check lanes, visibility, greetings and speeding warnings, parking clearance, yielding and rover collisions.

## Repair a damaged vehicle

Press **K** or choose **Pause → Vehicle repair**. You can also open repairs from the roadside service buttons in Jobs. The condition gauge shows collision damage and the engine power still available. The recovery arrow rights the vehicle but keeps the damage.

A **full repair** restores all lost power. A **field repair** spends up to Rs 100 or the available balance, whichever is less. Both cost Rs 4 per percentage point of damage, rounded up to the next rupee for the final fraction. Your passenger stays on board. After a full repair, resume driving to hear the mechanic. Save a checkpoint to keep the repaired vehicle and new balance.

## Explore nine trail stops

Park near a roadside stall and press **E** or click the prompt. Baglung Bazaar offers archery at the starting position. Open **M** to pick another stop, get a compass bearing with **Mark for driving**, or use **Travel & play** between jobs. Fast travel is free and preserves your trip distance, fuel and damage.

| Activity | How to play | Locations in difficulty order |
| --- | --- | --- |
| Mountain archery | Press Space or tap as the sight crosses the target. Reach the score goal in three shots. | Baglung Bazaar, Kali Ridge, Dhaulagiri Trail |
| Irrigate the fields | Rotate the channels to connect the spring on the left to the fields on the right. | Phewa Terraces, River Mill, High Pastures |
| Pack the caravan | Choose the right number of crates at the exact weight within the market budget. | Seti Bend, Kagbeni Ridge, Marpha Ridge |

Look for walkers along road shoulders and neighbors chatting at shops. Each stall has a host. Tap the prompt while parked, then choose **Ask … for a tip** for local advice. Residents are ambient and do not block the rover.

The first win at each stop earns a map stamp and Rs 125, 175 or 225 by level. Replays are free practice. **Escape** closes an activity and discards the current attempt. Use **Escape → Save checkpoint** from the driving view to keep completed stamps and cash.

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
| R | Return to road start and cancel passenger fare | Same |
| F | Pick up or drop off a passenger | Return to a driving camera first |
| E | Play at a nearby stop while parked | Return to a driving camera first |
| J | Jobs and roadside service | Same |
| K | Vehicle repair | Same |
| M | Open or close regional map | Same |
| H | Toggle developer diagnostics | Same |
| Escape | Pause or resume | Same |

Graphics quality, vehicle setup (`Trail Scout`, `Mustang Hauler`, `Annapurna Rally`), drivetrain mode, headlights, and local IndexedDB checkpoints (v5 with migration from v1–v4) are accessible in the menu.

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

`npm run verify:stops` checks all nine parking points and puzzle solutions, one-time rewards, replays, v4 migration and v5 validation.

`npm run verify:career` checks the ten fares and drives the first delivery after a simulated checkpoint restore, then checks route progression, invalid saves, service costs and fuel recovery. Run `npm run verify:career -- --tour` to drive all three routes using automated steering. See [PHASE_4_REPORT.md](PHASE_4_REPORT.md).

For a 60-second automatic driving benchmark, open the production app with `?benchmark=1`. Regenerate the articulated GLB with `node tools/build-trail-scout.mjs`. Bundled Barlow fonts are under the SIL Open Font License in `public/fonts/`.

See [ARCHITECTURE.md](ARCHITECTURE.md), [PHASE_1_REPORT.md](PHASE_1_REPORT.md), [PHASE_2_REPORT.md](PHASE_2_REPORT.md), [PHASE_3_REPORT.md](PHASE_3_REPORT.md), and [ROADMAP.md](ROADMAP.md).

## Browser performance check

The graphics update keeps the existing Adaptive resolution range, terrain detail, vegetation counts and vehicle physics. The renderer prepares the normal and reflection passes before accepting driving input. See [surface and lighting costs](ARCHITECTURE.md#surface-and-lighting-costs) for the approximations used.

One local production run per build, with headless Chrome using WebGPU on an Apple M2 Pro with 16 GB RAM, a 1440 × 900 viewport, device pixel ratio 2 and Adaptive quality, gave these results on the 60-second automatic route.

| Measurement | Before (a106171) | Graphics update |
| --- | ---: | ---: |
| Average FPS | 57.7 | 60.0 |
| 95th percentile frame time | 16.8 ms | 16.7 ms |
| Worst frame | 833.4 ms | 16.8 ms |
| Frames over 50 ms | 11 | 0 |
| Peak draw calls including reflection | 244 | 381 |
| Approximate time to live HUD | 2.29 s | 3.29 s |

Both runs crossed nine tiles and reached the same maximum render width of 2520 pixels. FPS counts browser animation frames. Startup includes local loading and GPU preparation. Results vary with hardware, resolution, browser, caches and route. WebGL 2 received a separate visual check.
