/**
 * Command-pattern undo/redo history.
 *
 * Rules:
 *   - Every user-visible mutation creates a Command with `do` and `undo`.
 *   - Live drag/resize updates bypass history (silent). Only the final
 *     committed value is pushed.
 *   - History is a plain object (no React) so it can be stored in Zustand
 *     and tested without a DOM.
 *   - Max stack depth is capped to avoid unbounded memory growth.
 */

export interface Command {
  /** Short description used in tests and future UI. */
  label: string
  /** Apply the change. */
  do(): void
  /** Reverse the change. */
  undo(): void
}

const MAX_HISTORY = 200

export class History {
  private past: Command[] = []
  private future: Command[] = []

  get canUndo(): boolean { return this.past.length > 0 }
  get canRedo(): boolean { return this.future.length > 0 }

  /**
   * Execute a command and push it onto the past stack.
   * Clears the redo stack — branching history is not supported.
   */
  push(cmd: Command): void {
    cmd.do()
    this.past.push(cmd)
    if (this.past.length > MAX_HISTORY) this.past.shift()
    this.future = []
  }

  /** Undo the most recent command. */
  undo(): void {
    const cmd = this.past.pop()
    if (!cmd) return
    cmd.undo()
    this.future.push(cmd)
  }

  /** Redo the most recently undone command. */
  redo(): void {
    const cmd = this.future.pop()
    if (!cmd) return
    cmd.do()
    this.past.push(cmd)
  }

  /** Discard all history (e.g. when loading a new board). */
  clear(): void {
    this.past = []
    this.future = []
  }
}
