# Development roadmap

| Phase | Scope | Completion gate |
| --- | --- | --- |
| **1 — Core game engine** | Rendering backends, game loop, controls, camera, Rapier foundation, performance HUD and a representative scene | Startup, movement, pause/resume, resize, backend selection and physics checks pass. See [PHASE_1_REPORT.md](PHASE_1_REPORT.md). |
| **2 — Himalayan world** | Seeded Himalayan-inspired region, terrain tile streaming, mountain roads, river, vegetation, settlements and static collision geometry | Deterministic region checks, seam contact, road/bridge driving, tile unload/budget and focused production-browser checks pass. See [PHASE_2_REPORT.md](PHASE_2_REPORT.md). |
| **3 — Vehicle simulation** | Tire contact, suspension, traction, steering/braking refinement, vehicle models and camera modes | A reference vehicle passes repeatable grade, cornering, braking and rough-surface scenarios. |
| **4 — Gameplay** | Transportation, delivery and exploration missions, fuel, vehicle damage, currency and progression | A player can complete and resume a saved gameplay loop. |
| **5 — Environmental realism** | Dynamic weather, day/night cycles, water rendering, atmospheric effects and spatial audio | Transitions preserve visibility, audio continuity and agreed performance targets. |
| **6 — Open-world expansion** | Real geographical data, larger-scale streaming, NPCs, traffic and additional vehicles | Long journeys retain consistent scale, bounded memory and stable interaction. |
| **7 — Disaster simulation** | Floods, landslides, blocked roads, emergency events and rescue missions | Events affect traversal and can be completed or recovered from saved sessions. |
| **8 — Multiplayer** | Server-authoritative state, player synchronization and cooperative missions | Multiple clients agree on vehicle and mission state under tested network conditions. |
| **9 — Optimization and public release** | Cross-browser support, mobile controls, performance tuning, accessibility and release preparation | Target devices meet measured budgets and release checks pass. |

## Phase 3 prerequisites

Phase 2 provides shared road/terrain height functions, a bounded route network, streamed terrain colliders, bridge and building proxies, controls, and repeatable world/physics verification. Phase 3 should replace the speed-target test body with a wheel/tire and suspension model, tune grip and braking against the existing surfaces, and add repeatable handling scenarios. The current car visual is only a shell, and its current road-follow control does not yet model tire forces.
