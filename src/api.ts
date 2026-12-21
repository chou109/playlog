import type { Category, TimelineItem } from './data/seed'

export type ItemInput = {
  id?: string
  date: string
  title: string
  category: Category
  price: number
  played: boolean
  source: string
  description: string
  cover?: string
  gallery?: string[]
  coverFile?: File | null
  galleryFiles?: File[]
}

export type Summary = { total: number; records: number; games: number; unplayed: number }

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

export const saveItem = (item: ItemInput) => {
  const form = new FormData()
  Object.entries(item).forEach(([key, value]) => {
    if (['id', 'cover', 'gallery', 'coverFile', 'galleryFiles'].includes(key) || value === undefined || value === null) return
    form.append(key, String(value))
  })
  if (item.coverFile) form.append('cover', item.coverFile)
  item.galleryFiles?.forEach((file) => form.append('gallery', file))
  return requestJson<TimelineItem>(item.id ? `/api/items/${item.id}` : '/api/items', { method: item.id ? 'PUT' : 'POST', body: form })
}

export const removeItem = (id: string) => requestJson<void>(`/api/items/${id}`, { method: 'DELETE' })
