import type { Theme } from '../shared/themes'
import type { Category, TimelineItem } from './data/seed'

export type ItemInput = {
  id?: string
  date: string
  title: string
  category: Category
  price: number
  played?: boolean
  source: string
  description: string
  portraitCover?: File | string
  landscapeCover?: File | string
  shareCover?: boolean
  gallery?: string[]
  galleryFiles?: File[]
}

export type Summary = { total: number; records: number; games: number; unplayed: number; unplayedTotal: number }
export type CategoryOption = { id: string; name: string; builtin: boolean }
export type CoverOrientation = 'portrait' | 'landscape'
export type Preferences = {
  language: 'zh' | 'en'
  theme: Theme['id']
  coverOrientation: CoverOrientation
  compareLayout: 'desktop' | 'phone'
  category: string
  playedFilter: 'all' | 'played' | 'unplayed'
  collapsed: string[]
}
export type CoverSearchResult = {
  id: string
  title: string
  url: string
  thumbnail: string
  provider: string
  variant?: 'library' | 'store' | 'header' | 'box' | 'poster' | 'artwork' | 'reconstructed' | 'titleScreen'
  manualOnly?: boolean
  region?: string
  attribution?: string
}

export type User = { id: string; name: string; role: 'admin' | 'member' }
export type Session = { user: User | null; setupNeeded: boolean }
export type Member = { id: string; name: string; disabled: boolean }
export type SignInMode = 'login' | 'register' | 'setup'
let actor = 'guest'

export const requestJson = async <T>(input: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, { ...init, headers: { 'X-Playlog': actor, ...init?.headers } })
  if (response.status === 401 && actor !== 'guest') {
    actor = 'guest'
    window.location.reload()
  }
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message || `Request failed: ${response.status}`)
  return response.status === 204 ? (undefined as T) : response.json()
}

export async function getSession() {
  const result = await requestJson<Session>('/api/session')
  actor = result.user?.id || 'guest'
  return result
}

export async function signIn(mode: SignInMode, name: string, password: string, code?: string) {
  const session = await requestJson<Session>('/api/auth/' + mode, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, password, code }),
  })
  actor = session.user?.id || 'guest'
}
export const signOut = () => requestJson<void>('/api/auth/logout', { method: 'POST' })
export const listMembers = () => requestJson<Member[]>('/api/users')
export const setDisabled = (id: string, disabled: boolean) => requestJson<void>('/api/users/' + id, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ disabled }),
})

export const listItems = (filters: { search?: string; category?: string; played?: string } = {}) => {
  const query = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => { if (value && value !== 'all') query.set(key, value) })
  return requestJson<TimelineItem[]>(`/api/items${query.size ? `?${query}` : ''}`)
}

export const getSummary = () => requestJson<Summary>('/api/summary')

export const getPreferences = () => requestJson<Preferences>('/api/preferences')
export const savePreferences = (changes: Partial<Preferences>, initialize = false) =>
  requestJson<Preferences>(initialize ? '/api/preferences?initialize=true' : '/api/preferences', {
    method: 'PATCH', keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  })

export const listCategories = () => requestJson<CategoryOption[]>('/api/categories')

export const addCategory = (name: string) => requestJson<CategoryOption>('/api/categories', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name }),
})

export const searchCovers = (query: string, category: string, orientation: CoverOrientation, platform: string, signal?: AbortSignal, preferredTitle?: string) => {
  const params = new URLSearchParams({ query, category, orientation })
  if (category === 'game' && platform !== 'auto') params.set('platform', platform)
  if (category === 'game' && preferredTitle && preferredTitle !== query) params.set('preferredTitle', preferredTitle)
  return requestJson<CoverSearchResult[]>(`/api/cover-search?${params}`, { signal })
}

export async function importCover(url: string, signal?: AbortSignal, thumbnail?: string) {
  const download = (src: string) => requestJson<{ path: string }>('/api/cover-import', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: src }),
  })
  try {
    return { ...await download(url), preview: false }
  } catch (error) {
    if (signal?.aborted || !thumbnail || thumbnail === url) throw error
    return { ...await download(thumbnail), preview: true }
  }
}

export const saveItem = (item: ItemInput, original?: TimelineItem) => {
  const form = new FormData()
  for (const key of ['title', 'category', 'date', 'price', 'source', 'description', 'played', 'shareCover'] as const) {
    if (key === 'played' && item.category !== 'game') continue
    if (key === 'shareCover' && original && item.shareCover === original.shareCover) continue
    if (item[key] !== undefined) form.append(key, String(item[key]))
  }
  for (const key of ['portraitCover', 'landscapeCover'] as const) {
    const cover = item[key]
    // An automatic fill may have finished while this editor was open.
    if (original && cover === original[key]) continue
    if (cover instanceof File) form.append(key, cover)
    else if (cover !== undefined) form.append(`${key}Path`, cover)
  }
  item.galleryFiles?.forEach((file) => form.append('gallery', file))
  return requestJson<TimelineItem>(item.id ? `/api/items/${item.id}` : '/api/items', { method: item.id ? 'PUT' : 'POST', body: form })
}

export const removeItem = (id: string) => requestJson<void>(`/api/items/${id}`, { method: 'DELETE' })
