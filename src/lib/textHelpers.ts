/**
 * Pure helpers for text rendering inside shapes.
 *
 * Everything here is framework-free and fully testable.
 */

import type { Shape, TextAlign } from './types'

// ---------------------------------------------------------------------------
// Contrast / auto-colour
// ---------------------------------------------------------------------------

/**
 * Parse a CSS hex colour (#rgb, #rrggbb) or rgb(r,g,b) string to [r,g,b].
 * Returns [0,0,0] for anything it can't parse.
 */
export function parseColor(color: string): [number, number, number] {
  const hex = color.trim()
  if (hex.startsWith('#')) {
    const raw = hex.slice(1)
    if (raw.length === 3) {
      const r = parseInt(raw[0]! + raw[0]!, 16)
      const g = parseInt(raw[1]! + raw[1]!, 16)
      const b = parseInt(raw[2]! + raw[2]!, 16)
      return [r, g, b]
    }
    if (raw.length === 6) {
      const r = parseInt(raw.slice(0, 2), 16)
      const g = parseInt(raw.slice(2, 4), 16)
      const b = parseInt(raw.slice(4, 6), 16)
      return [r, g, b]
    }
  }
  const rgb = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i.exec(color)
  if (rgb) {
    return [parseInt(rgb[1]!), parseInt(rgb[2]!), parseInt(rgb[3]!)]
  }
  return [0, 0, 0]
}

/**
 * Relative luminance per WCAG 2.1.
 * https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 */
export function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

/**
 * WCAG contrast ratio between two luminance values.
 */
export function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

/** Dark text colour used when the background is light. */
export const DARK_TEXT = '#1a1a2e'
/** Light text colour used when the background is dark. */
export const LIGHT_TEXT = '#f8fafc'

/**
 * Returns the text colour (#dark or #light) that achieves the better WCAG
 * contrast ratio against `bgColor`.
 */
export function autoTextColor(bgColor: string): string {
  const [r, g, b] = parseColor(bgColor)
  const bgL = relativeLuminance(r, g, b)
  const darkL = relativeLuminance(...parseColor(DARK_TEXT))
  const lightL = relativeLuminance(...parseColor(LIGHT_TEXT))
  const contrastDark = contrastRatio(bgL, darkL)
  const contrastLight = contrastRatio(bgL, lightL)
  return contrastDark >= contrastLight ? DARK_TEXT : LIGHT_TEXT
}

// ---------------------------------------------------------------------------
// Font sizing & padding
// ---------------------------------------------------------------------------

/** Default font size (world units) for text inside rect/ellipse shapes. */
export const DEFAULT_SHAPE_FONT_SIZE = 14

/** Default font size for standalone text shapes. */
export const DEFAULT_TEXT_FONT_SIZE = 16

/** Default font size for sticky notes. */
export const DEFAULT_STICKY_FONT_SIZE = 14

/**
 * Per-shape inner padding (world units). Used to inset the text area
 * from the shape's bounding box.
 */
export function shapePadding(type: Shape['type']): number {
  switch (type) {
    case 'sticky': return 12
    case 'text':   return 0
    default:       return 10   // rect, ellipse — extra inset so text clears the border
  }
}

/**
 * For ellipses, the inscribed rectangle has a tighter effective width.
 * Returns the fraction of half-width available to text.
 * Approximation: inscribed rect width = w * sqrt(2)/2 ≈ 0.707 × w
 */
export function ellipseTextWidth(shapeWidth: number): number {
  return shapeWidth * 0.65  // slightly conservative to keep text visually clear
}

// ---------------------------------------------------------------------------
// Alignment
// ---------------------------------------------------------------------------

/** Resolve alignment with a sensible per-type default. */
export function resolveAlign(
  shape: Pick<Shape, 'type'> & { align?: TextAlign },
): TextAlign {
  if (shape.align) return shape.align
  // rect / ellipse default to center; text shapes default to left
  return shape.type === 'text' ? 'left' : 'center'
}

// ---------------------------------------------------------------------------
// Text-fitting helpers
// ---------------------------------------------------------------------------

/**
 * Estimate how many characters fit on one line given a font size and
 * available width. Uses an approximate character width of ~0.55 × fontSize.
 *
 * This is intentionally simple — real measurement happens in the browser.
 * It's here so logic can be unit-tested without a DOM.
 */
export function estimateCharsPerLine(
  availableWidth: number,
  fontSize: number,
): number {
  if (fontSize <= 0) return 1
  const charWidth = fontSize * 0.55
  return Math.max(1, Math.floor(availableWidth / charWidth))
}

/**
 * Estimate the number of lines a string will occupy given a character-per-line
 * limit. Accounts for explicit newlines.
 */
export function estimateLineCount(text: string, charsPerLine: number): number {
  if (!text) return 1
  return text.split('\n').reduce((total, paragraph) => {
    return total + Math.max(1, Math.ceil(paragraph.length / charsPerLine))
  }, 0)
}

/**
 * Returns whether the given text is likely to overflow the shape at the
 * given font size. Used to decide whether to show a clip/overflow indicator.
 *
 * @param text        The full text string
 * @param fontSize    World-space font size
 * @param availW      Available width in world units
 * @param availH      Available height in world units
 */
export function wouldOverflow(
  text: string,
  fontSize: number,
  availW: number,
  availH: number,
): boolean {
  if (!text || fontSize <= 0 || availW <= 0 || availH <= 0) return false
  const lineH = fontSize * 1.4
  const charsPerLine = estimateCharsPerLine(availW, fontSize)
  const lines = estimateLineCount(text, charsPerLine)
  return lines * lineH > availH
}
