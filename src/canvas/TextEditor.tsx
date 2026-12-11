/**
 * Inline text editor overlay.
 *
 * Handles all shape types plus connector labels.
 * For connectors, the textarea is positioned at the connector's midpoint.
 *
 * commit() uses editingIdRef (captured at session start) rather than the
 * live store selection — see root-cause note in git history.
 */

import { useEffect, useRef } from 'react'
import { useCanvasStore } from '../store/canvasStore'
import { worldToScreen } from '../lib/transform'
import { routeConnector } from '../lib/connectorGeometry'
import {
  autoTextColor, shapePadding, ellipseTextWidth, resolveAlign,
  DEFAULT_SHAPE_FONT_SIZE,
} from '../lib/textHelpers'
import type { Viewport, Shape, ConnectorShape } from '../lib/types'

interface TextEditorProps { viewport: Viewport }

const CONNECTOR_EDITOR_W = 160
const CONNECTOR_EDITOR_H = 32

export function TextEditor({ viewport }: TextEditorProps) {
  const isEditing    = useCanvasStore((s) => s.isEditing)
  const selectionId  = useCanvasStore((s) => s.selection.id)
  const initialValue = useCanvasStore((s) => s.editingInitialValue)
  const shapeMap     = useCanvasStore((s) => s.shapeMap)

  const textareaRef  = useRef<HTMLTextAreaElement>(null)
  const valueRef     = useRef<string>('')
  const editingIdRef = useRef<string | null>(null)
  const committedRef = useRef<boolean>(false)

  const shape = (isEditing && selectionId) ? shapeMap[selectionId] : undefined

  useEffect(() => {
    if (!isEditing || !textareaRef.current || !shape) return

    editingIdRef.current = selectionId
    committedRef.current = false

    const ta = textareaRef.current
    if (initialValue !== null) {
      ta.value = initialValue
      ta.setSelectionRange(initialValue.length, initialValue.length)
    } else {
      ta.value = getShapeText(shape)
      ta.select()
    }
    valueRef.current = ta.value
    ta.focus()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, selectionId])

  if (!isEditing || !shape) return null

  function commit() {
    if (committedRef.current) return
    committedRef.current = true
    const id = editingIdRef.current
    if (id) {
      const { commitShape, stopEditing } = useCanvasStore.getState()
      // Connectors store their label in the `label` field, not `text`
      const patch = shape?.type === 'connector'
        ? { label: valueRef.current }
        : { text: valueRef.current }
      commitShape(id, patch as Parameters<typeof commitShape>[1])
      stopEditing()
    }
  }

  // ---- Connector label editor ----
  if (shape.type === 'connector') {
    const connector = shape as ConnectorShape
    const { mid } = routeConnector(connector, shapeMap)
    const { x: mx, y: my } = worldToScreen(mid.x, mid.y, viewport)
    const fontSize = (connector.labelFontSize ?? 12) * viewport.zoom
    return (
      <textarea
        ref={textareaRef}
        onChange={(e) => { valueRef.current = e.target.value }}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') { e.preventDefault(); commit() }
        }}
        style={{
          position: 'absolute',
          left: mx - CONNECTOR_EDITOR_W * viewport.zoom / 2,
          top:  my - CONNECTOR_EDITOR_H * viewport.zoom / 2,
          width: CONNECTOR_EDITOR_W * viewport.zoom,
          height: CONNECTOR_EDITOR_H * viewport.zoom,
          fontSize, fontFamily: 'inherit', lineHeight: 1.4,
          padding: '2px 4px', margin: 0,
          border: '1.5px solid #3b82f6', borderRadius: 4,
          outline: 'none', resize: 'none',
          background: 'white', color: '#1a1a2e',
          textAlign: 'center', zIndex: 20, cursor: 'text',
        }}
      />
    )
  }

  // ---- Shape text editor ----
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = (shape as { width: number }).width  * viewport.zoom
  const sh = (shape as { height: number }).height * viewport.zoom

  const pad  = shapePadding(shape.type) * viewport.zoom
  const hPad = shape.type === 'ellipse'
    ? (sw - ellipseTextWidth((shape as { width: number }).width) * viewport.zoom) / 2
    : pad
  const vPad = shape.type === 'ellipse' ? pad * 1.5 : pad

  const fontSize  = getShapeFontSize(shape) * viewport.zoom
  const align     = resolveAlign(shape as Parameters<typeof resolveAlign>[0])
  const textColor = shape.type === 'text'
    ? (shape as { fill: string }).fill
    : autoTextColor((shape as { fill: string }).fill)

  return (
    <textarea
      ref={textareaRef}
      onChange={(e) => { valueRef.current = e.target.value }}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') { e.preventDefault(); commit() }
      }}
      style={{
        position: 'absolute',
        left: sx + hPad, top: sy + vPad,
        width: Math.max(1, sw - hPad * 2),
        height: Math.max(1, sh - vPad * 2),
        fontSize, fontFamily: 'inherit', lineHeight: 1.4,
        padding: 0, margin: 0,
        border: 'none', outline: 'none', resize: 'none',
        background: 'transparent', color: textColor,
        textAlign: align, overflow: 'hidden',
        wordBreak: 'break-word', overflowWrap: 'break-word',
        zIndex: 20, cursor: 'text',
      }}
    />
  )
}

function getShapeText(shape: Shape): string {
  if (shape.type === 'connector') return shape.label ?? ''
  if ('text' in shape && shape.text !== undefined) return shape.text
  return ''
}

function getShapeFontSize(shape: Shape): number {
  if (shape.type === 'connector') return shape.labelFontSize ?? 12
  if ('fontSize' in shape && shape.fontSize !== undefined) return shape.fontSize
  return DEFAULT_SHAPE_FONT_SIZE
}
