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

export type Summary = { total: number; records: number; games: number; unplayed: number }
export type CategoryOption = { id: string; name: string; builtin: boolean }
export type CoverOrientation = 'portrait' | 'landscape'
export type Preferences = {
  language: 'zh' | 'en'
  theme: 'p3' | 'p4' | 'p5'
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
  variant?: 'library' | 'store' | 'header' | 'box' | 'poster' | 'artwork'
  region?: string
  attribution?: string
}

const requestJson = async <T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, init)
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message || `Request failed: ${response.status}`)
  return response.status === 204 ? (undefined as T) : response.json()
}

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

export const searchCovers = (query: string, category: string, orientation: CoverOrientation, platform: string, signal?: AbortSignal) => {
  const params = new URLSearchParams({ query, category, orientation })
  if (category === 'game' && platform !== 'auto') params.set('platform', platform)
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

export const saveItem = (item: ItemInput) => {
  const form = new FormData()
  for (const key of ['title', 'category', 'date', 'price', 'source', 'description', 'played', 'shareCover'] as const) {
    if (key === 'played' && item.category !== 'game') continue
    if (item[key] !== undefined) form.append(key, String(item[key]))
  }
  for (const key of ['portraitCover', 'landscapeCover'] as const) {
    const cover = item[key]
    if (cover instanceof File) form.append(key, cover)
    else if (cover !== undefined) form.append(`${key}Path`, cover)
  }
  item.galleryFiles?.forEach((file) => form.append('gallery', file))
  return requestJson<TimelineItem>(item.id ? `/api/items/${item.id}` : '/api/items', { method: item.id ? 'PUT' : 'POST', body: form })
}

export const removeItem = (id: string) => requestJson<void>(`/api/items/${id}`, { method: 'DELETE' })
