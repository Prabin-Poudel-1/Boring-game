# Development roadmap

| Phase | Scope | Completion gate |
| --- | --- | --- |
| **1 — Core game engine** | Rendering backends, game loop, controls, camera, Rapier foundation, performance HUD and a representative scene | Startup, movement, pause/resume, resize, backend selection and physics checks pass. See [PHASE_1_REPORT.md](PHASE_1_REPORT.md). |
| **2 — Himalayan world** | Seeded Himalayan-inspired region, terrain tile streaming, mountain roads, river, vegetation, settlements and static collision geometry | Deterministic region checks, seam contact, road/bridge driving, tile unload/budget and focused production-browser checks pass. See [PHASE_2_REPORT.md](PHASE_2_REPORT.md). |
| **3 — Vehicle simulation** ✅ | Tire contact, suspension, traction, steering/braking refinement, articulated vehicle model, dust feedback and camera modes | Passed — 8/8 repeatable grade, cornering, braking, rough-surface, hill-hold and bridge scenarios. See [PHASE_3_REPORT.md](PHASE_3_REPORT.md). |
| **4 — Gameplay** | Transportation, delivery and exploration missions, fuel, vehicle damage, currency and progression | A player can complete and resume a saved gameplay loop. |
| **5 — Environmental realism** | Dynamic weather, day/night cycles, water rendering, atmospheric effects and spatial audio | Transitions preserve visibility, audio continuity and agreed performance targets. |
| **6 — Open-world expansion** | Real geographical data, larger-scale streaming, NPCs, traffic and additional vehicles | Long journeys retain consistent scale, bounded memory and stable interaction. |
| **7 — Disaster simulation** | Floods, landslides, blocked roads, emergency events and rescue missions | Events affect traversal and can be completed or recovered from saved sessions. |
| **8 — Multiplayer** | Server-authoritative state, player synchronization and cooperative missions | Multiple clients agree on vehicle and mission state under tested network conditions. |
| **9 — Optimization and public release** | Cross-browser support, mobile controls, performance tuning, accessibility and release preparation | Target devices meet measured budgets and release checks pass. |

## Phase 4 prerequisites

Phase 3 delivers a verified 6-DOF vehicle controller with live surface, RPM, gear, drive mode, brake temperature, and slip telemetry, plus version 3 checkpoints. Phase 4 should build transportation/delivery missions, fuel consumption, mechanical damage, currency, and progression/upgrades on top of `VehicleTelemetry` and the existing route graph and settlements.
