import assert from 'node:assert/strict'
import test from 'node:test'
import { captureTimelinePosition } from '../src/timelinePosition.ts'

function setup(t) {
  const row = (top) => ({
    isConnected: true, top,
    getBoundingClientRect() { return { top: this.top, bottom: this.top + 96 } },
  })
  const rows = [-50, 110, 218, 800].map(row)
  const timeline = { ...row(-12000), querySelector: () => row(-36), querySelectorAll: () => rows }
  globalThis.document = { querySelector: () => timeline }
  globalThis.window = { innerHeight: 720 }
  t.after(() => { delete globalThis.document; delete globalThis.window })
  return { timeline, rows }
}

test('editing a cover has zero offset, adding a row above the viewport preserves the visible card', (t) => {
  const { rows } = setup(t)
  const offset = captureTimelinePosition()
  assert.equal(offset(), 0)
  rows[1].top += 108
  assert.equal(offset(), 108)
})

test('a deleted or filtered record falls back to a visible neighbour, never to the page header', (t) => {
  const { rows, timeline } = setup(t)
  const offset = captureTimelinePosition()
  rows[1].isConnected = false
  rows[2].top -= 108
  assert.equal(offset(), -108)
  rows[2].isConnected = false
  assert.equal(offset(), 0)
  timeline.top = 50
  assert.equal(captureTimelinePosition(), null)
})
