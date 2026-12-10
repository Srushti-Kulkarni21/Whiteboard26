/**
 * Tests for the Zustand canvas store.
 *
 * Uses commitAdd / commitShape (undoable) and updateShape (silent).
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCanvasStore, makeRectPayload, makeEllipsePayload, makeTextPayload, makeStickyPayload } from './canvasStore'

beforeEach(() => {
  useCanvasStore.setState({
    shapeMap: {},
    shapeIds: [],
    isEditing: false,
    editingInitialValue: null,
    selection: { id: null, handle: null },
  })
  // Reset history too
  useCanvasStore.getState().history.clear()
})

// ---------------------------------------------------------------------------
// commitAdd
// ---------------------------------------------------------------------------

describe('commitAdd', () => {
  it('adds a rect to the map and id list', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(10, 20, 100, 80))
    const { shapeMap, shapeIds } = useCanvasStore.getState()
    expect(shapeIds).toContain(id)
    expect(shapeMap[id]).toMatchObject({ type: 'rect', x: 10, y: 20 })
  })

  it('is undoable: undo removes the shape', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().undo()
    expect(useCanvasStore.getState().shapeMap[id]).toBeUndefined()
    expect(useCanvasStore.getState().shapeIds).not.toContain(id)
  })

  it('is redoable after undo', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().undo()
    useCanvasStore.getState().redo()
    expect(useCanvasStore.getState().shapeMap[id]).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// updateShape — silent live update (no history)
// ---------------------------------------------------------------------------

describe('updateShape — silent', () => {
  it('writes text to a rect immediately', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 200, 100))
    useCanvasStore.getState().updateShape(id, { text: 'Hello world' })
    const shape = useCanvasStore.getState().shapeMap[id]
    expect((shape as { text?: string }).text).toBe('Hello world')
  })

  it('writes text to an ellipse', () => {
    const id = useCanvasStore.getState().commitAdd(makeEllipsePayload(0, 0, 150, 150))
    useCanvasStore.getState().updateShape(id, { text: 'Oval text' })
    expect((useCanvasStore.getState().shapeMap[id] as { text?: string }).text).toBe('Oval text')
  })

  it('allows empty string', () => {
    const id = useCanvasStore.getState().commitAdd(makeStickyPayload(0, 0))
    useCanvasStore.getState().updateShape(id, { text: 'Some note' })
    useCanvasStore.getState().updateShape(id, { text: '' })
    expect((useCanvasStore.getState().shapeMap[id] as { text: string }).text).toBe('')
  })

  it('preserves other fields', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(5, 10, 200, 80))
    useCanvasStore.getState().updateShape(id, { text: 'Label' })
    const shape = useCanvasStore.getState().shapeMap[id]
    expect(shape).toMatchObject({ x: 5, y: 10, width: 200, height: 80 })
    expect((shape as { fill: string }).fill).toBe('#ffffff')
  })

  it('no-ops on a non-existent id', () => {
    expect(() => useCanvasStore.getState().updateShape('nonexistent', { text: 'x' })).not.toThrow()
  })

  it('does NOT create a history entry', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().history.clear()
    useCanvasStore.getState().updateShape(id, { x: 50 })
    expect(useCanvasStore.getState().canUndo()).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// commitShape — undoable patch
// ---------------------------------------------------------------------------

describe('commitShape', () => {
  it('overwrites existing text on a text shape', () => {
    const id = useCanvasStore.getState().commitAdd(makeTextPayload(0, 0))
    useCanvasStore.getState().commitShape(id, { text: 'Second' })
    expect((useCanvasStore.getState().shapeMap[id] as { text: string }).text).toBe('Second')
  })

  it('is undoable', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().updateShape(id, { text: 'before' })
    useCanvasStore.getState().commitShape(id, { text: 'after' })
    useCanvasStore.getState().undo()
    expect((useCanvasStore.getState().shapeMap[id] as { text?: string }).text).toBe('before')
  })
})

// ---------------------------------------------------------------------------
// commitDelete
// ---------------------------------------------------------------------------

describe('commitDelete', () => {
  it('removes the shape', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().commitDelete(id)
    expect(useCanvasStore.getState().shapeMap[id]).toBeUndefined()
  })

  it('is undoable: undo restores the shape', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().commitDelete(id)
    useCanvasStore.getState().undo()
    expect(useCanvasStore.getState().shapeMap[id]).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// startEditing / stopEditing
// ---------------------------------------------------------------------------

describe('startEditing / stopEditing', () => {
  it('startEditing sets isEditing and locks in the selection id', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().startEditing(id)
    expect(useCanvasStore.getState().isEditing).toBe(true)
    expect(useCanvasStore.getState().selection.id).toBe(id)
  })

  it('startEditing with initialValue stores it', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().startEditing(id, 'x')
    expect(useCanvasStore.getState().editingInitialValue).toBe('x')
  })

  it('stopEditing clears isEditing but keeps the selection', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().startEditing(id)
    useCanvasStore.getState().stopEditing()
    expect(useCanvasStore.getState().isEditing).toBe(false)
    expect(useCanvasStore.getState().editingInitialValue).toBeNull()
    expect(useCanvasStore.getState().selection.id).toBe(id)
  })

  it('full commit cycle persists text', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 200, 80))
    useCanvasStore.getState().startEditing(id)
    useCanvasStore.getState().commitShape(id, { text: 'Committed!' })
    useCanvasStore.getState().stopEditing()
    expect((useCanvasStore.getState().shapeMap[id] as { text?: string }).text).toBe('Committed!')
    expect(useCanvasStore.getState().isEditing).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// setSelection interaction with editing
// ---------------------------------------------------------------------------

describe('setSelection interaction with editing', () => {
  it('setSelection(null) clears isEditing', () => {
    const id = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    useCanvasStore.getState().startEditing(id)
    useCanvasStore.getState().setSelection(null)
    expect(useCanvasStore.getState().isEditing).toBe(false)
  })

  it('clicking another shape clears isEditing for the first', () => {
    const id1 = useCanvasStore.getState().commitAdd(makeRectPayload(0, 0, 100, 100))
    const id2 = useCanvasStore.getState().commitAdd(makeRectPayload(200, 0, 100, 100))
    useCanvasStore.getState().startEditing(id1)
    useCanvasStore.getState().setSelection(id2)
    expect(useCanvasStore.getState().isEditing).toBe(false)
  })
})
