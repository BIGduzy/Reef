import { useEffect, useRef, useState } from 'react'

export function Dropdown({ value, options, onChange }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return undefined

    function onPointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  return (
    <div className="dropdown" ref={rootRef}>
      <button type="button" className="dropdown-trigger" onClick={() => setOpen((o) => !o)}>
        {selected?.label ?? value}
        <span className="dropdown-caret">▾</span>
      </button>
      {open && (
        <ul className="dropdown-menu dropdown-menu-up" role="listbox">
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                className={
                  option.value === value ? 'dropdown-option is-selected' : 'dropdown-option'
                }
                disabled={option.disabled}
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
