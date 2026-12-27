import { gameAliases } from './gameAliases.js'

export const titleKey = (title) => title.replace(/[™®]/g, '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const aliases = new Map(gameAliases.flatMap((names) => names.map((name) => [titleKey(name), names.slice(0, 2)])))
const edition = /\s*[-–—:]?\s*(?:(?:数字)?(?:豪华|黄金|标准|完全|完整|终极|究极|年度|决定)版|\b(?:digital )?(?:deluxe|gold|standard|complete|ultimate|game of the year) edition)$/i

export const gameSearchTerms = (query) => {
  const name = query.replace(/[™®《》]/g, '').normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  const base = name.replace(edition, '').trim() || name
  // Only discard a platform label if it reveals a known game. Keep titles like Nintendo Switch Sports intact.
  const untagged = base.replace(/(?:^|[\s(【[])(?:(?:Nintendo *)?Switch *2?|NS2?|PS[345]|Xbox|Steam|卡带)(?:$|[\s)】\]])/gi, ' ')
  // Some edition names identify a different game (e.g. Persona 4 Golden).
  return aliases.get(titleKey(name)) || aliases.get(titleKey(base)) || aliases.get(titleKey(untagged))
    || [...new Set([base, name])].filter(Boolean)
}

const searchLocale = async (term, orientation, fetchJson) => {
  const chinese = /\p{Script=Han}/u.test(term) && !/[ぁ-ヿ]/u.test(term)
  const language = chinese ? 'schinese' : 'english'
  const url = new URL('https://api.steampowered.com/IStoreQueryService/SearchSuggestions/v1/')
  url.searchParams.set('input_json', JSON.stringify({
    search_term: term,
    max_results: 10,
    context: { language, country_code: chinese ? 'CN' : 'US' },
    data_request: { include_assets: true },
  }))
  const { response } = await fetchJson(url)
  const covers = []
  const fields = orientation === 'portrait'
    ? [['library_capsule', 'library'], ['hero_capsule', 'store']]
    : [['main_capsule', 'store'], ['header', 'header']]
  for (const { appid, type, name, assets } of response.store_items || []) {
    // Games and software only. Upgrades, demos and DLC can outrank the base game.
    if (![0, 6].includes(type) || !assets?.asset_url_format) continue
    const assetUrl = (file) => 'https://shared.akamai.steamstatic.com/store_item_assets/' + assets.asset_url_format.replace('${FILENAME}', file)
    for (const [field, variant] of fields) {
      const preview = assets[field]
      if (!preview) continue
      // Steam sometimes supplies an English 2x file for a localized preview.
      const large = assets[`${field}_2x`]
      const full = large?.replace('_2x.', '.') === preview ? large : preview
      covers.push({
        id: `steam-${appid}-${field}-${language}`,
        title: name,
        url: assetUrl(full),
        thumbnail: assetUrl(preview),
        provider: 'Steam',
        variant,
      })
    }
  }
  return covers
}

export const searchSteamCovers = async (terms, orientation, fetchJson) => {
  const searches = await Promise.allSettled(terms.map((term) => searchLocale(term, orientation, fetchJson)))
  const covers = searches.flatMap((search) => search.status === 'fulfilled' ? search.value : [])
  const failed = searches.find((search) => search.status === 'rejected')
  if (!covers.length && failed) throw failed.reason
  const keys = terms.map(titleKey)
  const exact = covers.filter((cover) => keys.includes(titleKey(cover.title)))
  const unique = new Map()
  for (const cover of exact.length ? exact : covers) {
    if (!unique.has(cover.url)) unique.set(cover.url, cover)
  }
  return [...unique.values()].slice(0, 8)
}
