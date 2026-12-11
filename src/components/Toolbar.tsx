/**
 * Floating toolbar — bottom center.
 * Undo/Redo + all drawing tools + Mind Map template button.
 */

import { useCanvasStore } from '../store/canvasStore'
import { useMindMapStore } from '../store/mindMapStore'
import { runTidyLayout } from '../canvas/useMindMapInteraction'
import type { ToolName } from '../lib/types'
import type { RoundedRectShape } from '../lib/types'
import { nanoid } from '../store/canvasStore'

interface Tool { name: ToolName; label: string; icon: string; title: string }

const TOOLS: Tool[] = [
  { name: 'select',       label: 'Select',    icon: '↖',  title: 'Select (V)' },
  { name: 'connector',    label: 'Connect',   icon: '↗',  title: 'Connector (C)' },
  { name: 'rect',         label: 'Rect',      icon: '▭',  title: 'Rectangle (R)' },
  { name: 'rounded-rect', label: 'Round',     icon: '▢',  title: 'Rounded rect' },
  { name: 'ellipse',      label: 'Ellipse',   icon: '◯',  title: 'Ellipse (E)' },
  { name: 'diamond',      label: 'Diamond',   icon: '◇',  title: 'Diamond' },
  { name: 'parallelogram',label: 'Parallel',  icon: '▱',  title: 'Parallelogram' },
  { name: 'cylinder',     label: 'DB',        icon: '⛃',  title: 'Cylinder / DB' },
  { name: 'document',     label: 'Doc',       icon: '📄',  title: 'Document' },
  { name: 'pill',         label: 'Pill',      icon: '⬭',  title: 'Pill / Terminal' },
  { name: 'text',         label: 'Text',      icon: 'T',   title: 'Text (T)' },
  { name: 'sticky',       label: 'Sticky',    icon: '📝',  title: 'Sticky note (S)' },
]

const BTN: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', alignItems: 'center',
  justifyContent: 'center', gap: 2,
  width: 44, height: 48, padding: 0,
  border: 'none', borderRadius: 8, background: 'transparent',
  cursor: 'pointer', fontSize: 16, lineHeight: 1,
  transition: 'background 0.12s, color 0.12s, opacity 0.12s',
}

export function Toolbar() {
  const activeTool    = useCanvasStore((s) => s.activeTool)
  const setActiveTool = useCanvasStore((s) => s.setActiveTool)
  const undo   = useCanvasStore((s) => s.undo)
  const redo   = useCanvasStore((s) => s.redo)
  const canUndo = useCanvasStore((s) => s.canUndo())
  const canRedo = useCanvasStore((s) => s.canRedo())
  const mindMapActive = useMindMapStore((s) => s.active)
  const deactivateMindMap = useMindMapStore((s) => s.deactivateMindMap)

  function createMindMap() {
    const { history, _addShapeRaw, _removeShapeRaw, setSelection, startEditing } =
      useCanvasStore.getState()
    const { activateMindMap, deactivateMindMap: deact } = useMindMapStore.getState()

    const rootId = nanoid()
    const root: RoundedRectShape = {
      id: rootId, type: 'rounded-rect',
      x: -90, y: -25, width: 180, height: 50,
      fill: '#1a1a2e', stroke: '#1a1a2e',
      text: 'Central topic', fontSize: 16, align: 'center',
    }

    history.push({
      label: 'create mind map',
      do: () => {
        _addShapeRaw(root)
        activateMindMap(rootId)
      },
      undo: () => {
        _removeShapeRaw(rootId)
        deact()
      },
    })
    useCanvasStore.setState({})
    setSelection(rootId)
    setTimeout(() => startEditing(rootId), 16)
  }

  return (
    <div style={{
      position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
      display: 'flex', gap: 2, padding: '4px 8px',
      background: 'white', border: '1px solid #e2e8f0', borderRadius: 12,
      boxShadow: '0 4px 24px rgba(0,0,0,0.10)', zIndex: 100,
      userSelect: 'none', alignItems: 'center', flexWrap: 'wrap', maxWidth: '95vw',
    }}>
      <ActionButton icon="↩" label="Undo" title="Undo (Ctrl+Z)"        disabled={!canUndo} onClick={undo} />
      <ActionButton icon="↪" label="Redo" title="Redo (Ctrl+Shift+Z)"  disabled={!canRedo} onClick={redo} />
      <div style={{ width: 1, height: 32, background: '#e2e8f0', margin: '0 2px' }} />
      {TOOLS.map((tool) => {
        const active = activeTool === tool.name
        return (
          <button key={tool.name} title={tool.title} onClick={() => setActiveTool(tool.name)}
            style={{ ...BTN, background: active ? '#3b82f6' : 'transparent', color: active ? 'white' : '#475569' }}
            onMouseEnter={(e) => { if (!active) (e.currentTarget as HTMLButtonElement).style.background = '#f1f5f9' }}
            onMouseLeave={(e) => { if (!active) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
          >
            <span style={{ fontSize: 16 }}>{tool.icon}</span>
            <span style={{ fontSize: 9, fontWeight: 500 }}>{tool.label}</span>
          </button>
        )
      })}
      <div style={{ width: 1, height: 32, background: '#e2e8f0', margin: '0 2px' }} />
      {/* Mind map controls */}
      {!mindMapActive ? (
        <ActionButton icon="🧠" label="Mind map" title="New mind map" disabled={false} onClick={createMindMap} />
      ) : (
        <>
          <ActionButton icon="✦" label="Tidy" title="Tidy layout" disabled={false} onClick={runTidyLayout} />
          <ActionButton icon="✕" label="Exit map" title="Exit mind map mode" disabled={false} onClick={deactivateMindMap} />
        </>
      )}
    </div>
  )
}

function ActionButton({ icon, label, title, disabled, onClick }: {
  icon: string; label: string; title: string; disabled: boolean; onClick: () => void
}) {
  return (
    <button title={title} disabled={disabled} onClick={onClick}
      style={{ ...BTN, color: disabled ? '#cbd5e1' : '#475569', opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer' }}
      onMouseEnter={(e) => { if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = '#f1f5f9' }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
    >
      <span style={{ fontSize: 16 }}>{icon}</span>
      <span style={{ fontSize: 9, fontWeight: 500 }}>{label}</span>
    </button>
  )
}
