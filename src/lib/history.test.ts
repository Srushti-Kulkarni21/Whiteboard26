import { describe, it, expect, vi } from 'vitest'
import { History } from './history'
import type { Command } from './history'

function makeCmd(label: string, doFn: () => void, undoFn: () => void): Command {
  return { label, do: doFn, undo: undoFn }
}

describe('History.push', () => {
  it('calls do() immediately', () => {
    const h = new History()
    const doFn = vi.fn()
    h.push(makeCmd('test', doFn, () => {}))
    expect(doFn).toHaveBeenCalledOnce()
  })

  it('canUndo becomes true after push', () => {
    const h = new History()
    expect(h.canUndo).toBe(false)
    h.push(makeCmd('x', () => {}, () => {}))
    expect(h.canUndo).toBe(true)
  })

  it('clears the redo stack on push', () => {
    const h = new History()
    h.push(makeCmd('a', () => {}, () => {}))
    h.undo()
    expect(h.canRedo).toBe(true)
    h.push(makeCmd('b', () => {}, () => {}))
    expect(h.canRedo).toBe(false)
  })
})

describe('History.undo', () => {
  it('calls the command undo function', () => {
    const h = new History()
    const undoFn = vi.fn()
    h.push(makeCmd('x', () => {}, undoFn))
    h.undo()
    expect(undoFn).toHaveBeenCalledOnce()
  })

  it('canUndo is false after undoing the only command', () => {
    const h = new History()
    h.push(makeCmd('x', () => {}, () => {}))
    h.undo()
    expect(h.canUndo).toBe(false)
  })

  it('canRedo is true after undo', () => {
    const h = new History()
    h.push(makeCmd('x', () => {}, () => {}))
    h.undo()
    expect(h.canRedo).toBe(true)
  })

  it('is a no-op when stack is empty', () => {
    const h = new History()
    expect(() => h.undo()).not.toThrow()
  })

  it('undoes in LIFO order', () => {
    const order: string[] = []
    const h = new History()
    h.push(makeCmd('first',  () => {}, () => order.push('undo-first')))
    h.push(makeCmd('second', () => {}, () => order.push('undo-second')))
    h.undo()
    h.undo()
    expect(order).toEqual(['undo-second', 'undo-first'])
  })
})

describe('History.redo', () => {
  it('re-executes the undone command', () => {
    const doFn = vi.fn()
    const h = new History()
    h.push(makeCmd('x', doFn, () => {}))
    h.undo()
    h.redo()
    expect(doFn).toHaveBeenCalledTimes(2)
  })

  it('canRedo is false after redo', () => {
    const h = new History()
    h.push(makeCmd('x', () => {}, () => {}))
    h.undo()
    h.redo()
    expect(h.canRedo).toBe(false)
  })

  it('is a no-op when redo stack is empty', () => {
    const h = new History()
    expect(() => h.redo()).not.toThrow()
  })
})

describe('History.clear', () => {
  it('empties both stacks', () => {
    const h = new History()
    h.push(makeCmd('a', () => {}, () => {}))
    h.push(makeCmd('b', () => {}, () => {}))
    h.undo()
    h.clear()
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)
  })
})

describe('History max depth', () => {
  it('never exceeds 200 entries', () => {
    const h = new History()
    for (let i = 0; i < 250; i++) {
      h.push(makeCmd(`cmd-${i}`, () => {}, () => {}))
    }
    // Can only undo 200 times (the first 50 are dropped)
    let count = 0
    while (h.canUndo) { h.undo(); count++ }
    expect(count).toBe(200)
  })
})

describe('full undo/redo cycle with real state mutations', () => {
  it('increments and decrements a counter', () => {
    let counter = 0
    const h = new History()

    h.push(makeCmd('inc', () => counter++, () => counter--))
    h.push(makeCmd('inc', () => counter++, () => counter--))
    expect(counter).toBe(2)

    h.undo()
    expect(counter).toBe(1)

    h.undo()
    expect(counter).toBe(0)

    h.redo()
    expect(counter).toBe(1)

    h.redo()
    expect(counter).toBe(2)
  })
})
