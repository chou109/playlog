import assert from 'node:assert/strict'
import test from 'node:test'
import { gameSearchTerms, searchSteamCovers } from './gameCovers.js'

const item = {
  appid: 4115450, type: 0, name: 'Phantom Blade Zero',
  assets: {
    asset_url_format: 'steam/apps/4115450/${FILENAME}?t=123',
    library_capsule: 'abc/library_capsule.jpg', library_capsule_2x: 'abc/library_capsule_2x.jpg',
    main_capsule: 'def/capsule_616x353.jpg',
  },
}

test('Chinese and English titles use the correct Steam locale and exclude edition upgrades', async () => {
  const requests = []
  const results = await searchSteamCovers(gameSearchTerms('《影之刃零》 豪华版'), 'portrait', async (url) => {
    const { search_term, context, data_request } = JSON.parse(url.searchParams.get('input_json'))
    requests.push([search_term, context.language, context.country_code, data_request.include_assets])
    return { response: { store_items: [{ ...item, type: 4, name: 'Deluxe Edition Upgrade' }, item] } }
  })
  assert.deepEqual(requests, [
    ['Phantom Blade Zero', 'english', 'US', true],
    ['影之刃零', 'schinese', 'CN', true],
  ])
  assert.equal(results.length, 1)
  assert.equal(results[0].title, item.name)
  assert.match(results[0].url, /\/4115450\/abc\/library_capsule_2x\.jpg\?t=123$/)
  assert.match(results[0].thumbnail, /\/abc\/library_capsule\.jpg\?t=123$/)
})

test('punctuation, edition labels and aliases preserve sequels and distinct releases', () => {
  for (const term of ['刺客信条：影', '刺客信条 影', '刺客信条影', 'Assassin’s Creed Shadows Deluxe Edition']) {
    assert.equal(gameSearchTerms(term)[0], "Assassin's Creed Shadows")
  }
  assert.equal(gameSearchTerms('看门狗２黄金版')[0], 'Watch Dogs 2')
  assert.equal(gameSearchTerms('女神异闻录4 黄金版')[0], 'Persona 4 Golden')
  assert.equal(gameSearchTerms('P5R')[0], 'Persona 5 Royal')
  assert.deepEqual(gameSearchTerms('Phantom Blade Zero'), ['Phantom Blade Zero', '影之刃零'])
  assert.equal(gameSearchTerms('陌生游戏 2 重制版')[0], '陌生游戏 2 重制版')
  assert.equal(gameSearchTerms('New Game 3 - Deluxe Edition')[0], 'New Game 3')
})

test('one failed locale still allows a landscape result from the other', async () => {
  const results = await searchSteamCovers(['Phantom Blade Zero', '影之刃零'], 'landscape', async (url) => {
    if (JSON.parse(url.searchParams.get('input_json')).context.language === 'english') throw Error('offline')
    return { response: { store_items: [{ ...item, assets: {} }, item] } }
  })
  assert.equal(results.length, 1)
  assert.match(results[0].url, /\/def\/capsule_616x353\.jpg\?t=123$/)
})

test('exact localized artwork excludes unrelated games and repeated URLs', async () => {
  const results = await searchSteamCovers(gameSearchTerms('刺客信条：影'), 'portrait', async (url) => {
    const { context } = JSON.parse(url.searchParams.get('input_json'))
    const zh = context.language === 'schinese'
    const game = {
      ...item, appid: 3159330, name: zh ? '刺客信条：影' : 'Assassin’s Creed Shadows',
      assets: {
        asset_url_format: 'steam/apps/3159330/${FILENAME}',
        library_capsule: zh ? 'library_schinese.jpg' : 'library.jpg',
        hero_capsule: 'hero.jpg',
      },
    }
    return { response: { store_items: [item, game] } }
  })
  assert.deepEqual(results.map((cover) => cover.variant), ['library', 'store', 'library'])
  assert.deepEqual(results.map((cover) => cover.title), ['Assassin’s Creed Shadows', 'Assassin’s Creed Shadows', '刺客信条：影'])
  assert.equal(new Set(results.map((cover) => cover.id)).size, results.length)
})

test('partial titles still offer a choice across matching games', async () => {
  const second = { ...item, appid: 2, name: 'Phantom Quest', assets: { ...item.assets, asset_url_format: 'steam/apps/2/${FILENAME}' } }
  const results = await searchSteamCovers(['Phantom'], 'portrait', async () => ({ response: { store_items: [item, second] } }))
  assert.deepEqual(results.map((cover) => cover.title), [item.name, second.name])
})

test('landscape search offers store artwork and a banner, never a portrait image', async () => {
  const game = { ...item, assets: { ...item.assets, header: 'header.jpg' } }
  const results = await searchSteamCovers([item.name], 'landscape', async () => ({ response: { store_items: [game] } }))
  assert.deepEqual(results.map((cover) => cover.variant), ['store', 'header'])
  assert.match(results[1].url, /\/header\.jpg\?t=123$/)
})

test('a localized selection never imports the English fallback instead', async () => {
  const assets = { ...item.assets, library_capsule: 'cn/library_capsule_schinese.jpg' }
  const [cover] = await searchSteamCovers(['影之刃零'], 'portrait', async () => ({ response: { store_items: [{ ...item, assets }] } }))
  assert.equal(cover.url, cover.thumbnail)
  assert.match(cover.url, /_schinese\.jpg/)
})

test('empty results and unavailable Steam are distinct', async () => {
  const search = (request) => searchSteamCovers(['Unknown'], 'portrait', request)
  assert.deepEqual(await search(async () => ({ response: {} })), [])
  await assert.rejects(search(async () => { throw Error('offline') }), /offline/)
})
