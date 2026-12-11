/**
 * Mind map store — tree metadata only.
 *
 * Shapes (nodes) live in canvasStore.shapeMap as RoundedRectShape.
 * This store tracks:
 *   - Whether mind map mode is active
 *   - parentId for each node
 *   - collapsed state per node
 *   - rootId of the current mind map
 *
 * Mutations here are intentionally NOT tracked in the undo/redo history —
 * collapse/expand are UI state, not document mutations. Node add/remove
 * is tracked via canvasStore history commands.
 */

import { create } from 'zustand'

export interface MindMapState {
  /** Whether the canvas is in mind-map mode */
  active: boolean
  /** id of the central topic (root) node */
  rootId: string | null
  /** parentId lookup: nodeId → parentId */
  parentMap: Record<string, string>
  /** Set of collapsed node ids */
  collapsed: Set<string>

  // Actions
  activateMindMap: (rootId: string) => void
  deactivateMindMap: () => void
  setParent: (nodeId: string, parentId: string) => void
  removeNode: (nodeId: string) => void
  toggleCollapse: (nodeId: string) => void
  isCollapsed: (nodeId: string) => boolean
  getParentId: (nodeId: string) => string | null
  getChildIds: (parentId: string) => string[]
  getSiblingIds: (nodeId: string) => string[]
  /** All node ids registered in the mind map */
  getAllNodeIds: () => string[]
}

export const useMindMapStore = create<MindMapState>()((set, get) => ({
  active:    false,
  rootId:    null,
  parentMap: {},
  collapsed: new Set(),

  activateMindMap: (rootId) => {
    set({ active: true, rootId, parentMap: { [rootId]: '' }, collapsed: new Set() })
  },

  deactivateMindMap: () => {
    set({ active: false, rootId: null, parentMap: {}, collapsed: new Set() })
  },

  setParent: (nodeId, parentId) => {
    set((s) => ({ parentMap: { ...s.parentMap, [nodeId]: parentId } }))
  },

  removeNode: (nodeId) => {
    set((s) => {
      const { [nodeId]: _removed, ...rest } = s.parentMap
      const collapsed = new Set(s.collapsed)
      collapsed.delete(nodeId)
      return { parentMap: rest, collapsed }
    })
  },

  toggleCollapse: (nodeId) => {
    set((s) => {
      const next = new Set(s.collapsed)
      if (next.has(nodeId)) next.delete(nodeId)
      else next.add(nodeId)
      return { collapsed: next }
    })
  },

  isCollapsed: (nodeId) => get().collapsed.has(nodeId),

  getParentId: (nodeId) => {
    const pid = get().parentMap[nodeId]
    return pid ?? null
  },

  getChildIds: (parentId) => {
    const { parentMap } = get()
    return Object.keys(parentMap).filter((id) => parentMap[id] === parentId)
  },

  getSiblingIds: (nodeId) => {
    const pid = get().parentMap[nodeId]
    if (!pid) return []
    return get().getChildIds(pid).filter((id) => id !== nodeId)
  },

  getAllNodeIds: () => Object.keys(get().parentMap),
}))
