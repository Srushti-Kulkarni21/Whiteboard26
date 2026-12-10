import { CanvasStage } from './canvas/CanvasStage'
import { Toolbar } from './components/Toolbar'
import { ZoomIndicator } from './components/ZoomIndicator'

export function App() {
  return (
    <>
      <CanvasStage />
      <Toolbar />
      <ZoomIndicator />
    </>
  )
}
