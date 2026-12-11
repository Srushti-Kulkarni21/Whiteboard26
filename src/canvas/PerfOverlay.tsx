/**
 * Dev-only performance overlay.
 *
 * Rendered only when import.meta.env.DEV === true.
 * Shows FPS, total shape count, visible shape count, and a stress-test button.
 */

/// <reference types="vite/client" />

import { useEffect, useRef, useState } from 'react'
import { useCanvasStore } from '../store/canvasStore'
import { visibleShapeIds } from '../lib/culling'
import { makeRectPayload } from '../store/canvasStore'
import type { Shape } from '../lib/types'

interface PerfOverlayProps {
  screenWidth: number
  screenHeight: number
}

export function PerfOverlay({ screenWidth, screenHeight }: PerfOverlayProps) {
  if (!import.meta.env.DEV) return null
  return <PerfOverlayInner screenWidth={screenWidth} screenHeight={screenHeight} />
}

function PerfOverlayInner({ screenWidth, screenHeight }: PerfOverlayProps) {
  const [fps, setFps] = useState(0)
  const frameCountRef = useRef(0)
  const lastTimeRef   = useRef(performance.now())
  const rafRef        = useRef<number>(0)

  // FPS counter via RAF
  useEffect(() => {
    function tick() {
      frameCountRef.current++
      const now = performance.now()
      const elapsed = now - lastTimeRef.current
      if (elapsed >= 500) {
        setFps(Math.round(frameCountRef.current / (elapsed / 1000)))
        frameCountRef.current = 0
        lastTimeRef.current   = now
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  const shapeIds  = useCanvasStore((s) => s.shapeIds)
  const shapeMap  = useCanvasStore((s) => s.shapeMap)
  const viewport  = useCanvasStore((s) => s.viewport)

  const totalShapes   = shapeIds.length
  const visibleIds    = visibleShapeIds(shapeIds, shapeMap, viewport, { width: screenWidth, height: screenHeight })
  const visibleShapes = visibleIds.length

  const fpsColor = fps >= 55 ? '#10b981' : fps >= 30 ? '#f59e0b' : '#ef4444'

  function generateStressTest() {
    const { history, _addShapeRaw } = useCanvasStore.getState()
    const shapes: Shape[] = []
    const COLS = 50; const ROWS = 40
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const id = `stress-${r}-${c}`
        shapes.push({
          ...makeRectPayload(c * 220, r * 110, 160, 80),
          id,
          text: `${r * COLS + c + 1}`,
          fontSize: 12,
        } as Shape)
      }
    }
    history.push({
      label: 'stress test: 2000 shapes',
      do:   () => { for (const s of shapes) _addShapeRaw(s as Parameters<typeof _addShapeRaw>[0]) },
      undo: () => {
        const { _removeShapeRaw } = useCanvasStore.getState()
        for (const s of shapes) _removeShapeRaw(s.id)
      },
    })
    useCanvasStore.setState({})
  }

  return (
    <div style={{
      position: 'fixed', top: 60, left: 12,
      background: 'rgba(0,0,0,0.75)', color: 'white',
      fontFamily: 'monospace', fontSize: 12, lineHeight: 1.6,
      padding: '8px 12px', borderRadius: 8,
      zIndex: 500, pointerEvents: 'none', userSelect: 'none',
      minWidth: 180,
    }}>
      <div>
        <span style={{ color: fpsColor, fontWeight: 'bold', fontSize: 16 }}>{fps}</span>
        <span style={{ color: '#94a3b8' }}> fps</span>
      </div>
      <div style={{ color: '#cbd5e1' }}>
        shapes: {totalShapes}
      </div>
      <div style={{ color: '#cbd5e1' }}>
        visible: {visibleShapes}
      </div>
      <div style={{ color: '#64748b' }}>
        culled: {totalShapes - visibleShapes}
      </div>
      {/* Stress test button — needs pointer events */}
      <div style={{ pointerEvents: 'auto', marginTop: 6 }}>
        <button
          onClick={generateStressTest}
          style={{
            padding: '3px 8px', background: '#374151', color: 'white',
            border: '1px solid #6b7280', borderRadius: 4, cursor: 'pointer',
            fontSize: 11, fontFamily: 'monospace',
          }}
        >
          + 2000 shapes
        </button>
      </div>
    </div>
  )
}
