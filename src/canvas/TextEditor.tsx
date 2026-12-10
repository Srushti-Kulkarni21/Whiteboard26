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
 *   • Enter              → newline inside the editor (does NOT close)
 *
 * Why reads go through the store ref, not React state
 * ---------------------------------------------------
 * `commit()` must read the *current* shapeId and text at the moment it runs,
 * not at the moment this component rendered. Using `useCanvasStore.getState()`
 * bypasses the stale-closure problem entirely. `valueRef` plays the same
 * role for the textarea value.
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
  const isEditing    = useCanvasStore((s) => s.isEditing)
  const selectionId  = useCanvasStore((s) => s.selection.id)
  const initialValue = useCanvasStore((s) => s.editingInitialValue)
  const shapeMap     = useCanvasStore((s) => s.shapeMap)

  const textareaRef  = useRef<HTMLTextAreaElement>(null)
  // The latest text value — updated on every keystroke so commit() always
  // sees the current content regardless of when it's called.
  const valueRef     = useRef<string>('')
  // Guard against double-commit (blur can fire after Escape has already committed).
  const committedRef = useRef<boolean>(false)

  const shape = (isEditing && selectionId) ? shapeMap[selectionId] : undefined

  // -----------------------------------------------------------------
  // Autofocus & seed the textarea when editing begins
  // -----------------------------------------------------------------
  useEffect(() => {
    if (!isEditing || !textareaRef.current || !shape) return

    committedRef.current = false          // reset guard for this editing session
    const ta = textareaRef.current

    if (initialValue !== null) {
      // User started typing — replace shape text with that first character
      ta.value = initialValue
      ta.setSelectionRange(initialValue.length, initialValue.length)
    } else {
      // Double-click / Enter to edit — show existing text, select all
      ta.value = getShapeText(shape)
      ta.select()
    }
    valueRef.current = ta.value
    ta.focus()
  // Intentional: only re-run when an editing session starts (isEditing + id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, selectionId])

  if (!isEditing || !shape) return null

  // -----------------------------------------------------------------
  // Commit — read current id and value from refs, never from closure
  // -----------------------------------------------------------------
  function commit() {
    if (committedRef.current) return      // already committed this session
    committedRef.current = true

    // Read the live store state so we never use a stale closed-over id
    const { selection, updateShape, stopEditing } = useCanvasStore.getState()
    if (selection.id) {
      updateShape(selection.id, { text: valueRef.current })
    }
    stopEditing()
  }

  // -----------------------------------------------------------------
  // Geometry — match textarea position to the shape in screen space
  // -----------------------------------------------------------------
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  const pad  = shapePadding(shape.type) * viewport.zoom
  const hPad = shape.type === 'ellipse'
    ? (sw - ellipseTextWidth(shape.width) * viewport.zoom) / 2
    : pad
  const vPad = shape.type === 'ellipse' ? pad * 1.5 : pad

  // -----------------------------------------------------------------
  // Style
  // -----------------------------------------------------------------
  const fontSize  = getShapeFontSize(shape) * viewport.zoom
  const align     = resolveAlign(shape)
  const textColor = shape.type === 'text'
    ? (shape as { fill: string }).fill
    : autoTextColor((shape as { fill: string }).fill)

  return (
    <textarea
      ref={textareaRef}
      onChange={(e) => { valueRef.current = e.target.value }}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation()           // keep canvas shortcuts silent while editing
        if (e.key === 'Escape') {
          e.preventDefault()
          commit()
        }
        // Enter → newline (default textarea behaviour, editor stays open)
      }}
      style={{
        position: 'absolute',
        left:   sx + hPad,
        top:    sy + vPad,
        width:  Math.max(1, sw - hPad * 2),
        height: Math.max(1, sh - vPad * 2),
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
