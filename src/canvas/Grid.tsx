/**
 * Dot-grid background layer.
 *
 * Rendered on a separate Konva Layer so it never interferes with shape
 * hit-testing. Dots scale with zoom and fade in/out gracefully.
 */

import { useMemo } from 'react'
import { Layer, Circle } from 'react-konva'
import type { Viewport } from '../lib/types'

interface GridProps {
  width: number
  height: number
  viewport: Viewport
}

const BASE_SPACING = 32 // world-space units between dots at zoom 1

export function Grid({ width, height, viewport }: GridProps) {
  const dots = useMemo(() => {
    const { x: vpX, y: vpY, zoom } = viewport
    const spacing = BASE_SPACING * zoom

    // Don't draw if dots would be too dense or too sparse
    if (spacing < 6 || spacing > 256) return []

    const opacity = Math.min(1, Math.max(0, (spacing - 6) / 20)) * 0.4

    // First dot column/row in screen space
    const firstColWorld = Math.floor(vpX / BASE_SPACING) * BASE_SPACING
    const firstRowWorld = Math.floor(vpY / BASE_SPACING) * BASE_SPACING

    const firstColScreen = (firstColWorld - vpX) * zoom
    const firstRowScreen = (firstRowWorld - vpY) * zoom

    const cols = Math.ceil(width / spacing) + 2
    const rows = Math.ceil(height / spacing) + 2

    const result: { x: number; y: number; opacity: number }[] = []
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        result.push({
          x: firstColScreen + c * spacing,
          y: firstRowScreen + r * spacing,
          opacity,
        })
      }
    }
    return result
  }, [viewport, width, height])

  if (dots.length === 0) return null

  return (
    <Layer listening={false}>
      {dots.map((d, i) => (
        <Circle
          key={i}
          x={d.x}
          y={d.y}
          radius={1.5}
          fill="#94a3b8"
          opacity={d.opacity}
          perfectDrawEnabled={false}
        />
      ))}
    </Layer>
  )
}
