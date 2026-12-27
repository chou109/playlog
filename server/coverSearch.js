import { searchGameCovers } from './consoleCovers.js'
import { createProductSearch } from './productCovers.js'
import { EnvHttpProxyAgent, fetch } from 'undici'

const coverDispatcher = new EnvHttpProxyAgent()
const fetchCover = (url, { headers, timeout = 12000 } = {}) => fetch(url, {
  dispatcher: coverDispatcher,
  headers: { 'User-Agent': 'Playlog/1.0 (personal library)', ...headers },
  signal: AbortSignal.timeout(timeout),
})
const fetchJson = async (url, options = {}) => {
  const response = await fetchCover(url, options)
  if (!response.ok) throw new Error(`Remote service returned ${response.status}`)
  return response.json()
}
const fetchText = async (url) => {
  const response = await fetchCover(url, { timeout: 7000 })
  if (!response.ok) throw new Error(`Remote service returned ${response.status}`)
  return response.text()
}

const searchProductCovers = createProductSearch(fetchCover)

const searchSteamGridDb = async (query, orientation) => {
  const apiKey = process.env.STEAMGRIDDB_API_KEY
  const searchUrl = `https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(query)}`
  const searchResult = await fetchJson(searchUrl, { headers: { Authorization: `Bearer ${apiKey}` } })
  const game = searchResult.data?.[0]
  if (!game) return []
  const gridsUrl = new URL(`https://www.steamgriddb.com/api/v2/grids/game/${game.id}`)
  gridsUrl.searchParams.set('types', 'static')
  gridsUrl.searchParams.set('dimensions', orientation === 'portrait' ? '600x900,342x482' : '920x430,460x215')
  gridsUrl.searchParams.set('limit', '8')
  const grids = await fetchJson(gridsUrl, { headers: { Authorization: `Bearer ${apiKey}` } })
  return (grids.data || []).map((grid) => ({
    id: `sgdb-${grid.id}`,
    title: game.name,
    url: grid.url,
    thumbnail: grid.thumb || grid.url,
    provider: 'SteamGridDB',
  }))
}

export function searchCovers(query, category, orientation, platform = 'auto', preferredTitle) {
  if (!query) return []
  if (category !== 'game') return searchProductCovers(query, category, orientation)
  return searchGameCovers(query, orientation, platform, {
    fetchJson, fetchText, preferredTitle, searchGrid: process.env.STEAMGRIDDB_API_KEY ? searchSteamGridDb : undefined,
  })
}
