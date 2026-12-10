/**
 * Floating toolbar — bottom center of the screen.
 *
 * Shows all drawing tools. Active tool is highlighted with a filled background.
 */

import { useCanvasStore } from '../store/canvasStore'
import type { ToolName } from '../lib/types'

interface Tool {
  name: ToolName
  label: string
  icon: string
  title: string
}

const TOOLS: Tool[] = [
  { name: 'select',  label: 'Select',  icon: '↖',  title: 'Select (V)' },
  { name: 'rect',    label: 'Rect',    icon: '▭',   title: 'Rectangle (R)' },
  { name: 'ellipse', label: 'Ellipse', icon: '◯',  title: 'Ellipse (E)' },
  { name: 'text',    label: 'Text',    icon: 'T',   title: 'Text (T)' },
  { name: 'sticky',  label: 'Sticky',  icon: '📝',  title: 'Sticky note (S)' },
]

export function Toolbar() {
  const activeTool = useCanvasStore((s) => s.activeTool)
  const setActiveTool = useCanvasStore((s) => s.setActiveTool)

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: 4,
        padding: '6px 8px',
        background: 'white',
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        boxShadow: '0 4px 24px rgba(0,0,0,0.10), 0 1px 4px rgba(0,0,0,0.06)',
        zIndex: 100,
        userSelect: 'none',
      }}
    >
      {TOOLS.map((tool) => {
        const active = activeTool === tool.name
        return (
          <button
            key={tool.name}
            title={tool.title}
            onClick={() => setActiveTool(tool.name)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              width: 52,
              height: 52,
              padding: 0,
              border: 'none',
              borderRadius: 8,
              background: active ? '#3b82f6' : 'transparent',
              color: active ? 'white' : '#475569',
              cursor: 'pointer',
              fontSize: 20,
              lineHeight: 1,
              transition: 'background 0.12s, color 0.12s',
            }}
            onMouseEnter={(e) => {
              if (!active) (e.currentTarget as HTMLButtonElement).style.background = '#f1f5f9'
            }}
            onMouseLeave={(e) => {
              if (!active) (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
            }}
          >
            <span style={{ fontSize: 20 }}>{tool.icon}</span>
            <span style={{ fontSize: 10, fontWeight: 500, letterSpacing: 0.2 }}>
              {tool.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
