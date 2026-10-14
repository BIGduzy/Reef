import { useEffect, useRef, useState } from 'react'
import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter'
import mermaid from 'react-syntax-highlighter/dist/esm/languages/prism/mermaid'
import { mermaidEditorTheme } from './mermaidEditorTheme'
import { useReefStore } from '../store'

const INDENT = '    '
const COMMIT_DEBOUNCE_MS = 300

SyntaxHighlighter.registerLanguage('mermaid', mermaid)

export function SourcePanel() {
  const activeTab = useReefStore((state) => state.activeTab)
  const diagram = useReefStore((state) => state.diagrams[state.activeTab])
  const setSource = useReefStore((state) => state.setSource)
  const setDiagramDirty = useReefStore((state) => state.setDiagramDirty)
  const highlightRef = useRef(null)
  const gutterRef = useRef(null)
  const pendingRef = useRef(null) // { tab, value, timer } — the not-yet-committed edit, if any

  const [text, setText] = useState(diagram?.source ?? '')

  // Switching tabs: flush whatever edit was still debouncing for the tab we're
  // leaving (so a quick tab-switch never drops the last few keystrokes), then
  // load the newly active diagram's source into the local buffer. Deliberately
  // keyed on activeTab alone — diagram's identity also changes on our own
  // debounced commits, which should NOT re-trigger this reset/flush cycle.
  useEffect(() => {
    setText(diagram?.source ?? '')
    return () => {
      const pending = pendingRef.current
      if (pending) {
        clearTimeout(pending.timer)
        setSource(pending.tab, pending.value)
        setDiagramDirty(pending.tab, false)
        pendingRef.current = null
      }
    }
  }, [activeTab])

  if (!activeTab || !diagram) {
    return <aside className="source-panel"></aside>
  }

  const lineCount = text.split('\n').length

  // Single path for every edit, keystroke or Tab alike: update the local
  // buffer immediately (so typing and highlighting never lag), and debounce
  // the actual store write so rapid keystrokes collapse into one commit.
  const applyEdit = (value) => {
    setText(value)
    setDiagramDirty(activeTab, true)

    if (pendingRef.current) clearTimeout(pendingRef.current.timer)
    const timer = setTimeout(() => {
      setSource(activeTab, value)
      setDiagramDirty(activeTab, false)
      pendingRef.current = null
    }, COMMIT_DEBOUNCE_MS)
    pendingRef.current = { tab: activeTab, value, timer }
  }

  const syncScroll = (event) => {
    const { scrollTop, scrollLeft } = event.target
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop
      highlightRef.current.scrollLeft = scrollLeft
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop
    }
  }

  const handleKeyDown = (event) => {
    if (event.key !== 'Tab') return
    event.preventDefault()

    const el = event.target
    const { selectionStart, selectionEnd, value } = el
    const next = `${value.slice(0, selectionStart)}${INDENT}${value.slice(selectionEnd)}`
    applyEdit(next)

    const caret = selectionStart + INDENT.length
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = caret
    })
  }

  return (
    <aside className="source-panel">
      <div className="source-gutter" ref={gutterRef} aria-hidden="true">
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <div className="source-editor">
        <div className="source-editor-highlight" ref={highlightRef}>
          <SyntaxHighlighter
            language="mermaid"
            style={mermaidEditorTheme}
            customStyle={{ margin: 0, padding: 0, background: 'transparent' }}
            codeTagProps={{ style: { fontFamily: 'inherit' } }}
          >
            {text}
          </SyntaxHighlighter>
        </div>
        <textarea
          className="source-editor-input"
          value={text}
          spellCheck={false}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          onChange={(event) => applyEdit(event.target.value)}
        />
      </div>
    </aside>
  )
}
