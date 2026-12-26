import assert from 'node:assert/strict'
import test from 'node:test'
import { createProductSearch } from './productCovers.js'

const json = (body) => Response.json(body)
const limited = () => new Response(null, { status: 429, headers: { 'Retry-After': '60' } })
const file = (width, height, name) => ({
  title: 'File:' + name, imageinfo: [{ width, height, mime: 'image/jpeg', size: 8000, url: 'https://upload.wikimedia.org/' + name }],
})

test('an Openverse 429 leaves the Switch catalogue and Commons available and pauses only Openverse', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  let calls = 0
  const categories = []
  const search = createProductSearch(async (input) => {
    const url = new URL(input)
    if (url.hostname === 'api.openverse.org') { calls++; return limited() }
    if (url.hostname === 'commons.wikimedia.org') {
      categories.push(url.searchParams.get('gcmtitle'))
      return json({ query: { pages: [file(800, 600, 'front.jpg'), file(600, 800, 'box.jpg'), file(800, 800, 'square.jpg')] } })
    }
    if (url.hostname === 'searching.nintendo-europe.com') return json({ response: { docs: [
      { title: 'Nintendo Switch', image_url_h16x9_s: 'https://www.nintendo.com/old.jpg' },
      { title: 'Nintendo Switch 2', image_url_h16x9_s: 'https://www.nintendo.com/2.jpg' },
    ] } })
    throw Error('other provider offline')
  })
  const wide = await search('Switch 2', 'console', 'landscape')
  assert.deepEqual(wide.map((item) => item.url), ['https://www.nintendo.com/2.jpg', 'https://upload.wikimedia.org/front.jpg'])
  assert.deepEqual((await search('Switch OLED', 'console', 'portrait')).map((item) => item.title), ['box'])
  assert.equal(calls, 1)
  now += 61000
  await search('Switch Pro 手柄', 'peripheral', 'portrait')
  assert.equal(calls, 2)
  assert.deepEqual(categories, ['Category:Nintendo Switch 2 Console', 'Category:Nintendo Switch OLED Model', 'Category:Nintendo Switch Pro Controller'])
})

test('Game Pass gets distinct posters and hero artwork when other sources are unavailable', async () => {
  const source = 'https://cms-assets.xboxservices.com/'
  const search = createProductSearch(async (input) => {
    if (new URL(input).hostname !== 'displaycatalog.mp.microsoft.com') return limited()
    const Images = [
      { ImagePurpose: 'UpsellTile', Width: 1920, Height: 1080, Uri: source + 'square' },
      { ImagePurpose: 'Poster', Width: 720, Height: 1080, Uri: source + 'poster' },
      { ImagePurpose: 'SuperHeroArt', Width: 4800, Height: 2700, Uri: source + 'hero' },
    ]
    return json({ Products: [{ LocalizedProperties: [{ ProductTitle: 'Xbox Game Pass Ultimate', Images }] }] })
  })
  assert.deepEqual((await search('XGP', 'subscription', 'portrait')).map((item) => item.url), [source + 'poster'])
  assert.deepEqual((await search('Xbox Game Pass', 'subscription', 'landscape')).map((item) => item.url), [source + 'hero'])
})

test('a rate-limited Store falls back to a PNG logo and retries after the supplied HTTP date', async (t) => {
  let now = Date.UTC(2026, 11, 26)
  t.mock.method(Date, 'now', () => now)
  const logo = 'https://upload.wikimedia.org/logo.svg.png'
  let storeCalls = 0
  const search = createProductSearch(async (input) => {
    const { hostname } = new URL(input)
    if (hostname === 'displaycatalog.mp.microsoft.com') {
      storeCalls++
      return new Response(null, { status: 429, headers: { 'Retry-After': new Date(now + 90000).toUTCString() } })
    }
    if (hostname === 'commons.wikimedia.org') return json({ query: { pages: [{
      title: 'File:Xbox Game Pass.svg',
      imageinfo: [{ width: 900, height: 400, mime: 'image/svg+xml', url: 'https://upload.wikimedia.org/logo.svg', thumburl: logo }],
    }] } })
    throw Error('offline')
  })
  const results = () => search('Xbox Game Pass', 'subscription', 'landscape')
  assert.deepEqual((await results()).map((item) => item.url), [logo])
  now += 61000
  assert.equal((await results())[0].provider, 'Wikimedia Commons')
  assert.equal(storeCalls, 1)
  now += 30000
  await results()
  assert.equal(storeCalls, 2)
})

test('generic peripherals use verified Bing thumbnails when both image APIs fail', async () => {
  const visited = []
  const image = (id) => 'https://ts1.mm.bing.net/th?id=OIP.' + id
  const result = (title, url) => `<a class="iusc" m='${JSON.stringify({ t: title, turl: url })}'><img width="140" height="180"></a>`
  const search = createProductSearch(async (input) => {
    const url = new URL(input)
    if (url.hostname === 'www.bing.com') return new Response(
      result('Arcade Stick', image('ok')) + result('Arcade Stick', image('square')) +
      result('Unrelated', image('other')) + result('Arcade Stick', 'https://example.com/file.jpg'))
    if (url.hostname === 'api.openverse.org') return limited()
    if (url.hostname === 'commons.wikimedia.org') return json({ error: { code: 'search busy' } })
    visited.push(url.href)
    return new Response(`<svg width="300" height="${url.href === image('ok') ? 480 : 300}"></svg>`)
  })
  const covers = await search('Arcade Stick', 'peripheral', 'portrait')
  assert.deepEqual(visited, [image('ok'), image('square')])
  assert.deepEqual(covers.map((item) => item.url), [image('ok')])
})

test('duplicates and wrong orientations are excluded and valid sources share the result limit', async () => {
  const search = createProductSearch(async (input) => {
    const url = new URL(input)
    if (url.hostname === 'commons.wikimedia.org') return json({ query: {
      pages: Array.from({ length: 12 }, (_, i) => file(900, 500, i + '.jpg')),
    } })
    if (url.hostname === 'api.openverse.org') return json({ results: [
      { width: 900, height: 500, url: 'https://upload.wikimedia.org/0.jpg' },
      { width: 900, height: 500, url: 'https://example.com/second.jpg', attribution: 'author' },
      { width: 500, height: 900, url: 'https://example.com/wrong.jpg' },
    ] })
    throw Error('timeout')
  })
  const results = await search('Headphones', 'peripheral', 'landscape')
  assert.equal(results.length, 8)
  assert.equal(new Set(results.map((item) => item.url)).size, 8)
  assert.ok(results.some((item) => item.attribution === 'author'))
  assert.ok(results.every((item) => !item.url.endsWith('wrong.jpg')))
})

test('empty search results and unavailable sources remain distinct', async () => {
  const empty = createProductSearch(async (url) => new URL(url).hostname === 'www.bing.com' ? new Response('') : json({}))
  assert.deepEqual(await empty('rare item', 'custom-category', 'portrait'), [])
  await assert.rejects(createProductSearch(limited)('rare item', 'peripheral', 'portrait'), /unavailable/)
})
