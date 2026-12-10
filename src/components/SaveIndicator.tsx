/**
 * Subtle save-status indicator — sits to the right of the zoom button.
 * Shows nothing when idle, a spinner dot when saving, "Saved ✓" briefly after.
 */

import type { SaveStatus } from '../store/usePersistence'

interface SaveIndicatorProps {
  status: SaveStatus
}

export function SaveIndicator({ status }: SaveIndicatorProps) {
  if (status === 'idle') return null

  const isSaving = status === 'saving'

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        left: 88,           // right of the zoom button (which is at left:20, width≈56+padding)
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        padding: '6px 10px',
        background: 'white',
        border: '1px solid #e2e8f0',
        borderRadius: 8,
        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        fontSize: 12,
        fontWeight: 500,
        color: isSaving ? '#94a3b8' : '#10b981',
        zIndex: 100,
        userSelect: 'none',
        pointerEvents: 'none',
        transition: 'color 0.2s',
      }}
    >
      {isSaving ? (
        <>
          <span
            style={{
              display: 'inline-block',
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: '#94a3b8',
              animation: 'pulse 1s ease-in-out infinite',
            }}
          />
          Saving…
        </>
      ) : (
        <>✓ Saved</>
      )}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }
      `}</style>
    </div>
  )
}
