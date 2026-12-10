/**
 * Inline text editor overlay.
 *
 * When a text or sticky shape is double-clicked, this component positions a
 * <textarea> exactly over the shape in screen space so the user can edit
 * the content directly. It is a plain DOM overlay, not a Konva node.
 */

import { useEffect, useRef } from 'react'
import { useCanvasStore } from '../store/canvasStore'
import type { ShapePatch } from '../lib/types'
import { worldToScreen } from '../lib/transform'
import type { Viewport, TextShape, StickyShape } from '../lib/types'

interface TextEditorProps {
  viewport: Viewport
}

// We use the selection.handle === 'n' convention set by useCanvasInteraction
// as a "currently editing text" flag.
const EDITING_FLAG = 'n'

export function TextEditor({ viewport }: TextEditorProps) {
  const selection = useCanvasStore((s) => s.selection)
  const shapeMap = useCanvasStore((s) => s.shapeMap)
  const updateShape = useCanvasStore((s) => s.updateShape)
  const setSelection = useCanvasStore((s) => s.setSelection)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const isEditing = selection.handle === EDITING_FLAG && selection.id !== null
  const shape = selection.id ? shapeMap[selection.id] : undefined

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus()
      textareaRef.current.select()
    }
  }, [isEditing])

  if (!isEditing || !shape || (shape.type !== 'text' && shape.type !== 'sticky')) {
    return null
  }

  const editableShape = shape as TextShape | StickyShape
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width * viewport.zoom
  const sh = shape.height * viewport.zoom

  const padding = shape.type === 'sticky' ? 10 * viewport.zoom : 0
  const fontSize = editableShape.fontSize * viewport.zoom

  function commit(value: string) {
    if (selection.id) {
      const patch: ShapePatch = { text: value }
      updateShape(selection.id, patch)
      // Clear editing flag, keep shape selected
      setSelection(selection.id, null)
    }
  }

  return (
    <textarea
      ref={textareaRef}
      defaultValue={editableShape.text}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          commit((e.target as HTMLTextAreaElement).value)
        }
        // Allow Enter inside textarea; stop propagation to prevent delete handler
        e.stopPropagation()
      }}
      style={{
        position: 'absolute',
        left: sx + padding,
        top: sy + padding,
        width: sw - padding * 2,
        height: sh - padding * 2,
        fontSize,
        fontFamily: 'inherit',
        lineHeight: 1.4,
        padding: 0,
        margin: 0,
        border: 'none',
        outline: 'none',
        resize: 'none',
        background: 'transparent',
        color: shape.type === 'text' ? editableShape.fill : '#374151',
        overflow: 'hidden',
        wordBreak: 'break-word',
        zIndex: 10,
        cursor: 'text',
      }}
    />
  )
}
