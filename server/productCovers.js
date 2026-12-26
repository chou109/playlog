import { imageSize } from 'image-size'
import { parse } from 'node-html-parser'
import { titleKey } from './gameCovers.js'

const aliases = [
  ['Nintendo Switch 2', 'Switch 2', 'NS2', '任天堂 Switch 2'],
  ['Nintendo Switch OLED', 'Nintendo Switch OLED Model', 'Switch OLED', 'NS OLED', 'Switch OLED 版', '任天堂 Switch OLED'],
  ['Nintendo Switch Pro Controller', 'Switch Pro Controller', 'Switch Pro 手柄', 'NS Pro 手柄', '任天堂 Pro 手柄'],
  ['Nintendo Switch 2 Pro Controller', 'Switch 2 Pro Controller', 'Switch 2 Pro 手柄', 'NS2 Pro 手柄'],
  ['Xbox Game Pass', 'Game Pass', 'XGP'],
  ['Xbox Game Pass Ultimate', 'XGPU', 'Game Pass Ultimate'],
  ['Xbox Game Pass Premium', 'Game Pass Premium'],
  ['Xbox Game Pass Essential', 'Game Pass Essential'],
  ['PC Game Pass', 'PC GamePass'],
  ['Xbox Wireless Controller', 'Xbox 手柄', 'Xbox 无线手柄'],
  ['DualSense', 'PS5 手柄', 'DualSense 手柄'],
  ['PlayStation 5', 'PS5'],
]
const names = new Map(aliases.flatMap((group) => group.map((name) => [titleKey(name), group[0]])))
const gamePassIds = new Map([
  ['Xbox Game Pass Ultimate', 'CFQ7TTC0KHS0'], ['Xbox Game Pass Premium', 'CFQ7TTC0P85B'],
  ['Xbox Game Pass Essential', 'CFQ7TTC0K5DJ'], ['PC Game Pass', 'CFQ7TTC0KGQ8'],
])
const matches = (orientation, width, height) => width > 0 && height > 0 &&
  (orientation === 'portrait' ? width < height : width > height)
const cover = (provider, title, url, thumbnail = url) => ({ id: provider + '-' + url, title, provider, url, thumbnail })

async function openverse(term, category, orientation, request) {
  const hints = { console: 'game console', peripheral: 'gaming peripheral', subscription: 'subscription service' }
  const url = new URL('https://api.openverse.org/v1/images/')
  url.search = new URLSearchParams({ q: term, aspect_ratio: orientation === 'portrait' ? 'tall' : 'wide', page_size: '12' })
  let data = await (await request(url)).json()
  if (!data.results?.length && hints[category]) {
    url.searchParams.set('q', term + ' ' + hints[category])
    data = await (await request(url)).json()
  }
  return (data.results || []).filter((item) => item.url && !(item.filesize > 10 * 1024 * 1024) &&
    matches(orientation, item.width, item.height))
    .map((item) => ({
      ...cover('Openverse · ' + (item.source || item.provider || 'image'), item.title || term, item.url, item.thumbnail || item.url),
      attribution: item.attribution || '',
    }))
}

async function commons(term, orientation, request) {
  const categories = {
    'Nintendo Switch 2': orientation === 'landscape' ? 'Nintendo Switch 2 Console' : 'Nintendo Switch 2',
    'Nintendo Switch OLED': 'Nintendo Switch OLED Model',
    'Nintendo Switch Pro Controller': 'Nintendo Switch Pro Controller',
    'Xbox Game Pass': 'Xbox Game Pass logos',
  }
  const category = categories[term]
  const url = new URL('https://commons.wikimedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '800',
    ...(category
      ? { generator: 'categorymembers', gcmtitle: 'Category:' + category, gcmtype: 'file', gcmlimit: '45' }
      : { generator: 'search', gsrnamespace: '6', gsrsearch: term, gsrlimit: '20' }),
  })
  const data = await (await request(url)).json()
  if (data.error) throw new Error(data.error.code)
  const results = []
  for (const page of data.query?.pages || []) {
    const file = page.imageinfo?.[0]
    if (!file || !matches(orientation, file.width, file.height) || file.width > file.height * 3) continue
    if (/videoplayback|availability by country|distribution map/i.test(page.title)) continue
    const logo = file.mime === 'image/svg+xml' && /\.png(?:\?|$)/i.test(file.thumburl)
    if (!logo && !/^image\/(jpeg|png|webp)$/.test(file.mime)) continue
    const full = !logo && file.size <= 10 * 1024 * 1024 ? file.url : file.thumburl
    if (!full) continue
    results.push(cover('Wikimedia Commons', page.title.replace(/^File:|\.\w+$/g, ''), full, file.thumburl || full))
  }
  return results
}

async function nintendo(term, request) {
  const url = new URL('https://searching.nintendo-europe.com/en/select')
  url.search = new URLSearchParams({ q: term, fq: 'type:STANDARD', wt: 'json', rows: '20' })
  const { response } = await (await request(url)).json()
  const product = response.docs.find((item) => titleKey(item.title).replace(/oledmodel$/, 'oled') === titleKey(term))
  const image = product?.image_url_h16x9_s || product?.image_url_h2x1_s
  return image?.startsWith('https://www.nintendo.com/') ? [cover('Nintendo', product.title, image)] : []
}

async function gamePass(term, orientation, request) {
  const ids = gamePassIds.get(term) || [...gamePassIds.values()].join(',')
  const url = new URL('https://displaycatalog.mp.microsoft.com/v7.0/products')
  url.search = new URLSearchParams({ bigIds: ids, market: 'US', languages: 'en-US' })
  const data = await (await request(url)).json()
  // The catalogue lists the Premium poster's dimensions backwards and labels some square tiles as wide.
  const purpose = orientation === 'portrait' ? 'Poster' : 'SuperHeroArt'
  return (data.Products || []).flatMap((entry) => {
    const product = entry.LocalizedProperties?.[0]
    return (product?.Images || []).filter((img) => img.ImagePurpose === purpose &&
      /^https:\/\/(cms-assets\.xboxservices\.com|img-prod-cms-rt-microsoft-com\.akamaized\.net)\//.test(img.Uri))
      .map((img) => cover('Microsoft Store', product.ProductTitle, img.Uri))
  })
}

async function bing(term, orientation, request) {
  const url = new URL('https://www.bing.com/images/search')
  url.search = new URLSearchParams({ q: term, adlt: 'strict' })
  const page = parse(await (await request(url)).text())
  const key = titleKey(term).replace(/^nintendoswitch/, 'switch')
  const previews = new Map()
  for (const link of page.querySelectorAll('a.iusc[m]')) {
    const img = link.querySelector('img')
    if (!matches(orientation, Number(img?.getAttribute('width')), Number(img?.getAttribute('height')))) continue
    let item
    try { item = JSON.parse(link.getAttribute('m')) } catch { continue }
    if (!item?.t || !titleKey(item.t).includes(key)) continue
    // Only use Bing-hosted images. Third-party result URLs can point anywhere.
    if (!/^https:\/\/tse?\d+\.mm\.bing\.net\/th\?id=OIP\./.test(item.turl)) continue
    previews.set(item.turl, item.t)
    if (previews.size === 4) break
  }
  // The search grid crops thumbnails, so check the actual file before offering it.
  const images = await Promise.allSettled([...previews].map(async ([src, title]) => {
    const response = await request(src)
    const { width, height } = imageSize(new Uint8Array(await response.arrayBuffer()))
    if (matches(orientation, width, height)) return cover('Bing Images', title, src)
  }))
  return images.flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : [])
}

export function createProductSearch(fetchCover) {
  const retryAt = new Map()
  const request = async (url) => {
    const { hostname } = new URL(url)
    if (retryAt.get(hostname) > Date.now()) throw new Error('Image source rate limited')
    const response = await fetchCover(url, { timeout: 5000 })
    if (response.status === 429) {
      const retry = response.headers.get('retry-after')
      const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry)
      retryAt.set(hostname, until || Date.now() + 60000)
    }
    if (!response.ok) throw new Error('Image source returned ' + response.status)
    return response
  }

  return async (query, category, orientation) => {
    const term = names.get(titleKey(query)) || query
    const sources = []
    if (/^Nintendo Switch/.test(term) && orientation === 'landscape') sources.push(nintendo(term, request))
    if (term === 'Xbox Game Pass' || gamePassIds.has(term)) sources.push(gamePass(term, orientation, request))
    sources.push(commons(term, orientation, request), openverse(term, category, orientation, request), bing(term, orientation, request))
    const results = await Promise.allSettled(sources)
    const groups = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
    if (!groups.length) throw new Error('Image sources unavailable')
    const unique = new Map()
    for (let i = 0; unique.size < 8 && groups.some((group) => group[i]); i++) {
      for (const group of groups) {
        if (group[i] && !unique.has(group[i].url)) unique.set(group[i].url, group[i])
      }
    }
    return [...unique.values()].slice(0, 8)
  }
}
