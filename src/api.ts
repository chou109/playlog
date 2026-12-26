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
  cover?: string
  gallery?: string[]
  coverPath?: string
  coverFile?: File | null
  galleryFiles?: File[]
}

export type Summary = { total: number; records: number; games: number; unplayed: number }
export type CategoryOption = { id: string; name: string; builtin: boolean }
export type CoverOrientation = 'portrait' | 'landscape'
export type CoverSearchResult = {
  id: string
  title: string
  url: string
  thumbnail: string
  provider: string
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

export const listCategories = () => requestJson<CategoryOption[]>('/api/categories')

export const addCategory = (name: string) => requestJson<CategoryOption>('/api/categories', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name }),
})

export const searchCovers = (query: string, category: string, orientation: CoverOrientation) => {
  const params = new URLSearchParams({ query, category, orientation })
  return requestJson<CoverSearchResult[]>(`/api/cover-search?${params}`)
}

export const importCover = (url: string) => requestJson<{ path: string }>('/api/cover-import', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url }),
})

export const saveItem = (item: ItemInput) => {
  const form = new FormData()
  Object.entries(item).forEach(([key, value]) => {
    if (key === 'played' && item.category !== 'game') return
    if (['id', 'cover', 'gallery', 'coverPath', 'coverFile', 'galleryFiles'].includes(key) || value === undefined || value === null) return
    form.append(key, String(value))
  })
  if (item.coverPath) form.append('coverPath', item.coverPath)
  if (item.coverFile) form.append('cover', item.coverFile)
  item.galleryFiles?.forEach((file) => form.append('gallery', file))
  return requestJson<TimelineItem>(item.id ? `/api/items/${item.id}` : '/api/items', { method: item.id ? 'PUT' : 'POST', body: form })
}

export const removeItem = (id: string) => requestJson<void>(`/api/items/${id}`, { method: 'DELETE' })
