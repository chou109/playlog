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
