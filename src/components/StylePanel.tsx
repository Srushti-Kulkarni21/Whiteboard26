/**
 * Style panel — appears top-right when a shape is selected.
 *
 * Controls: fill colour, stroke colour (rect/ellipse only), font size,
 * text alignment. All changes go through commitShape so they are undoable.
 */

import { useCanvasStore } from '../store/canvasStore'
import type { TextAlign } from '../lib/types'

const PRESET_FILLS = [
  '#ffffff', '#f8fafc', '#fef08a', '#bbf7d0', '#bfdbfe',
  '#fecaca', '#e9d5ff', '#fed7aa', '#1a1a2e', '#374151',
]
const PRESET_STROKES = [
  '#1a1a2e', '#374151', '#6b7280', '#3b82f6', '#10b981',
  '#f59e0b', '#ef4444', '#8b5cf6', '#ffffff', 'transparent',
]
const FONT_SIZES = [10, 12, 14, 16, 20, 24, 32, 48]

export function StylePanel() {
  const selectionId = useCanvasStore((s) => s.selection.id)
  const shapeMap    = useCanvasStore((s) => s.shapeMap)
  const commitShape = useCanvasStore((s) => s.commitShape)

  if (!selectionId) return null
  const shape = shapeMap[selectionId]
  if (!shape) return null

  // Non-null assertion is safe: selectionId is confirmed non-null above,
  // and all commitShape calls are inside this component which only renders
  // when selectionId is set.
  const id = selectionId

  const fill        = 'fill'   in shape ? shape.fill   : undefined
  const stroke      = 'stroke' in shape ? (shape as { stroke?: string }).stroke : undefined
  const fontSize    = 'fontSize' in shape ? (shape as { fontSize?: number }).fontSize : undefined
  const align       = 'align'  in shape ? (shape as { align?: TextAlign }).align : undefined
  const hasStroke   = shape.type === 'rect' || shape.type === 'ellipse'
  const hasText     = shape.type === 'text' || shape.type === 'sticky' ||
                      shape.type === 'rect' || shape.type === 'ellipse'

  function setFill(color: string)    { commitShape(id, { fill: color }) }
  function setStroke(color: string)  { commitShape(id, { stroke: color } as Parameters<typeof commitShape>[1]) }
  function setFontSize(size: number) { commitShape(id, { fontSize: size }) }
  function setAlign(a: TextAlign)    { commitShape(id, { align: a }) }

  return (
    <div
      style={{
        position: 'fixed',
        top: 16,
        right: 16,
        width: 200,
        background: 'white',
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        boxShadow: '0 4px 24px rgba(0,0,0,0.10)',
        padding: '12px 14px',
        zIndex: 100,
        userSelect: 'none',
        fontSize: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      {/* Fill */}
      {fill !== undefined && (
        <Section label="Fill">
          <ColorRow colors={PRESET_FILLS} selected={fill} onSelect={setFill} />
          <ColorInput value={fill} onChange={setFill} />
        </Section>
      )}

      {/* Stroke */}
      {hasStroke && stroke !== undefined && (
        <Section label="Stroke">
          <ColorRow colors={PRESET_STROKES} selected={stroke} onSelect={setStroke} />
          <ColorInput value={stroke} onChange={setStroke} />
        </Section>
      )}

      {/* Font size */}
      {hasText && (
        <Section label="Font size">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {FONT_SIZES.map((s) => (
              <button
                key={s}
                onClick={() => setFontSize(s)}
                style={{
                  padding: '2px 6px',
                  borderRadius: 4,
                  border: '1px solid #e2e8f0',
                  background: fontSize === s ? '#3b82f6' : 'transparent',
                  color: fontSize === s ? 'white' : '#374151',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 500,
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* Alignment */}
      {hasText && (
        <Section label="Alignment">
          <div style={{ display: 'flex', gap: 4 }}>
            {(['left', 'center', 'right'] as TextAlign[]).map((a) => (
              <button
                key={a}
                title={a}
                onClick={() => setAlign(a)}
                style={{
                  flex: 1,
                  padding: '4px 0',
                  border: '1px solid #e2e8f0',
                  borderRadius: 4,
                  background: align === a ? '#3b82f6' : 'transparent',
                  color: align === a ? 'white' : '#374151',
                  cursor: 'pointer',
                  fontSize: 14,
                }}
              >
                {a === 'left' ? '≡' : a === 'center' ? '☰' : '≡'}
              </button>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {label}
      </div>
      {children}
    </div>
  )
}

function ColorRow({
  colors, selected, onSelect,
}: { colors: string[]; selected: string; onSelect: (c: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {colors.map((c) => (
        <button
          key={c}
          title={c}
          onClick={() => onSelect(c)}
          style={{
            width: 20, height: 20,
            borderRadius: 4,
            border: selected === c ? '2px solid #3b82f6' : '1.5px solid #e2e8f0',
            background: c === 'transparent' ? 'repeating-linear-gradient(45deg,#ccc 0,#ccc 2px,white 2px,white 4px)' : c,
            cursor: 'pointer',
            padding: 0,
          }}
        />
      ))}
    </div>
  )
}

function ColorInput({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <input
        type="color"
        value={value.startsWith('#') ? value : '#000000'}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: 28, height: 24, padding: 0, border: '1px solid #e2e8f0', borderRadius: 4, cursor: 'pointer' }}
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        style={{
          flex: 1, fontSize: 11, padding: '3px 6px',
          border: '1px solid #e2e8f0', borderRadius: 4, outline: 'none',
          fontFamily: 'monospace',
        }}
      />
    </div>
  )
}
