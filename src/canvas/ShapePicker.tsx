/**
 * Shape picker — command palette that opens on double-click of empty canvas.
 *
 * The user types to filter shapes; pressing Enter or clicking creates the
 * shape at the click position and immediately enters edit mode.
 *
 * Keyboard:
 *   ↑ / ↓   navigate list
 *   Enter    create selected shape
 *   Escape   close
 */

import { useState, useRef, useEffect, useCallback } from 'react'
import { useCanvasStore } from '../store/canvasStore'
import type { FlowShape, ToolName, Viewport } from '../lib/types'
import {
  makeRectPayload, makeRoundedRectPayload, makeEllipsePayload,
  makeDiamondPayload, makeParallelogramPayload, makeCylinderPayload,
  makeDocumentPayload, makePillPayload,
  makeTextPayload, makeStickyPayload,
} from '../store/canvasStore'
import { screenToWorld } from '../lib/transform'

export interface ShapePickerState {
  open: boolean
  screenX: number
  screenY: number
}

interface ShapeEntry {
  type: ToolName
  label: string
  keywords: string[]
  icon: string
  make: (wx: number, wy: number) => Omit<FlowShape, 'id'>
}

const SHAPES: ShapeEntry[] = [
  { type: 'rect',         label: 'Rectangle',    keywords: ['rect', 'box', 'square'],           icon: '▭',  make: (x, y) => makeRectPayload(x, y, 160, 80) },
  { type: 'rounded-rect', label: 'Rounded rect',  keywords: ['round', 'rounded', 'pill'],        icon: '▢',  make: (x, y) => makeRoundedRectPayload(x, y, 160, 80) },
  { type: 'ellipse',      label: 'Ellipse',       keywords: ['ellipse', 'circle', 'oval'],       icon: '◯',  make: (x, y) => makeEllipsePayload(x, y, 160, 100) },
  { type: 'diamond',      label: 'Diamond',       keywords: ['diamond', 'decision', 'rhombus'],  icon: '◇',  make: (x, y) => makeDiamondPayload(x, y, 160, 100) },
  { type: 'parallelogram',label: 'Parallelogram',  keywords: ['parallelogram', 'input', 'output'],icon: '▱',  make: (x, y) => makeParallelogramPayload(x, y, 160, 80) },
  { type: 'cylinder',     label: 'Cylinder',      keywords: ['cylinder', 'db', 'database'],      icon: '⛃',  make: (x, y) => makeCylinderPayload(x, y, 120, 100) },
  { type: 'document',     label: 'Document',      keywords: ['document', 'doc', 'page'],         icon: '📄',  make: (x, y) => makeDocumentPayload(x, y, 160, 100) },
  { type: 'pill',         label: 'Pill',          keywords: ['pill', 'terminal', 'start', 'end'],icon: '⬭',  make: (x, y) => makePillPayload(x, y, 160, 60) },
  { type: 'text',         label: 'Text',          keywords: ['text', 'label', 'note'],           icon: 'T',   make: (x, y) => makeTextPayload(x, y) as unknown as Omit<FlowShape, 'id'> },
  { type: 'sticky',       label: 'Sticky note',   keywords: ['sticky', 'note', 'post-it'],       icon: '📝',  make: (x, y) => makeStickyPayload(x, y) as unknown as Omit<FlowShape, 'id'> },
]

interface ShapePickerProps {
  state: ShapePickerState
  viewport: Viewport
  onClose: () => void
}

export function ShapePicker({ state, viewport, onClose }: ShapePickerProps) {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const filtered = query.trim() === ''
    ? SHAPES
    : SHAPES.filter((s) =>
        s.label.toLowerCase().includes(query.toLowerCase()) ||
        s.keywords.some((k) => k.includes(query.toLowerCase()))
      )

  useEffect(() => {
    if (state.open) {
      setQuery('')
      setCursor(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [state.open])

  useEffect(() => {
    setCursor(0)
  }, [query])

  const create = useCallback((entry: ShapeEntry) => {
    const { commitAdd, setSelection, startEditing } = useCanvasStore.getState()
    const world = screenToWorld(state.screenX, state.screenY, viewport)
    const payload = entry.make(world.x - 80, world.y - 40)
    const id = commitAdd(payload)
    setSelection(id)
    startEditing(id)
    onClose()
  }, [state.screenX, state.screenY, viewport, onClose])

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') { onClose(); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, filtered.length - 1)); return }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); return }
    if (e.key === 'Enter') {
      const entry = filtered[cursor]
      if (entry) create(entry)
    }
  }, [cursor, filtered, create, onClose])

  if (!state.open) return null

  return (
    <>
      {/* Backdrop */}
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 200 }}
        onPointerDown={onClose}
      />
      {/* Palette */}
      <div
        style={{
          position: 'absolute',
          left: state.screenX,
          top:  state.screenY,
          zIndex: 201,
          background: 'white',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
          width: 240,
          overflow: 'hidden',
          fontFamily: 'inherit',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Search */}
        <div style={{ padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search shapes…"
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              fontSize: 13,
              color: '#1a1a2e',
              background: 'transparent',
            }}
          />
        </div>
        {/* Results */}
        <div style={{ maxHeight: 280, overflowY: 'auto' }}>
          {filtered.length === 0 && (
            <div style={{ padding: '12px', fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>
              No shapes found
            </div>
          )}
          {filtered.map((entry, i) => (
            <div
              key={entry.type}
              onPointerDown={(e) => { e.stopPropagation(); create(entry) }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 14px',
                cursor: 'pointer',
                background: i === cursor ? '#eff6ff' : 'transparent',
                borderLeft: i === cursor ? '2px solid #3b82f6' : '2px solid transparent',
                fontSize: 13,
                color: '#374151',
              }}
              onMouseEnter={() => setCursor(i)}
            >
              <span style={{ fontSize: 18, width: 24, textAlign: 'center' }}>{entry.icon}</span>
              <span>{entry.label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
