import { CanvasStage } from './canvas/CanvasStage'
import { Toolbar } from './components/Toolbar'
import { ZoomIndicator } from './components/ZoomIndicator'
import { StylePanel } from './components/StylePanel'

export function App() {
  return (
    <>
      <CanvasStage />
      <Toolbar />
      <ZoomIndicator />
      <StylePanel />
    </>
  )
}
