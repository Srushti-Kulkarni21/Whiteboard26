import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/**
 * Vitest config.
 *
 * react-konva renders to a Konva Stage which requires a real canvas 2D
 * context. jsdom cannot provide one. Tests that mount canvas components
 * use `vi.mock('react-konva')` with the manual mock at __mocks__/react-konva.ts
 * to avoid the dependency entirely.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
})
