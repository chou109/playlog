import { parse } from 'node-html-parser'
import { consoleAliases } from './gameAliases.js'
import { gameSearchTerms, searchSteamCovers, titleKey } from './gameCovers.js'

const platforms = { switch: /^Nintendo Switch/i, playstation: /^Sony PlayStation/i, xbox: /^Microsoft Xbox/i }
const knownPlatforms = new Map(Object.entries(consoleAliases).flatMap(([platform, games]) =>
  games.map(([name]) => [name, platform])))

// Look up unfamiliar Chinese names only after local aliases and any Steam match.
const consoleTitle = async (term, fetchJson) => {
  if (!/\p{Script=Han}/u.test(term) || /[ぁ-ヿ]/u.test(term)) return term
  const url = new URL('https://www.wikidata.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'wbsearchentities', search: term, language: 'zh', uselang: 'en', type: 'item', format: 'json', limit: '3',
  })
  const data = await fetchJson(url, { timeout: 3500 }).catch(() => null)
  const game = data?.search?.find((entry) => entry.label && /video game/i.test(entry.description)
    && titleKey(entry.match?.text || '') === titleKey(term))
  return game?.label || term
}

const searchNintendo = async (term, orientation, fetchJson) => {
  const url = new URL('https://searching.nintendo-europe.com/en/select')
  url.search = new URLSearchParams({ q: term, fq: 'type:GAME', wt: 'json', rows: '8' })
  const { response } = await fetchJson(url, { timeout: 7000 })
  const game = response.docs.find((item) =>
    item.system_names_txt?.some((name) => platforms.switch.test(name)) && titleKey(item.title) === titleKey(term))
  const portrait = orientation === 'portrait'
  const image = portrait ? game?.image_url : game?.image_url_h2x1_s
  if (!image?.startsWith('https://www.nintendo.com/')) return []
  // Some digital releases supply a square icon instead of the retail box.
  if (portrait && !/\/PS_NSwitch/i.test(image)) return []
  return [{
    id: `nintendo-${game.fs_id}-${orientation}`, title: game.title, url: image, thumbnail: image,
    provider: 'Nintendo', variant: portrait ? 'box' : 'store',
  }]
}

const launchBox = 'https://gamesdb.launchbox-app.com/games/'
const isImage = (url) => url?.startsWith('https://images.launchbox-app.com/')
const variants = {
  portrait: { 'Box - Front': 'box', 'Fanart - Box - Front': 'box', Poster: 'poster' },
  landscape: { Banner: 'header', 'Fanart - Background': 'artwork' },
}

const searchLaunchBox = async (term, orientation, platform, fetchText) => {
  const query = term.toLowerCase().replace(/[:/\\]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!titleKey(query)) return []
  const results = parse(await fetchText(launchBox + 'results/' + encodeURIComponent(query).replaceAll("'", '%27')))
  const system = platforms[platform]
  const match = results.querySelectorAll('a.list-item').find((item) => {
    const name = item.querySelector('.cardTitle h3')?.text.trim()
    return name && titleKey(name) === titleKey(term) && (!system || system.test(item.querySelector('.cardTitle p')?.text.trim()))
  })
  const slug = match?.getAttribute('href')?.match(/^\/games\/details\/(\d+-[a-z0-9-]+)$/i)?.[1]
  if (!slug) return []
  const gallery = parse(await fetchText(launchBox + 'images/' + slug))
  const provider = ['LaunchBox', match.querySelector('.cardTitle p')?.text.trim()].filter(Boolean).join(' · ')
  const covers = []
  for (const link of gallery.querySelectorAll('a[data-gameimageid][data-title]')) {
    const title = link.getAttribute('data-title')
    const variant = Object.entries(variants[orientation]).find(([kind]) => title.includes(` - ${kind} Image`))?.[1]
    if (!variant) continue
    const info = link.getAttribute('data-footer') || ''
    const [, width, height] = info.match(/^(\d+)\s*x\s*(\d+)/i) || []
    if (!width || width === height || (Number(width) > Number(height)) !== (orientation === 'landscape')) continue
    if (Number(info.match(/([\d.]+) MB/i)?.[1]) > 10) continue
    const url = link.getAttribute('href')
    const preview = link.querySelector('img.imageCard')?.getAttribute('src')
    if (!isImage(url)) continue
    covers.push({
      id: 'launchbox-' + link.getAttribute('data-gameimageid'), title: term, url,
      thumbnail: isImage(preview) ? preview : url, provider, variant, region: title.match(/\(([^()]+)\)$/)?.[1],
    })
  }
  // Prefer art with a title over backgrounds, and physical boxes over posters.
  const rank = (cover) => Number(['artwork', 'poster'].includes(cover.variant))
  return covers.sort((a, b) => rank(a) - rank(b))
}

export const searchGameCovers = async (query, orientation, platform, { fetchJson, fetchText, searchGrid }) => {
  const terms = gameSearchTerms(query)
  const [term] = terms
  if (!term) return []
  const target = !platform || platform === 'auto' ? knownPlatforms.get(term) : platform
  if (target === 'steam') return searchSteamCovers(terms, orientation, fetchJson)
  const titles = new Set(terms.map(titleKey))
  const exact = (cover) => titles.has(titleKey(cover.title))
  const results = []
  if (!target) {
    const sources = [searchSteamCovers(terms, orientation, fetchJson)]
    if (searchGrid) sources.push(searchGrid(term, orientation))
    results.push(...await Promise.allSettled(sources))
  }
  if (!results.some((result) => result.status === 'fulfilled' && result.value.some(exact))) {
    const name = await consoleTitle(term, fetchJson)
    titles.add(titleKey(name))
    const system = target === 'launchbox' ? knownPlatforms.get(name) : target
    const sources = [searchLaunchBox(name, orientation, system, fetchText)]
    if (!target || target === 'switch') sources.unshift(searchNintendo(name, orientation, fetchJson))
    if (searchGrid && target !== 'launchbox' && (target || name !== term)) sources.push(searchGrid(name, orientation))
    results.push(...await Promise.allSettled(sources))
  }
  const failure = results.find((result) => result.status === 'rejected')
  const groups = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
  const hasExact = groups.some((group) => group.some(exact))
  // Interleave sources so a full gallery cannot push the other providers off the list.
  const unique = new Map()
  const matches = hasExact ? groups.map((group) => group.filter(exact)) : groups
  for (let i = 0; unique.size < 8 && matches.some((group) => group[i]); i++) {
    for (const group of matches) {
      if (group[i]) unique.set(group[i].url, group[i])
    }
  }
  if (!unique.size && failure) throw failure.reason
  return [...unique.values()].slice(0, 8)
}
