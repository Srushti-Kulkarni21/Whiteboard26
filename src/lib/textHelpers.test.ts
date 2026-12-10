import { describe, it, expect } from 'vitest'
import {
  parseColor,
  relativeLuminance,
  contrastRatio,
  autoTextColor,
  DARK_TEXT,
  LIGHT_TEXT,
  estimateCharsPerLine,
  estimateLineCount,
  wouldOverflow,
  resolveAlign,
  shapePadding,
  ellipseTextWidth,
} from './textHelpers'

// ---------------------------------------------------------------------------
// parseColor
// ---------------------------------------------------------------------------

describe('parseColor', () => {
  it('parses 6-digit hex', () => {
    expect(parseColor('#ff0000')).toEqual([255, 0, 0])
    expect(parseColor('#1a1a2e')).toEqual([26, 26, 46])
  })

  it('parses 3-digit hex', () => {
    expect(parseColor('#fff')).toEqual([255, 255, 255])
    expect(parseColor('#000')).toEqual([0, 0, 0])
    expect(parseColor('#f80')).toEqual([255, 136, 0])
  })

  it('parses rgb() strings', () => {
    expect(parseColor('rgb(10, 20, 30)')).toEqual([10, 20, 30])
  })

  it('returns black for unrecognised input', () => {
    expect(parseColor('transparent')).toEqual([0, 0, 0])
    expect(parseColor('')).toEqual([0, 0, 0])
  })
})

// ---------------------------------------------------------------------------
// relativeLuminance
// ---------------------------------------------------------------------------

describe('relativeLuminance', () => {
  it('black has luminance 0', () => {
    expect(relativeLuminance(0, 0, 0)).toBeCloseTo(0)
  })

  it('white has luminance ~1', () => {
    expect(relativeLuminance(255, 255, 255)).toBeCloseTo(1)
  })

  it('mid-grey is between 0 and 1', () => {
    const l = relativeLuminance(128, 128, 128)
    expect(l).toBeGreaterThan(0)
    expect(l).toBeLessThan(1)
  })
})

// ---------------------------------------------------------------------------
// contrastRatio
// ---------------------------------------------------------------------------

describe('contrastRatio', () => {
  it('black on white gives ratio 21:1', () => {
    const white = relativeLuminance(255, 255, 255)
    const black = relativeLuminance(0, 0, 0)
    expect(contrastRatio(white, black)).toBeCloseTo(21, 0)
  })

  it('same colour gives ratio 1:1', () => {
    const l = relativeLuminance(100, 149, 237)
    expect(contrastRatio(l, l)).toBeCloseTo(1)
  })
})

// ---------------------------------------------------------------------------
// autoTextColor
// ---------------------------------------------------------------------------

describe('autoTextColor', () => {
  it('returns dark text on white background', () => {
    expect(autoTextColor('#ffffff')).toBe(DARK_TEXT)
  })

  it('returns light text on black background', () => {
    expect(autoTextColor('#000000')).toBe(LIGHT_TEXT)
  })

  it('returns dark text on yellow (sticky default #fef08a)', () => {
    // Yellow is light — dark text should win
    expect(autoTextColor('#fef08a')).toBe(DARK_TEXT)
  })

  it('returns light text on a dark navy (#1a1a2e)', () => {
    expect(autoTextColor('#1a1a2e')).toBe(LIGHT_TEXT)
  })

  it('returns dark text on blue-500 (#3b82f6) — contrast is 4.64 vs 3.52', () => {
    // Empirically: dark text wins (4.64:1 vs 3.52:1)
    expect(autoTextColor('#3b82f6')).toBe(DARK_TEXT)
  })

  it('returns light text on a dark red (#991b1b)', () => {
    // Dark red — light text should win
    expect(autoTextColor('#991b1b')).toBe(LIGHT_TEXT)
  })
})

// ---------------------------------------------------------------------------
// estimateCharsPerLine
// ---------------------------------------------------------------------------

describe('estimateCharsPerLine', () => {
  it('gives more chars in a wider box', () => {
    const narrow = estimateCharsPerLine(100, 14)
    const wide = estimateCharsPerLine(300, 14)
    expect(wide).toBeGreaterThan(narrow)
  })

  it('gives fewer chars at larger font sizes', () => {
    const small = estimateCharsPerLine(200, 12)
    const large = estimateCharsPerLine(200, 24)
    expect(small).toBeGreaterThan(large)
  })

  it('returns at least 1', () => {
    expect(estimateCharsPerLine(1, 100)).toBe(1)
  })

  it('returns 0 guard: fontSize <= 0 returns 1', () => {
    expect(estimateCharsPerLine(200, 0)).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// estimateLineCount
// ---------------------------------------------------------------------------

describe('estimateLineCount', () => {
  it('empty string is 1 line', () => {
    expect(estimateLineCount('', 20)).toBe(1)
  })

  it('short string that fits is 1 line', () => {
    expect(estimateLineCount('Hello', 20)).toBe(1)
  })

  it('long string wraps to multiple lines', () => {
    // 100 chars, 10 per line → 10 lines
    const text = 'a'.repeat(100)
    expect(estimateLineCount(text, 10)).toBe(10)
  })

  it('counts explicit newlines', () => {
    expect(estimateLineCount('line1\nline2\nline3', 50)).toBe(3)
  })

  it('combines wrap and explicit newlines', () => {
    // Each paragraph is 20 chars with 10 per line → 2 lines each, 2 paragraphs → 4
    const text = 'a'.repeat(20) + '\n' + 'b'.repeat(20)
    expect(estimateLineCount(text, 10)).toBe(4)
  })
})

// ---------------------------------------------------------------------------
// wouldOverflow
// ---------------------------------------------------------------------------

describe('wouldOverflow', () => {
  it('empty text never overflows', () => {
    expect(wouldOverflow('', 14, 200, 100)).toBe(false)
  })

  it('short text in a large box does not overflow', () => {
    expect(wouldOverflow('Hi', 14, 200, 200)).toBe(false)
  })

  it('very long text in a tiny box overflows', () => {
    expect(wouldOverflow('a'.repeat(500), 14, 100, 30)).toBe(true)
  })

  it('text that exactly fits does not overflow', () => {
    // lineH = 14 * 1.4 = 19.6; availH = 20 → fits 1 line
    // charsPerLine = floor(100 / (14*0.55)) = floor(100/7.7) = 12
    // 10 chars → 1 line
    expect(wouldOverflow('a'.repeat(10), 14, 100, 20)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// resolveAlign
// ---------------------------------------------------------------------------

describe('resolveAlign', () => {
  it('uses explicit align when present', () => {
    expect(resolveAlign({ type: 'rect', align: 'right' })).toBe('right')
  })

  it('defaults rect to center', () => {
    expect(resolveAlign({ type: 'rect' })).toBe('center')
  })

  it('defaults ellipse to center', () => {
    expect(resolveAlign({ type: 'ellipse' })).toBe('center')
  })

  it('defaults text to left', () => {
    expect(resolveAlign({ type: 'text' })).toBe('left')
  })

  it('defaults sticky to center', () => {
    expect(resolveAlign({ type: 'sticky' })).toBe('center')
  })
})

// ---------------------------------------------------------------------------
// shapePadding
// ---------------------------------------------------------------------------

describe('shapePadding', () => {
  it('sticky has the largest padding', () => {
    expect(shapePadding('sticky')).toBeGreaterThan(shapePadding('rect'))
  })

  it('text shapes have zero padding', () => {
    expect(shapePadding('text')).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// ellipseTextWidth
// ---------------------------------------------------------------------------

describe('ellipseTextWidth', () => {
  it('returns less than the full width', () => {
    expect(ellipseTextWidth(200)).toBeLessThan(200)
  })

  it('scales proportionally', () => {
    expect(ellipseTextWidth(400)).toBeCloseTo(ellipseTextWidth(200) * 2)
  })
})
