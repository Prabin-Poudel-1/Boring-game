# Phase 4 · Gameplay

## Playing the build

Open **Jobs & service** with **J** or the lower-left map card. Park at each gold marker for one second. The next contract begins where the previous one ends. Free driving remains available without accepting a job.

| Job | Stops | Payout |
| --- | --- | ---: |
| Morning post | Baglung Bazaar → Terrace bend | Rs 450 |
| The ridge shuttle | Terrace bend → Kagbeni Ridge | Rs 1,250 |
| Marpha survey | Kagbeni Ridge → Pass overlook → Marpha Ridge | Rs 1,600 |

The initial balance is Rs 300. Fuel costs Rs 80 per litre, rounded to whole rupees. Repair costs Rs 4 per percentage point of damage, rounded up. The Rs 650 tank adds three litres of capacity. A stranded driver can request a free litre at zero fuel. No purchase is needed to finish the initial route.

The **Escape** menu saves one checkpoint per browser origin. Version 4 adds career state, validates the entire record before restore and migrates older vehicle saves. An unfinished stop restarts its one-second hold after loading. Diagnostics now start hidden and are available with **H**.

## Visual changes

Both maps highlight the contract and the active stop. Opening a map while paused uses the latest vehicle or free-camera location. A reusable gold marker appears on approach. The skyline includes layered procedural ridges, the sky fits the camera range, road paint faces upward, house windows follow building rotation and instanced conifers share tiered near and distant meshes.

## Verification

- Production build and strict TypeScript passed. Vite reported a 3,365.92 kB main chunk, 1,166.06 kB gzip, with a size advisory.
- World, physics and vehicle checks passed, including the Seti bridge crossing and all eight handling scenarios.
- The career verifier restored a pickup checkpoint, drove 235.4 m under Rapier control and stopped within the 14 m delivery zone. The balance went from Rs 300 to Rs 750 once. The full tour (`npm run verify:career -- --tour`) then drove the shuttle and survey using automated steering, reaching 3,686.9 m total distance, Rs 3,600 and 2.82 L remaining. Additional scripted stop samples verified ordering, dwell, rewards and unlocks. A distant checkpoint round trip loaded collision tiles at Marpha and Baglung. Checks also cover malformed saves, v1–v3 migration, cancellation, repair, empty-tank drive inhibition, emergency fuel and the larger tank.
- A headless Chromium WebGL 2 session checked startup, job acceptance and pickup, map toggling, pause, an IndexedDB save across page reload, checkpoint load, cancellation, resizing, camera switching and driving.
- A focused browser recheck confirmed the 390 px job board fit without horizontal overflow and the desktop view showed the new road paint, mountain backdrop and waypoint. The later house placement and distant checkpoint changes were verified in the engine tests.
- The initial tour stopped against a Kagbeni shop intersecting the pass road. Settlement generation now checks building footprints against the road shoulder. The world verifier enforces clearance for all buildings.
- Concurrent Vite test servers reported a development WebSocket port conflict. Both affected checks finished successfully. Run the commands sequentially to avoid it.

## Limits

The complete tour used automated steering. Human playtesting is still needed for handling and balance. Passengers and cargo are represented by mission state. Navigation highlights the contract road and points directly to the target when off route. It does not calculate a detour. Damage approximates abrupt velocity changes. Fuel use is scaled for the small region. There is no autosave. WebGPU, Safari, Firefox and sustained hardware frame rates were not measured in this pass. The Rapier initialization warning and Vite bundle advisory remain.

Before adding weather and time of day, measure the updated scene on target hardware and test route legibility under reduced visibility.
