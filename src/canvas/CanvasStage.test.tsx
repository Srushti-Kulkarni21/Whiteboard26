import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CanvasStage } from './CanvasStage'

// react-konva needs a real canvas 2D context which jsdom cannot provide.
// Use the manual mock at <root>/__mocks__/react-konva.ts instead.
vi.mock('react-konva')

describe('CanvasStage', () => {
  it('renders without crashing', () => {
    render(<CanvasStage />)
    // The Stage mock renders a div[data-testid="Stage"]
    expect(screen.getByTestId('Stage')).toBeInTheDocument()
  })
})
