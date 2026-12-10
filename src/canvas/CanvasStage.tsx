import { useEffect, useRef, useState } from 'react'
import { Stage, Layer } from 'react-konva'

/** Full-screen Konva stage. No features yet — scaffold only. */
export function CanvasStage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) {
        const { width, height } = entry.contentRect
        setSize({ width, height })
      }
    })

    if (containerRef.current) {
      observer.observe(containerRef.current)
    }

    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', background: '#f8f8f8' }}
    >
      <Stage width={size.width} height={size.height}>
        <Layer />
      </Stage>
    </div>
  )
}
