# Development roadmap

| Phase | Scope | Completion gate |
| --- | --- | --- |
| **1 — Core game engine** | Rendering backends, clock, input, camera, physics, HUD and one representative test scene | A browser can initialize, drive, pause, resize and switch camera. Focused checks and measurements are recorded in PHASE_1_REPORT.md. |
| **2 — Himalayan world** | Generated terrain tiles, varied mountain roads, rivers, vegetation, settlements and environmental collision geometry | A bounded route crosses tile seams with aligned render and collision surfaces. |
| **3 — Vehicle simulation** | Suspension, tire contact, steering, braking, vehicle models and camera tuning | A reference vehicle passes repeatable grade, cornering and braking scenarios. |
| **4 — Gameplay** | Transport, delivery and exploration missions, fuel, damage, currency and progression | A player can complete and resume a saved gameplay loop. |
| **5 — Environmental realism** | Dynamic weather, day and night, water rendering, atmospheric effects and spatial audio | Transitions preserve visibility, sound continuity and the agreed performance budget. |
| **6 — Open-world expansion** | Real geographical data, world streaming, NPCs, road traffic and additional vehicles | Long journeys retain consistent scale, bounded memory and stable interaction. |
| **7 — Disaster simulation** | Floods, landslides, blocked roads, emergency events and rescue missions | Events affect traversal and can be completed or recovered from in saved sessions. |
| **8 — Multiplayer** | Server-authoritative state, player synchronization and cooperative missions | Multiple clients agree on vehicle and mission state under tested network conditions. |
| **9 — Optimization and public release** | Cross-browser compatibility, mobile controls, performance tuning and deployment | Target devices meet measured budgets and release checks pass. |

## Before Phase 2

Choose the first route's length and tile size, establish tile-scoped resource ownership and coordinate conventions, and agree on mesh, instance and memory budgets on representative hardware. Extend the ground-contact tests across road shoulders and tile seams. Decide which vegetation, structures and roadside objects need collision proxies before increasing scene density.
