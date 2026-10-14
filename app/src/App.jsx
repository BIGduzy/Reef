import { AppBar } from './components/AppBar'
import { TabBar } from './components/TabBar'
import { Canvas } from './components/Canvas'
import { SourcePanel } from './components/SourcePanel'
import { StatusBar } from './components/StatusBar'

function App() {
  return (
    <>
      <AppBar />
      <TabBar />
      <div className="editor-row">
        <SourcePanel />
        <Canvas />
      </div>
      <StatusBar />
    </>
  )
}

export default App
