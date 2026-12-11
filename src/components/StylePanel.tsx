/**
 * Style panel — top-right, shown when any element is selected.
 * Handles both regular shapes and connectors.
 */

import { useCanvasStore } from '../store/canvasStore'
import type {
  TextAlign, ConnectorRouting, ArrowheadStyle, LineStyle,
} from '../lib/types'

const PRESET_FILLS = [
  '#ffffff', '#f8fafc', '#fef08a', '#bbf7d0', '#bfdbfe',
  '#fecaca', '#e9d5ff', '#fed7aa', '#1a1a2e', '#374151',
]
const PRESET_STROKES = [
  '#1a1a2e', '#374151', '#6b7280', '#3b82f6', '#10b981',
  '#f59e0b', '#ef4444', '#8b5cf6', '#ffffff',
]
const FONT_SIZES = [10, 12, 14, 16, 20, 24, 32, 48]
const ARROWHEADS: ArrowheadStyle[] = ['none', 'arrow', 'filled-arrow', 'dot', 'diamond']
const ARROWHEAD_ICONS: Record<ArrowheadStyle, string> = {
  'none': '—', 'arrow': '→', 'filled-arrow': '▶', 'dot': '•', 'diamond': '◇',
}

export function StylePanel() {
  const selectionId = useCanvasStore((s) => s.selection.id)
  const shapeMap    = useCanvasStore((s) => s.shapeMap)
  const commitShape = useCanvasStore((s) => s.commitShape)

  if (!selectionId) return null
  const shape = shapeMap[selectionId]
  if (!shape) return null

  const id = selectionId

  // ---- Connector panel ----
  if (shape.type === 'connector') {
    return (
      <Panel>
        <Section label="Routing">
          <div style={{ display: 'flex', gap: 4 }}>
            {(['straight', 'elbow', 'curved'] as ConnectorRouting[]).map((r) => (
              <Btn key={r} active={shape.routing === r}
                onClick={() => commitShape(id, { routing: r } as Parameters<typeof commitShape>[1])}>
                {r === 'straight' ? '—' : r === 'elbow' ? '⌐' : '~'}
              </Btn>
            ))}
          </div>
        </Section>
        <Section label="Line">
          <div style={{ display: 'flex', gap: 4 }}>
            {(['solid', 'dashed'] as LineStyle[]).map((ls) => (
              <Btn key={ls} active={shape.lineStyle === ls}
                onClick={() => commitShape(id, { lineStyle: ls } as Parameters<typeof commitShape>[1])}>
                {ls === 'solid' ? '───' : '- - -'}
              </Btn>
            ))}
          </div>
        </Section>
        <Section label="Start arrow">
          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {ARROWHEADS.map((a) => (
              <Btn key={a} active={shape.arrowStart === a}
                onClick={() => commitShape(id, { arrowStart: a } as Parameters<typeof commitShape>[1])}>
                {ARROWHEAD_ICONS[a]}
              </Btn>
            ))}
          </div>
        </Section>
        <Section label="End arrow">
          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {ARROWHEADS.map((a) => (
              <Btn key={a} active={shape.arrowEnd === a}
                onClick={() => commitShape(id, { arrowEnd: a } as Parameters<typeof commitShape>[1])}>
                {ARROWHEAD_ICONS[a]}
              </Btn>
            ))}
          </div>
        </Section>
        <Section label="Color">
          <ColorRow colors={PRESET_STROKES} selected={shape.strokeColor}
            onSelect={(c) => commitShape(id, { strokeColor: c } as Parameters<typeof commitShape>[1])} />
        </Section>
      </Panel>
    )
  }

  // ---- Shape panel ----
  const fill     = 'fill'     in shape ? (shape as { fill: string }).fill : undefined
  const stroke   = 'stroke'   in shape ? (shape as { stroke?: string }).stroke : undefined
  const fontSize = 'fontSize' in shape ? (shape as { fontSize?: number }).fontSize : undefined
  const align    = 'align'    in shape ? (shape as { align?: TextAlign }).align : undefined
  const hasStroke = shape.type !== 'text' && shape.type !== 'sticky'
  const hasText   = true  // all shape types support text

  return (
    <Panel>
      {fill !== undefined && (
        <Section label="Fill">
          <ColorRow colors={PRESET_FILLS} selected={fill}
            onSelect={(c) => commitShape(id, { fill: c })} />
          <ColorInput value={fill} onChange={(c) => commitShape(id, { fill: c })} />
        </Section>
      )}
      {hasStroke && stroke !== undefined && (
        <Section label="Stroke">
          <ColorRow colors={PRESET_STROKES} selected={stroke}
            onSelect={(c) => commitShape(id, { stroke: c } as Parameters<typeof commitShape>[1])} />
          <ColorInput value={stroke} onChange={(c) => commitShape(id, { stroke: c } as Parameters<typeof commitShape>[1])} />
        </Section>
      )}
      {hasText && (
        <Section label="Font size">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {FONT_SIZES.map((s) => (
              <Btn key={s} active={fontSize === s} onClick={() => commitShape(id, { fontSize: s })}>
                {s}
              </Btn>
            ))}
          </div>
        </Section>
      )}
      {hasText && (
        <Section label="Alignment">
          <div style={{ display: 'flex', gap: 4 }}>
            {(['left', 'center', 'right'] as TextAlign[]).map((a) => (
              <Btn key={a} active={align === a} onClick={() => commitShape(id, { align: a })}>
                {a === 'left' ? '⬤≡' : a === 'center' ? '≡' : '≡⬤'}
              </Btn>
            ))}
          </div>
        </Section>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      position: 'fixed', top: 16, right: 16, width: 200,
      background: 'white', border: '1px solid #e2e8f0', borderRadius: 12,
      boxShadow: '0 4px 24px rgba(0,0,0,0.10)', padding: '12px 14px',
      zIndex: 100, userSelect: 'none', fontSize: 12,
      display: 'flex', flexDirection: 'column', gap: 12,
    }}>
      {children}
    </div>
  )
}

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

function Btn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{
      padding: '3px 7px', borderRadius: 4, border: '1px solid #e2e8f0',
      background: active ? '#3b82f6' : 'transparent',
      color: active ? 'white' : '#374151',
      cursor: 'pointer', fontSize: 11, fontWeight: 500, fontFamily: 'inherit',
    }}>
      {children}
    </button>
  )
}

function ColorRow({ colors, selected, onSelect }: { colors: string[]; selected: string; onSelect: (c: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {colors.map((c) => (
        <button key={c} title={c} onClick={() => onSelect(c)} style={{
          width: 20, height: 20, borderRadius: 4,
          border: selected === c ? '2px solid #3b82f6' : '1.5px solid #e2e8f0',
          background: c, cursor: 'pointer', padding: 0,
        }} />
      ))}
    </div>
  )
}

function ColorInput({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <input type="color" value={value.startsWith('#') ? value : '#000000'}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: 28, height: 24, padding: 0, border: '1px solid #e2e8f0', borderRadius: 4, cursor: 'pointer' }} />
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        style={{ flex: 1, fontSize: 11, padding: '3px 6px', border: '1px solid #e2e8f0', borderRadius: 4, outline: 'none', fontFamily: 'monospace' }} />
    </div>
  )
}
