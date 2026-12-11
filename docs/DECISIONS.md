# Architecture Decisions

Each entry follows this template:

---

**Title:**
**Date:**
**Context:** What problem or situation prompted this decision.
**Decision:** What was decided.
**Tradeoffs:** What you gain and what you give up.

---

## 1. Local-first with no backend

**Date:** 2025-07
**Context:** The app targets individual brainstorming with zero setup friction. Requiring a backend would add hosting costs, authentication complexity, and a point of failure. Keeping everything in the browser removes all of that.
**Decision:** All board data lives in IndexedDB (via Dexie) in the user's browser. The app is a static bundle deployed on Vercel. Sharing is handled by encoding board state into the URL hash — no server call required.
**Tradeoffs:**
- **Gains:** Zero hosting cost for data, no login friction, works offline, simple deployment.
- **Gives up:** Cross-device sync and collaborative editing are not possible without a backend. If the user clears their browser storage, boards are lost. The URL-hash sharing approach limits board size.
- **Later:** Sync via a lightweight backend (e.g. a CRDTs-based service) could be added as an opt-in feature without changing the core local-first model.

## 2. Connector deletion policy: free-end, don't delete

**Date:** 2025-07
**Context:** When a shape that a connector is attached to is deleted, the connector could either be deleted with it or left as a free-ended connector. Both are defensible.
**Decision:** Delete the shape, free-end its connectors. The connector's detached endpoint has its `shapeId` cleared to `null` and the last known world position preserved. The connector stays in the board and remains selectable, moveable, and re-attachable.
**Tradeoffs:**
- **Gains:** No silent data loss. The user's connection structure survives partial deletion. Undo of the shape deletion also re-attaches the connectors to their original anchors (the undo command restores both).
- **Gives up:** Boards with many deleted shapes accumulate dangling connectors. The user must manually delete them if unwanted.
- **Later:** A "clean up dangling connectors" action could be added, or connectors could be listed as orphaned in a future layers panel.
