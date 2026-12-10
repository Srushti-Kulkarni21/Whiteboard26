import { CanvasStage } from './canvas/CanvasStage'
import { Toolbar } from './components/Toolbar'
import { ZoomIndicator } from './components/ZoomIndicator'
import { StylePanel } from './components/StylePanel'
import { SaveIndicator } from './components/SaveIndicator'
import { usePersistence } from './store/usePersistence'

export function App() {
  const saveStatus = usePersistence()

  return (
    <>
      <CanvasStage />
      <Toolbar />
      <ZoomIndicator />
      <SaveIndicator status={saveStatus} />
      <StylePanel />
    </>
  )
}
