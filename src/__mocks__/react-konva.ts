/**
 * Mock for react-konva used in vitest / jsdom.
 *
 * Konva's Node entrypoint requires the native `canvas` package which jsdom
 * doesn't provide. We replace every react-konva component with a plain <div>
 * so component tests can mount without a real canvas.
 */
import React from 'react'

const noop = () => null

function makeDiv(displayName: string) {
  const C = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': displayName }, children)
  C.displayName = displayName
  return C
}

export const Stage = makeDiv('Stage')
export const Layer = makeDiv('Layer')
export const Rect = noop
export const Circle = noop
export const Ellipse = noop
export const Text = noop
export const Line = noop
export const Arrow = noop
export const Group = makeDiv('Group')
export const Image = noop
export const Transformer = noop
