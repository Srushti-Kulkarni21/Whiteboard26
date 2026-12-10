/**
 * Inline text editor overlay.
 *
 * A <textarea> is positioned in screen space exactly over the shape being
 * edited. It handles all four shape types (rect, ellipse, text, sticky).
 *
 * Root-cause note (keep this for posterity)
 * -----------------------------------------
 * commit() must NOT read selection.id from the live store at commit time.
 * When the user clicks outside the shape, useCanvasInteraction calls
 * setSelection(null) BEFORE the textarea blur fires.  By the time onBlur
 * runs, store.selection.id is already null, so the updateShape call is
 * silently skipped and the text is lost.
 *
 * Fix: capture the shape id into a plain ref (editingIdRef) the moment
 * editing starts.  commit() reads that ref — it is immune to any store
 * changes that happen between pointer-down and blur.
 *
 * Commit paths:
 *   • Escape             → commit, stop editing
 *   • Blur (click away)  → commit, stop editing
 *   • Enter              → newline (editor stays open)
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

  // Current textarea value — updated on every keystroke.
  // Using a ref (not state) so commit() always sees the latest value
  // without needing to be recreated on every render.
  const valueRef = useRef<string>('')

  // The shape id for THIS editing session, captured when editing starts.
  // MUST NOT be read from the store at commit time — see root-cause note above.
  const editingIdRef = useRef<string | null>(null)

  // Guard: prevent double-commit when both Escape and blur fire.
  const committedRef = useRef<boolean>(false)

  const shape = (isEditing && selectionId) ? shapeMap[selectionId] : undefined

  // -------------------------------------------------------------------------
  // Seed the textarea and capture the id when an editing session starts
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!isEditing || !textareaRef.current || !shape) return

    // Lock in the id for the entire session
    editingIdRef.current  = selectionId
    committedRef.current  = false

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
  // Only re-run when a new editing session begins
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, selectionId])

  if (!isEditing || !shape) return null

  // -------------------------------------------------------------------------
  // Commit — uses the captured id, never the live store selection
  // -------------------------------------------------------------------------
  function commit() {
    if (committedRef.current) return
    committedRef.current = true

    const id = editingIdRef.current
    if (id) {
      const { commitShape, stopEditing } = useCanvasStore.getState()
      // commitShape captures the before-state from the store, then applies patch
      commitShape(id, { text: valueRef.current })
      console.log(
        '[TextEditor] committed text to shape', id,
        '→', JSON.stringify(valueRef.current),
        '| store value:', useCanvasStore.getState().shapeMap[id],
      )
      stopEditing()
    }
  }

  // -------------------------------------------------------------------------
  // Geometry
  // -------------------------------------------------------------------------
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  const pad  = shapePadding(shape.type) * viewport.zoom
  const hPad = shape.type === 'ellipse'
    ? (sw - ellipseTextWidth(shape.width) * viewport.zoom) / 2
    : pad
  const vPad = shape.type === 'ellipse' ? pad * 1.5 : pad

  // -------------------------------------------------------------------------
  // Style
  // -------------------------------------------------------------------------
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
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          commit()
        }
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
