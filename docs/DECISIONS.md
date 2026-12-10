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
