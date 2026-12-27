import assert from 'node:assert/strict'
import test from 'node:test'
import { listItems, parseBody, summarize, toItem } from './records.js'

const games = [
  { category: 'game', title: 'A', played: 1, price: 10 },
  { category: 'game', title: 'B', played: 0, price: 0 },
]
const others = ['console', 'subscription', 'peripheral', 'custom'].map((category, index) => ({
  category, title: category, played: index % 2, price: 20,
}))
const rows = [...games, ...others]

test('totals include every purchase, backlog counts and spending include only unplayed games', () => {
  assert.deepEqual(summarize(rows), { total: 90, records: 6, games: 2, unplayed: 1, unplayedTotal: 0 })
  assert.deepEqual(summarize(others), { total: 80, records: 4, games: 0, unplayed: 0, unplayedTotal: 0 })
  assert.deepEqual(summarize([]), { total: 0, records: 0, games: 0, unplayed: 0, unplayedTotal: 0 })
})

test('backlog spending adds prices in cents and changes independently of total spending', () => {
  const library = [...rows, { ...games[1], price: 0.1 }, { ...games[1], price: 0.2 }]
  assert.deepEqual(summarize(library), { total: 90.3, records: 8, games: 4, unplayed: 3, unplayedTotal: 0.3 })
  library.at(-1).played = 1
  assert.deepEqual(summarize(library), { total: 90.3, records: 8, games: 4, unplayed: 2, unplayedTotal: 0.1 })
})

test('play filters exclude non-games with either legacy flag', () => {
  assert.equal(listItems(rows).length, rows.length)
  assert.deepEqual(listItems(rows, { played: 'played' }).map(item => item.title), ['A'])
  assert.deepEqual(listItems(rows, { played: 'unplayed' }).map(item => item.title), ['B'])
  assert.equal(listItems(rows, { category: 'console', played: 'unplayed' }).length, 0)
  assert.equal(listItems(rows, { category: 'subscription' }).length, 1)
})

test('only games expose or accept play status, including category changes', () => {
  for (const row of others) {
    assert.equal(toItem(row).played, undefined)
    assert.equal(parseBody({ category: row.category, played: 'true' }, games[0]).played, false)
    assert.equal(parseBody({ category: 'game' }, row).played, false)
  }
  assert.equal(parseBody({ title: 'Edited' }, games[0]).played, true)
  assert.equal(parseBody({ played: 'false' }, games[0]).played, false)
  assert.equal(parseBody({ played: 'true' }).played, true)
})
