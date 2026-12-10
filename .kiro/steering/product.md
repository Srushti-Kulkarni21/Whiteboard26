# Product

A free, local-first infinite whiteboard (Miro/Whimsical-style) for personal brainstorming. No login. Data autosaves in the browser. Boards can be shared through serverless links (the board is compressed into the URL hash, with no backend).

# Tech stack

- React + TypeScript (strict) + Vite
- react-konva for canvas rendering
- Zustand for state
- Dexie (IndexedDB) for persistence
- Vitest for unit tests
- Deploy on Vercel

# Conventions

- Shapes are stored as a normalized map Record<id, Shape> plus an ordered array of ids for z-order
- All edits go through a command/history layer so undo/redo always works
- Keep world coordinates and screen coordinates separate; never mix them
- Geometry and transforms are small, typed, tested pure functions
- No AI features, no backend, no login for now
- Keep components small; no file over about 250 lines
