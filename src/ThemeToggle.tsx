import { Moon, Sun } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'

const preference = 'jue-go.theme'

// Keep the display preference separate from the business day and its backups.
function savedDarkMode() {
  try {
    return localStorage.getItem(preference) === 'dark'
  } catch {
    return false
  }
}

export function ThemeToggle() {
  const [dark, setDark] = useState(savedDarkMode)

  // Apply the palette before the dashboard is painted, including native form controls.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  function toggle() {
    setDark(!dark)
    try {
      localStorage.setItem(preference, dark ? 'light' : 'dark')
    } catch {
      // The switch still works for this visit if browser storage is disabled.
    }
  }

  const label = dark ? 'الوضع الفاتح' : 'الوضع الداكن'
  return (
    <button type="button" className="theme-toggle" onClick={toggle}
      aria-label={label}
      title={label}>
      {dark ? <Sun /> : <Moon />}
      <span>{label}</span>
    </button>
  )
}
