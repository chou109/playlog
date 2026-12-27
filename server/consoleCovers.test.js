import assert from 'node:assert/strict'
import test from 'node:test'
import { gameSearchTerms } from './gameCovers.js'
import { searchGameCovers } from './consoleCovers.js'

const title = "Luigi's Mansion 3"
const nintendo = {
  title, system_names_txt: ['Nintendo Switch'], fs_id: 1437312,
  image_url: 'https://www.nintendo.com/eu/PS_NSwitch_Luigi.jpg',
  image_url_h2x1_s: 'https://www.nintendo.com/eu/H2x1_NSwitch_Luigi.jpg',
}
const fetchJson = async (url) => {
  assert.equal(url.hostname, 'searching.nintendo-europe.com')
  assert.equal(url.searchParams.get('q'), title)
  return { response: { docs: [{ ...nintendo, title: 'Luigi’s Mansion 2 HD', fs_id: 2 }, nintendo] } }
}
const card = (id, name, platform) => `<a class="list-item" href="/games/details/${id}-sample">
  <div class="cardTitle"><h3>${name}</h3><p>${platform}</p></div></a>`
const art = (id, kind, size, host = 'images.launchbox-app.com') =>
  `<a data-gameimageid="${id}" data-title="Game - ${kind} Image (Japan)" data-footer="${size}</br><a>Edit</a>"
    href="https://${host}/${id}.jpg"><img class="imageCard" src="https://${host}/small-${id}.jpg"></a>`
const fetchText = async (url) => {
  if (url.includes('/results/')) {
    assert.match(url, /\/results\/luigi%27s%20mansion%203$/)
    return card(1, title, 'Nintendo Wii U') + card(2, title + ' Local Multiplayer', 'Nintendo Switch')
      + card(3, 'Luigi&#x27;s Mansion 3', 'Nintendo Switch')
  }
  assert.equal(url, 'https://gamesdb.launchbox-app.com/games/images/3-sample')
  return art(1, 'Box - Back', '800 x 1200 JPEG') + art(2, 'Screenshot - Gameplay', '1920 x 1080 JPEG')
    + art(3, 'Box - Front', '800 x 1200 JPEG, 2.1 MB') + art(4, 'Box - Front', '800 x 800 PNG')
    + art(5, 'Fanart - Background', '1920 x 1080 JPEG') + art(6, 'Banner', '920 x 430 JPEG')
    + art(7, 'Box - Front', '800 x 1200 PNG, 11 MB') + art(8, 'Banner', '900 x 400 PNG', 'other.example')
}

test('Switch names resolve to their original titles without losing the sequel number', () => {
  for (const name of ['路易吉鬼屋3', '路易吉洋樓３', 'Luigi’s Mansion 3']) assert.equal(gameSearchTerms(name)[0], title)
  assert.equal(gameSearchTerms('塞尔达传说：旷野之息')[0], 'The Legend of Zelda: Breath of the Wild')
  assert.equal(gameSearchTerms('王国之泪')[0], 'The Legend of Zelda: Tears of the Kingdom')
  assert.equal(gameSearchTerms('超级马里奥：奥德赛')[0], 'Super Mario Odyssey')
  assert.equal(gameSearchTerms('圣兽之王')[0], 'Unicorn Overlord')
})

test('Switch uses both sources, chooses the right game and separates real boxes from wide art', async () => {
  const search = (orientation) => searchGameCovers('路易吉鬼屋3', orientation, 'auto', { fetchJson, fetchText })
  const wide = await search('landscape')
  assert.deepEqual(wide.map((cover) => cover.id), ['nintendo-1437312-landscape', 'launchbox-6', 'launchbox-5'])
  assert.equal(wide[0].url, nintendo.image_url_h2x1_s)
  const tall = await search('portrait')
  assert.deepEqual(tall.map((cover) => cover.id), ['nintendo-1437312-portrait', 'launchbox-3'])
  assert.equal(tall[1].region, 'Japan')
  assert.match(tall[1].thumbnail, /small-3\.jpg$/)
})

test('a square store icon is never offered as a portrait, and one offline service does not hide the other', async () => {
  const offline = async () => { throw Error('offline') }
  const square = async () => ({ response: { docs: [{ ...nintendo, image_url: 'https://www.nintendo.com/1x1_Luigi.jpg' }] } })
  const search = (json, text) => searchGameCovers(title, 'portrait', 'switch', { fetchJson: json, fetchText: text })
  assert.deepEqual((await search(square, fetchText)).map((cover) => cover.id), ['launchbox-3'])
  assert.deepEqual((await search(offline, fetchText)).map((cover) => cover.id), ['launchbox-3'])
  assert.deepEqual((await search(fetchJson, offline)).map((cover) => cover.id), ['nintendo-1437312-portrait'])
  await assert.rejects(search(offline, offline), /offline/)
})

test('a community search works without keys, and extra sources cannot crowd out Nintendo or LaunchBox', async () => {
  const community = await searchGameCovers(title, 'landscape', 'launchbox', { fetchText })
  assert.deepEqual(community.map((cover) => cover.id), ['launchbox-6', 'launchbox-5'])
  const searchGrid = async () => Array.from({ length: 8 }, (_, i) => ({ title, id: 'grid-' + i, url: 'https://grid.example/' + i }))
  const mixed = await searchGameCovers(title, 'landscape', 'switch', { fetchText, fetchJson, searchGrid })
  assert.equal(mixed.length, 8)
  assert.deepEqual(mixed.slice(0, 3).map((cover) => cover.id), ['nintendo-1437312-landscape', 'launchbox-6', 'grid-0'])
})

test('unknown games fall back from Steam, and console filters skip unrelated platforms', async () => {
  const fetchJson = async (url) => url.hostname === 'api.steampowered.com' ? { response: {} } : { response: { docs: [] } }
  const fetchText = async (url) => url.includes('/results/')
    ? card(1, 'Example', 'Windows') + card(2, 'Example', 'Sony Playstation 5') + card(3, 'Example', 'Microsoft Xbox One')
    : art(url.match(/(\d+)-sample$/)[1], 'Banner', '900 x 430 JPEG')
  const search = (platform) => searchGameCovers('Example', 'landscape', platform, { fetchText, fetchJson })
  assert.deepEqual(await search('steam'), [])
  assert.equal((await search('auto'))[0].id, 'launchbox-1')
  assert.equal((await search('playstation'))[0].id, 'launchbox-2')
  assert.equal((await search('xbox'))[0].id, 'launchbox-3')
  assert.deepEqual(await search('switch'), [])
})

test('Chinese titles outside the alias list require an exact game match before using an English label', async () => {
  const query = '密特罗德 生存恐惧'
  const lookup = async (url) => {
    assert.equal(url.hostname, 'www.wikidata.org')
    assert.equal(url.searchParams.get('search'), query)
    return { search: [
      { label: 'Wrong type', description: 'film', match: { text: query } },
      { label: 'Different game', description: 'video game', match: { text: query + '2' } },
      { label: 'Metroid Dread', description: '2021 video game', match: { text: query } },
    ] }
  }
  const search = async (fetchJson) => {
    const requests = []
    await searchGameCovers(query, 'portrait', 'launchbox', {
      fetchJson, fetchText: async (url) => { requests.push(decodeURIComponent(url)); return '' },
    })
    return requests[0].split('/').pop()
  }
  assert.equal(await search(lookup), 'metroid dread')
  assert.equal(await search(async () => { throw Error('offline') }), query)
})

const ocarina = 'The Legend of Zelda: Ocarina of Time'
const wideImage = 'https://www.nintendo.com/eu/16x9_PDP_NSwitch2_Ocarina_image500w.jpg'
const remake = { title: ocarina, system_names_txt: ['Nintendo Switch 2'], fs_id: 3115664, image_url_h16x9_s: wideImage }
const original = { ...remake, system_names_txt: ['Nintendo 64'], fs_id: 269536, image_url_h16x9_s: 'https://www.nintendo.com/old.jpg' }
const other = { ...nintendo, title: 'The Legend of Zelda: Tears of the Kingdom', fs_id: 1576884 }

test('Ocarina aliases resolve to the Switch 2 game and use its 16:9 art even without a 2:1 image', async () => {
  for (const query of ['塞尔达传说 时之笛', '《塞尔达传说：时之笛》', '薩爾達傳說 時之笛', '时之笛', 'OOT', 'zelda oot',
    'ocarina of time', 'Zelda: Ocarina of Time', '时之笛（Switch 2）', 'NS2 时之笛', '塞爾達傳說 時之笛', '時のオカリナ']) {
    assert.equal(gameSearchTerms(query)[0], ocarina, query)
  }
  assert.notEqual(gameSearchTerms('时之笛 3D')[0], ocarina)
  const providers = {
    fetchJson: async (url) => {
      assert.equal(url.hostname, 'searching.nintendo-europe.com')
      assert.equal(url.searchParams.get('q'), ocarina)
      return { response: { docs: [original, { ...remake, title: ocarina + ' 3D' }, remake, other] } }
    },
    fetchText: async () => '',
  }
  for (const [name, platform] of [['塞尔达传说 时之笛', 'switch'], ['ocarina of time', 'auto']]) {
    const result = await searchGameCovers(name, 'landscape', platform, providers)
    assert.deepEqual(result.map((c) => c.id), ['nintendo-3115664-landscape'])
    assert.equal(result[0].thumbnail, wideImage)
    assert.equal(result[0].url, wideImage.replace('_image500w', ''))
    assert.match(result[0].provider, /Switch 2/)
    assert.ok(!result[0].manualOnly)
  }
  assert.deepEqual(await searchGameCovers('OOT', 'portrait', 'switch', providers), [])
})

test('series searches look beyond the first 8 documents, prefer the edited title and retain other games', async () => {
  const providers = {
    preferredTitle: '塞尔达传说 时之笛',
    fetchJson: async (url) => {
      assert.equal(url.searchParams.get('q').toLowerCase(), 'zelda')
      const docs = [...Array(12).fill(nintendo), original, other, remake]
      return { response: { docs: docs.slice(0, Number(url.searchParams.get('rows'))) } }
    },
    fetchText: async () => '',
  }
  for (const name of ['zelda', '塞尔达', '薩爾達傳說']) {
    const result = await searchGameCovers(name, 'landscape', 'switch', providers)
    assert.deepEqual(result.map((c) => c.title), [ocarina, other.title])
    assert.ok(result.every((c) => c.manualOnly))
  }
  const unrelated = await searchGameCovers('Luigi’s Mansion 3', 'landscape', 'switch', {
    ...providers, fetchJson: async () => ({ response: { docs: [remake, nintendo] } }),
  })
  assert.deepEqual(unrelated.map((c) => c.title), [title])
})

test('parallel Switch galleries keep distinct versions, skip incorrect layouts and tolerate a failed gallery', async () => {
  const providers = {
    fetchJson: async () => ({ response: { docs: [] } }),
    fetchText: async (url) => {
      if (url.includes('/results/')) return card(1, ocarina, 'Nintendo Wii') + card(2, ocarina, 'Nintendo Switch')
        + card(3, ocarina, 'Nintendo Switch 2') + card(4, ocarina + ' 3D', 'Nintendo 3DS')
      if (url.endsWith('/2-sample')) return art(20, 'Box - Front - Reconstructed', '415 x 678 PNG')
        + art(21, 'Screenshot - Gameplay', '900 x 500 PNG')
      assert.ok(url.endsWith('/3-sample'))
      return art(30, 'Box - Front', '871 x 1419 PNG') + art(31, 'Fanart - Background', '3840 x 2160 JPEG')
    },
  }
  const result = await searchGameCovers('时之笛', 'portrait', 'switch', providers)
  assert.deepEqual(result.map((c) => c.id), ['launchbox-30', 'launchbox-20'])
  assert.match(result[0].provider, /Switch 2/)
  const landscape = await searchGameCovers('ocarina of time', 'landscape', 'launchbox', {
    ...providers, fetchText: async (url) => {
      if (url.endsWith('/2-sample')) throw Error('offline')
      return providers.fetchText(url)
    },
  })
  assert.deepEqual(landscape.map((c) => c.id), ['launchbox-31'])
})

test('partial console titles work beyond known aliases, with bounded gallery requests and real result titles', async () => {
  const galleries = []
  const results = await searchGameCovers('Mystery Garden', 'landscape', 'playstation', {
    fetchText: async (url) => {
      if (url.includes('/results/')) return card(1, 'Garden', 'Sony PlayStation') + card(2, 'Mystery Garden', 'Windows')
        + Array.from({ length: 9 }, (_, i) => card(10 + i, 'The Mystery Garden ' + i, 'Sony PlayStation 5')).join('')
      const id = url.match(/(\d+)-sample$/)[1]
      galleries.push(id)
      return art(id, 'Banner', '900 x 430 JPEG')
    },
  })
  assert.ok(galleries.length > 1 && galleries.length <= 3)
  assert.deepEqual(results.map((c) => c.title), galleries.map((id) => 'The Mystery Garden ' + (Number(id) - 10)))
  assert.ok(results.every((c) => c.manualOnly))
})

test('partial words can be separated by a subtitle, but a sequel number must match a complete number', async () => {
  const docs = ['Super Quest: The Lost Castle 2', 'Super Quest: The Lost Castle 20', 'Quest 3'].map((title, i) =>
    ({ ...nintendo, title, fs_id: i, image_url_h2x1_s: 'https://www.nintendo.com/' + i + '.jpg' }))
  const providers = { fetchJson: async () => ({ response: { docs } }), fetchText: async () => '' }
  for (const query of ['Quest Castle 2', 'Castle 2']) {
    const covers = await searchGameCovers(query, 'landscape', 'switch', providers)
    assert.deepEqual(covers.map((c) => c.title), [docs[0].title])
    assert.equal(covers[0].manualOnly, true)
  }
})

test('a same-title legacy Nintendo release is labeled and only offered when no native cover matches', async () => {
  const old = await searchGameCovers('时之笛', 'landscape', 'switch', {
    fetchJson: async () => ({ response: { docs: [original] } }), fetchText: async () => '',
  })
  assert.equal(old[0].provider, 'Nintendo 64')
  assert.equal(old[0].manualOnly, true)
})

test('unlisted Chinese games retry subtitle punctuation but never retry a failed catalog request', async () => {
  const lookup = async (fetchJson) => {
    const results = await searchGameCovers('密特罗德：生存恐惧', 'portrait', 'launchbox', {
      fetchJson, fetchText: async (url) => url.includes('/results/')
        ? card(1, 'Metroid Dread', 'Nintendo Switch') : art(1, 'Box - Front', '800 x 1200 JPEG'),
    })
    return results.map((cover) => cover.title)
  }
  const terms = []
  const games = await lookup(async (url) => {
    const term = url.searchParams.get('search')
    terms.push(term)
    return { search: term === '密特罗德 生存恐惧'
      ? [{ label: 'Metroid Dread', description: '2021 video game', match: { text: term } }] : [] }
  })
  assert.deepEqual(terms, ['密特罗德:生存恐惧', '密特罗德 生存恐惧'])
  assert.deepEqual(games, ['Metroid Dread'])
  let attempts = 0
  await lookup(async () => { attempts++; throw Error('rate limited') })
  assert.equal(attempts, 1)
})
