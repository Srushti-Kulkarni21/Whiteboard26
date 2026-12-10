/**
 * Zoom level indicator — bottom left.
 * Click to reset viewport to 100% (zoom=1, pan=0,0).
 */

import { useCanvasStore } from '../store/canvasStore'

export function ZoomIndicator() {
  const zoom = useCanvasStore((s) => s.viewport.zoom)
  const setViewport = useCanvasStore((s) => s.setViewport)

  function resetZoom() {
    setViewport({ x: 0, y: 0, zoom: 1 })
  }

  const pct = Math.round(zoom * 100)

  return (
    <button
      onClick={resetZoom}
      title="Reset zoom to 100%"
      style={{
        position: 'fixed',
        bottom: 24,
        left: 20,
        padding: '6px 12px',
        background: 'white',
        border: '1px solid #e2e8f0',
        borderRadius: 8,
        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        fontSize: 13,
        fontWeight: 600,
        color: '#475569',
        cursor: 'pointer',
        zIndex: 100,
        userSelect: 'none',
        fontFamily: 'inherit',
        lineHeight: 1,
        transition: 'background 0.12s',
        minWidth: 56,
        textAlign: 'center',
      }}
      onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = '#f1f5f9')}
      onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = 'white')}
    >
      {pct}%
    </button>
  )
}
