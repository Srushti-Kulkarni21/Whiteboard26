/**
 * usePersistence — autosave and initial load.
 *
 * Call once at the top of <App>. It:
 *   1. On mount: loads the saved board from IndexedDB and hydrates the store.
 *   2. After every store change: debounces 500 ms, then writes to IndexedDB.
 *
 * Returns `saveStatus` so a UI indicator can show "Saving…" / "Saved".
 */

import { useEffect, useRef, useState } from 'react'
import { useCanvasStore } from './canvasStore'
import { db, saveBoard, loadBoard } from '../lib/db'

export type SaveStatus = 'idle' | 'saving' | 'saved'

const DEBOUNCE_MS = 500
// How long "Saved" stays visible before reverting to idle
const SAVED_LINGER_MS = 2000

export function usePersistence(): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const timerRef    = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lingerRef   = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef  = useRef(false)

  // -------------------------------------------------------------------------
  // Initial load
  // -------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false

    loadBoard(db).then((record) => {
      if (cancelled || !record) return
      // Hydrate store with saved shapes; reset history so the user can't
      // undo back past the loaded state.
      useCanvasStore.setState({
        shapeMap: record.shapeMap,
        shapeIds: record.shapeIds,
      })
      useCanvasStore.getState().history.clear()
      setStatus('saved')
    }).catch(() => {
      // IndexedDB unavailable (e.g. private browsing in some browsers) — ignore
    }).finally(() => {
      mountedRef.current = true
    })

    return () => { cancelled = true }
  }, [])

  // -------------------------------------------------------------------------
  // Debounced autosave — subscribe to store after mount
  // -------------------------------------------------------------------------
  useEffect(() => {
    const unsubscribe = useCanvasStore.subscribe((state, prev) => {
      // Only save when shapes actually change, not on selection / viewport / tool changes
      if (state.shapeMap === prev.shapeMap && state.shapeIds === prev.shapeIds) return
      // Don't save during the initial hydration pass
      if (!mountedRef.current) return

      setStatus('saving')

      if (timerRef.current) clearTimeout(timerRef.current)
      if (lingerRef.current) clearTimeout(lingerRef.current)

      timerRef.current = setTimeout(() => {
        const { shapeMap, shapeIds } = useCanvasStore.getState()
        saveBoard(db, shapeMap, shapeIds)
          .then(() => {
            setStatus('saved')
            lingerRef.current = setTimeout(() => setStatus('idle'), SAVED_LINGER_MS)
          })
          .catch(() => {
            setStatus('idle')
          })
      }, DEBOUNCE_MS)
    })

    return () => {
      unsubscribe()
      if (timerRef.current)  clearTimeout(timerRef.current)
      if (lingerRef.current) clearTimeout(lingerRef.current)
    }
  }, [])

  return status
}
