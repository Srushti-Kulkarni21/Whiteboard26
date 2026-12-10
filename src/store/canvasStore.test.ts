/**
 * Tests for the Zustand canvas store.
 *
 * Covers the commit path for shape text: creating a shape, writing text via
 * updateShape (which is what TextEditor.commit() calls), and reading it back.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCanvasStore } from './canvasStore'
import { makeRectPayload, makeEllipsePayload, makeTextPayload, makeStickyPayload } from './canvasStore'

// Reset the store to a clean state before every test
beforeEach(() => {
  useCanvasStore.setState({
    shapeMap: {},
    shapeIds: [],
    isEditing: false,
    editingInitialValue: null,
    selection: { id: null, handle: null },
  })
})

// ---------------------------------------------------------------------------
// addShape
// ---------------------------------------------------------------------------

describe('addShape', () => {
  it('adds a rect to the map and id list', () => {
    const { addShape } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(10, 20, 100, 80))
    const { shapeMap, shapeIds } = useCanvasStore.getState()
    expect(shapeIds).toContain(id)
    expect(shapeMap[id]).toMatchObject({ type: 'rect', x: 10, y: 20 })
  })
})

// ---------------------------------------------------------------------------
// updateShape — the commit path TextEditor uses
// ---------------------------------------------------------------------------

describe('updateShape — text commit', () => {
  it('writes text to a rect and the store contains it immediately', () => {
    const { addShape, updateShape } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(0, 0, 200, 100))

    // Simulate what TextEditor.commit() does
    updateShape(id, { text: 'Hello world' })

    const shape = useCanvasStore.getState().shapeMap[id]
    expect(shape).toBeDefined()
    expect((shape as { text?: string }).text).toBe('Hello world')
  })

  it('writes text to an ellipse', () => {
    const { addShape, updateShape } = useCanvasStore.getState()
    const id = addShape(makeEllipsePayload(0, 0, 150, 150))

    updateShape(id, { text: 'Oval text' })

    const shape = useCanvasStore.getState().shapeMap[id]
    expect((shape as { text?: string }).text).toBe('Oval text')
  })

  it('overwrites existing text on a text shape', () => {
    const { addShape, updateShape } = useCanvasStore.getState()
    const id = addShape(makeTextPayload(0, 0))
    updateShape(id, { text: 'First' })
    updateShape(id, { text: 'Second' })

    const shape = useCanvasStore.getState().shapeMap[id]
    expect((shape as { text: string }).text).toBe('Second')
  })

  it('allows empty string (clearing text)', () => {
    const { addShape, updateShape } = useCanvasStore.getState()
    const id = addShape(makeStickyPayload(0, 0))
    updateShape(id, { text: 'Some note' })
    updateShape(id, { text: '' })

    const shape = useCanvasStore.getState().shapeMap[id]
    expect((shape as { text: string }).text).toBe('')
  })

  it('preserves all other shape fields when patching text', () => {
    const { addShape, updateShape } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(5, 10, 200, 80))
    updateShape(id, { text: 'Label' })

    const shape = useCanvasStore.getState().shapeMap[id]
    // Geometry must be untouched
    expect(shape).toMatchObject({ x: 5, y: 10, width: 200, height: 80 })
    // Fill and stroke must be untouched
    expect((shape as { fill: string }).fill).toBe('#ffffff')
  })

  it('no-ops gracefully on a non-existent id', () => {
    const { updateShape } = useCanvasStore.getState()
    // Should not throw
    expect(() => updateShape('nonexistent', { text: 'x' })).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// startEditing / stopEditing
// ---------------------------------------------------------------------------

describe('startEditing / stopEditing', () => {
  it('startEditing sets isEditing and locks in the selection id', () => {
    const { addShape, startEditing } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(0, 0, 100, 100))
    startEditing(id)

    const state = useCanvasStore.getState()
    expect(state.isEditing).toBe(true)
    expect(state.selection.id).toBe(id)
  })

  it('startEditing with initialValue stores it', () => {
    const { addShape, startEditing } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(0, 0, 100, 100))
    startEditing(id, 'x')

    expect(useCanvasStore.getState().editingInitialValue).toBe('x')
  })

  it('stopEditing clears isEditing but keeps the selection', () => {
    const { addShape, startEditing, stopEditing } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(0, 0, 100, 100))
    startEditing(id)
    stopEditing()

    const state = useCanvasStore.getState()
    expect(state.isEditing).toBe(false)
    expect(state.editingInitialValue).toBeNull()
    // Selection stays — the shape remains selected after editing
    expect(state.selection.id).toBe(id)
  })

  it('full commit cycle: startEditing → updateShape → stopEditing persists text', () => {
    const { addShape, startEditing, updateShape, stopEditing } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(0, 0, 200, 80))

    startEditing(id)
    // This is exactly what TextEditor.commit() does
    updateShape(id, { text: 'Committed!' })
    stopEditing()

    const shape = useCanvasStore.getState().shapeMap[id]
    expect((shape as { text?: string }).text).toBe('Committed!')
    expect(useCanvasStore.getState().isEditing).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// setSelection clears isEditing for a different shape (click-away scenario)
// ---------------------------------------------------------------------------

describe('setSelection interaction with editing', () => {
  it('clicking away (setSelection null) clears isEditing', () => {
    const { addShape, startEditing, setSelection } = useCanvasStore.getState()
    const id = addShape(makeRectPayload(0, 0, 100, 100))
    startEditing(id)

    setSelection(null)

    expect(useCanvasStore.getState().isEditing).toBe(false)
  })

  it('clicking another shape clears isEditing for the first', () => {
    const { addShape, startEditing, setSelection } = useCanvasStore.getState()
    const id1 = addShape(makeRectPayload(0, 0, 100, 100))
    const id2 = addShape(makeRectPayload(200, 0, 100, 100))
    startEditing(id1)

    setSelection(id2)

    expect(useCanvasStore.getState().isEditing).toBe(false)
  })
})
