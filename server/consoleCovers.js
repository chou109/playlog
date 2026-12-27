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
  // A subtitle may be catalogued with a space instead of a colon. Retry misses, never outages.
  const spaced = term.replace(/[\s:·・—–-]+/g, ' ').trim()
  for (const search of new Set([term, spaced])) {
    url.search = new URLSearchParams({
      action: 'wbsearchentities', search, language: 'zh', uselang: 'en', type: 'item', format: 'json', limit: '3',
    })
    const data = await fetchJson(url, { timeout: 3500 }).catch(() => null)
    if (!data?.search) break
    const game = data.search.find((entry) => entry.label && /video game/i.test(entry.description)
      && titleKey(entry.match?.text || '') === titleKey(term))
    if (game) return game.label
  }
  return term
}

// Keep the edited game near the front without filling the entire list with regional variants.
const byTitle = (items, preferred) => {
  const seen = new Set()
  const picks = [], others = [], more = []
  for (const item of items) {
    const key = titleKey(item.title)
    if (key === preferred && picks.length < 2) picks.push(item)
    else if (!seen.has(key)) others.push(item)
    else more.push(item)
    seen.add(key)
  }
  return [...picks, ...others, ...more]
}

// A series or subtitle may match several games. Only an exact title on the requested platform can auto-fill.
const matchingGames = (games, term, platform, preferred) => {
  const key = titleKey(term)
  const words = term.toLowerCase().match(/\p{L}+|\d+/gu) || []
  const system = platforms[platform]
  const direct = []
  const related = []
  const legacy = []
  for (const game of games) {
    const name = titleKey(game.title)
    const exact = key === name
    if (system && !system.test(game.system)) {
      if (platform === 'switch' && exact && /^(?:New )?(?:Nintendo|Wii|Game Boy)/i.test(game.system)) {
        legacy.push({ ...game, manualOnly: true })
      }
      continue
    }
    if (exact) direct.push(game)
    else if (key.length >= 3 && words.length && words.every((word) =>
      /^\d/.test(word) ? name.match(/\d+/g)?.includes(word) : name.includes(word))) {
      related.push({ ...game, manualOnly: true })
    }
  }
  if (direct.length) return direct
  return related.length ? byTitle(related, preferred) : legacy
}

const searchNintendo = async (term, orientation, fetchJson, preferred) => {
  const url = new URL('https://searching.nintendo-europe.com/en/select')
  url.search = new URLSearchParams({
    q: term, fq: 'type:GAME', wt: 'json', rows: '50',
    fl: 'fs_id,title,system_names_txt,image_url,image_url_h16x9_s,image_url_h2x1_s',
  })
  const { response } = await fetchJson(url, { timeout: 7000 })
  const portrait = orientation === 'portrait'
  const games = []
  for (const item of response.docs) {
    const systems = item.system_names_txt || []
    const system = systems.find((name) => platforms.switch.test(name)) || systems[0]
    const images = portrait ? [item.image_url] : [item.image_url_h16x9_s, item.image_url_h2x1_s]
    const thumbnail = images.find((src) => src?.startsWith('https://www.nintendo.com/'))
    // Digital releases often have a square icon instead of a retail box.
    if (!thumbnail || !item.title || (portrait && !/\/PS_NSwitch/i.test(thumbnail))) continue
    games.push({
      id: `nintendo-${item.fs_id}-${orientation}`, title: item.title, system,
      url: portrait ? thumbnail : thumbnail.replace(/_image500w(?=\.\w+$)/i, ''), thumbnail,
      provider: system, variant: portrait ? 'box' : 'store',
    })
  }
  return matchingGames(games, term, 'switch', preferred)
}

const launchBox = 'https://gamesdb.launchbox-app.com/games/'
const isImage = (url) => url?.startsWith('https://images.launchbox-app.com/')
const variants = {
  portrait: { 'Box - Front': 'box', 'Fanart - Box - Front': 'box', Poster: 'poster', 'Box - Front - Reconstructed': 'reconstructed' },
  landscape: { Banner: 'header', 'Fanart - Background': 'artwork', 'Box - Front': 'box', 'Screenshot - Game Title': 'titleScreen' },
}

const launchBoxGallery = async (game, orientation, fetchText) => {
  const gallery = parse(await fetchText(launchBox + 'images/' + game.slug))
  const provider = ['LaunchBox', game.system].filter(Boolean).join(' · ')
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
      id: 'launchbox-' + link.getAttribute('data-gameimageid'), title: game.title, url, manualOnly: game.manualOnly,
      thumbnail: isImage(preview) ? preview : url, provider, variant, region: title.match(/\(([^()]+)\)$/)?.[1],
    })
  }
  return covers
}

const searchLaunchBox = async (term, orientation, platform, fetchText, preferred) => {
  const query = term.toLowerCase().replace(/[:/\\]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!titleKey(query)) return []
  const results = parse(await fetchText(launchBox + 'results/' + encodeURIComponent(query).replaceAll("'", '%27')))
  const games = []
  for (const item of results.querySelectorAll('a.list-item')) {
    const title = item.querySelector('.cardTitle h3')?.text.trim()
    const slug = item.getAttribute('href')?.match(/^\/games\/details\/(\d+-[a-z0-9-]+)$/i)?.[1]
    if (title && slug) games.push({ title, slug, system: item.querySelector('.cardTitle p')?.text.trim() })
  }
  // A Switch listing may have no box art while the Switch 2 listing has several.
  const selected = matchingGames(games, term, platform, preferred).slice(0, 3)
  const galleries = await Promise.allSettled(selected.map((game) => launchBoxGallery(game, orientation, fetchText)))
  const covers = galleries.flatMap((result) => result.status === 'fulfilled' ? result.value : [])
  const failed = galleries.find((result) => result.status === 'rejected')
  if (!covers.length && failed) throw failed.reason
  const rank = { box: 0, header: 0, poster: 1, artwork: 1, reconstructed: 2, titleScreen: 2 }
  return covers.sort((a, b) => rank[a.variant] - rank[b.variant])
}

export const searchGameCovers = async (query, orientation, platform, { fetchJson, fetchText, searchGrid, preferredTitle }) => {
  const terms = gameSearchTerms(query)
  const [term] = terms
  if (!term || !titleKey(term)) return []
  const preferred = titleKey(gameSearchTerms(preferredTitle || '')[0] || '')
  const target = !platform || platform === 'auto' ? knownPlatforms.get(term) : platform
  if (target === 'steam') return searchSteamCovers(terms, orientation, fetchJson)
  const titles = new Set(terms.map(titleKey))
  const exact = (cover) => !cover.manualOnly && titles.has(titleKey(cover.title))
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
    const sources = [searchLaunchBox(name, orientation, system, fetchText, preferred)]
    if (!target || target === 'switch') sources.unshift(searchNintendo(name, orientation, fetchJson, preferred))
    if (searchGrid && target !== 'launchbox' && (target || name !== term)) sources.push(searchGrid(name, orientation))
    results.push(...await Promise.allSettled(sources))
  }
  const failure = results.find((result) => result.status === 'rejected')
  const groups = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
  const hasExact = groups.some((group) => group.some(exact))
  // Interleave sources so a full gallery cannot push the other providers off the list.
  const unique = new Map()
  const matches = hasExact ? groups.map((group) => group.filter(exact)) : groups
  for (let i = 0; matches.some((group) => group[i]); i++) {
    for (const group of matches) {
      if (group[i] && !unique.has(group[i].url)) unique.set(group[i].url, group[i])
    }
  }
  if (!unique.size && failure) throw failure.reason
  const covers = [...unique.values()]
  return (hasExact ? covers : byTitle(covers, preferred)).slice(0, 8)
}
