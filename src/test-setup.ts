import '@testing-library/jest-dom'

// jsdom does not implement ResizeObserver. Stub it so components that use it
// can mount without throwing.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
;(globalThis as any).ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
