/**
 * Manual mock for react-konva used in vitest / jsdom.
 *
 * Place this file at <root>/__mocks__/react-konva.ts so vitest's automatic
 * module mock resolution picks it up for `vi.mock('react-konva')`.
 *
 * Konva's Stage requires a real canvas 2D context which jsdom cannot provide.
 * We replace every react-konva component with a plain div/null so component
 * tests can mount without errors.
 */
import React from 'react'

function makeDiv(displayName: string) {
  const C = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': displayName }, children)
  C.displayName = displayName
  return C
}

const noop = () => null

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
