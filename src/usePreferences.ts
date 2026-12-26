import { useCallback, useRef, useState } from 'react'
import { getPreferences, savePreferences } from './api'
import type { Preferences } from './api'

const legacyKeys = {
  language: 'playlog-language', theme: 'playlog-theme', coverOrientation: 'playlog-cover-orientation',
  compareLayout: 'playlog-compare-layout', category: 'playlog-category',
  playedFilter: 'playlog-played', collapsed: 'playlog-collapsed',
}

export async function loadPreferences() {
  if (window.self !== window.top) return getPreferences()
  const legacy: Record<string, string | string[]> = {}
  try {
    for (const [name, key] of Object.entries(legacyKeys)) {
      const value = localStorage.getItem(key)
      if (value !== null) legacy[name] = name === 'collapsed' ? value.split(',').filter(Boolean) : value
    }
  } catch {
    // A browser with storage disabled can still use the database.
    return getPreferences()
  }
  if (!Object.keys(legacy).length) return getPreferences()
  const saved = await savePreferences(legacy, true)
  for (const key of Object.values(legacyKeys)) localStorage.removeItem(key)
  return saved
}

export function usePreferences(initial: Preferences) {
  const [preferences, setPreferences] = useState(initial)
  const [saveFailed, setSaveFailed] = useState(false)
  const pending = useRef<Partial<Preferences>>({})
  const saving = useRef(false)

  // Send only the fields touched here. Coalesce changes made while a save is in flight.
  const updatePreferences = useCallback(async (changes: Partial<Preferences>) => {
    setPreferences((current) => ({ ...current, ...changes }))
    Object.assign(pending.current, changes)
    if (saving.current || window.self !== window.top) return
    saving.current = true
    while (Object.keys(pending.current).length) {
      const patch = pending.current
      pending.current = {}
      try {
        const saved = await savePreferences(patch)
        setPreferences({ ...saved, ...pending.current })
        setSaveFailed(false)
      } catch {
        pending.current = { ...patch, ...pending.current }
        setSaveFailed(true)
        break
      }
    }
    saving.current = false
  }, [])
  return { preferences, updatePreferences, saveFailed }
}
