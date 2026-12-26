import { lookup } from 'node:dns'
import { promises as dns } from 'node:dns'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import ipaddr from 'ipaddr.js'
import { imageSize } from 'image-size'
import { EnvHttpProxyAgent, fetch } from 'undici'

export const imageLimit = 10 * 1024 * 1024
const extensions = { jpg: '.jpg', png: '.png', webp: '.webp', gif: '.gif', avif: '.avif', heif: '.avif' }
const publicOnly = (address) => ipaddr.process(address).range() === 'unicast'
const invalid = (message, status) => Object.assign(new Error(message), { status })

// Recheck addresses at connection time, even if DNS changed since the preflight.
const dispatcher = new EnvHttpProxyAgent({ connect: {
  lookup(host, opts, callback) {
    lookup(host, opts, (error, address, family) => {
      if (error) return callback(error)
      const valid = opts.all ? address.every((entry) => publicOnly(entry.address)) : publicOnly(address)
      if (!valid) return callback(invalid('Private image host', 400))
      callback(null, address, family)
    })
  },
} })

export async function loadImage(source, signal) {
  let url = URL.parse(source)
  const timeout = AbortSignal.timeout(20_000)
  for (let i = 0; i <= 4; i++) {
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) {
      throw invalid('Invalid image URL', 400)
    }
    const host = url.hostname.replace(/^\[|\]$/g, '')
    const addresses = await dns.lookup(host, { all: true })
    if (!addresses.length || addresses.some(({ address }) => !publicOnly(address))) throw invalid('Private image host', 400)
    const result = await fetch(url, {
      dispatcher, redirect: 'manual', signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      headers: { 'User-Agent': 'Playlog/1.0 (personal library)' },
    })
    const redirect = result.headers.get('location')
    if (!result.ok) {
      await result.body?.cancel()
      if (!redirect || result.status < 300 || result.status >= 400) throw invalid('Image download failed', 502)
      url = URL.parse(redirect, url)
      continue
    }
    if (!result.headers.get('content-type')?.startsWith('image/')) {
      await result.body?.cancel()
      throw invalid('Not an image', 415)
    }
    const chunks = []
    let size = 0
    for await (const chunk of result.body) {
      size += chunk.length
      if (size > imageLimit) throw invalid('Image is larger than 10 MB', 413)
      chunks.push(chunk)
    }
    const data = Buffer.concat(chunks)
    let dimensions
    try { dimensions = imageSize(data) } catch { throw invalid('Invalid image', 415) }
    const extension = extensions[dimensions.type]
    if (!extension || !dimensions.width || !dimensions.height) throw invalid('Unsupported image', 415)
    return { data, extension }
  }
  throw invalid('Too many redirects', 502)
}

export async function downloadCover(dir, source, signal) {
  const { data, extension } = await loadImage(source, signal)
  const filename = randomUUID() + extension
  await writeFile(path.join(dir, filename), data)
  return filename
}
