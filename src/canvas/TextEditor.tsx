/**
 * Inline text editor overlay.
 *
 * A <textarea> is positioned in screen space exactly over the shape being
 * edited. It handles all four shape types (rect, ellipse, text, sticky).
 *
 * The textarea is transparent — it sits on top of the Konva layer so the
 * user sees their text in context. We hide the Konva text node while editing
 * (ShapeLayer checks isEditing via the store) so there's no double-render.
 *
 * Commit paths:
 *   • Escape             → commit and stop editing
 *   • Blur (click away)  → commit and stop editing
 *   • Enter              → newline (normal textarea behaviour)
 */

import { useEffect, useRef } from 'react'
import { useCanvasStore } from '../store/canvasStore'
import { worldToScreen } from '../lib/transform'
import {
  autoTextColor,
  shapePadding,
  ellipseTextWidth,
  resolveAlign,
  DEFAULT_SHAPE_FONT_SIZE,
} from '../lib/textHelpers'
import type { Viewport, Shape } from '../lib/types'

interface TextEditorProps {
  viewport: Viewport
}

export function TextEditor({ viewport }: TextEditorProps) {
  const selection      = useCanvasStore((s) => s.selection)
  const isEditing      = useCanvasStore((s) => s.isEditing)
  const initialValue   = useCanvasStore((s) => s.editingInitialValue)
  const shapeMap       = useCanvasStore((s) => s.shapeMap)
  const updateShape    = useCanvasStore((s) => s.updateShape)
  const stopEditing    = useCanvasStore((s) => s.stopEditing)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // Track the value imperatively so we can commit on blur without stale closure
  const valueRef = useRef<string>('')

  const shape = (isEditing && selection.id) ? shapeMap[selection.id] : undefined

  // Autofocus + initial selection when editing starts
  useEffect(() => {
    if (!isEditing || !textareaRef.current || !shape) return
    const ta = textareaRef.current

    // If we have a pre-filled initial character (typing started editing),
    // put the cursor at the end of that char. Otherwise select all.
    if (initialValue !== null) {
      ta.value = initialValue
      const len = initialValue.length
      ta.setSelectionRange(len, len)
    } else {
      ta.value = getShapeText(shape)
      ta.select()
    }
    valueRef.current = ta.value
    ta.focus()
  // We only want this to run when isEditing flips to true, not on every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, selection.id])

  if (!isEditing || !shape) return null

  // -------------------------------------------------------------------------
  // Geometry — position textarea to match shape in screen space
  // -------------------------------------------------------------------------
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  // Padding and effective text area
  const pad = shapePadding(shape.type) * viewport.zoom
  // For ellipses, inset horizontally further so text sits in the inscribed rect
  const hPad = shape.type === 'ellipse'
    ? ((sw - ellipseTextWidth(shape.width) * viewport.zoom) / 2)
    : pad
  const vPad = shape.type === 'ellipse' ? pad * 1.5 : pad

  const editorLeft   = sx + hPad
  const editorTop    = sy + vPad
  const editorWidth  = sw - hPad * 2
  const editorHeight = sh - vPad * 2

  // -------------------------------------------------------------------------
  // Visual style
  // -------------------------------------------------------------------------
  const fontSize = getShapeFontSize(shape) * viewport.zoom
  const align    = resolveAlign(shape)
  // Contrast-aware text colour. For text/sticky the fill IS the background of
  // the editor area; for rect/ellipse it's the shape fill.
  const textColor = (() => {
    if (shape.type === 'text') return (shape as { fill: string }).fill
    return autoTextColor((shape as { fill: string }).fill)
  })()

  // -------------------------------------------------------------------------
  // Commit logic
  // -------------------------------------------------------------------------
  function commit() {
    if (!selection.id) return
    const value = valueRef.current
    updateShape(selection.id, { text: value })
    stopEditing()
  }

  return (
    <textarea
      ref={textareaRef}
      onChange={(e) => { valueRef.current = e.target.value }}
      onBlur={commit}
      onKeyDown={(e) => {
        // Stop all key events from bubbling to the canvas (prevents Delete/space etc.)
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          commit()
        }
        // Enter: allow normal newline (do not close editor)
      }}
      style={{
        position: 'absolute',
        left: editorLeft,
        top: editorTop,
        width: Math.max(1, editorWidth),
        height: Math.max(1, editorHeight),
        fontSize,
        fontFamily: 'inherit',
        lineHeight: 1.4,
        padding: 0,
        margin: 0,
        border: 'none',
        outline: 'none',
        resize: 'none',
        background: 'transparent',
        color: textColor,
        textAlign: align,
        overflow: 'hidden',
        wordBreak: 'break-word',
        overflowWrap: 'break-word',
        zIndex: 20,
        cursor: 'text',
        // Clip text that overflows — matches shape clipping in Konva
        display: 'block',
      }}
    />
  )
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getShapeText(shape: Shape): string {
  if ('text' in shape && shape.text !== undefined) return shape.text
  return ''
}

function getShapeFontSize(shape: Shape): number {
  if ('fontSize' in shape && shape.fontSize !== undefined) return shape.fontSize
  return DEFAULT_SHAPE_FONT_SIZE
}
