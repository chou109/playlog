import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const home = path.resolve(process.env.PLAYLOG_HOME || path.dirname(fileURLToPath(import.meta.url)))
const proof = path.join(home, 'data', 'setup.sha256')
export const digest = (value) => createHash('sha256').update(value).digest('hex')

export function setupAllowed(code, dataDir) {
  const file = path.join(dataDir, 'setup.sha256')
  if (typeof code !== 'string' || !fs.existsSync(file)) return false
  const [hash, until] = fs.readFileSync(file, 'utf8').split(' ')
  return Date.now() < Number(until) && digest(code.trim()) === hash
}

// Local terminal only. No plaintext code is stored in the web root or server logs.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(path.dirname(proof), { recursive: true })
  const code = randomBytes(18).toString('base64url')
  fs.writeFileSync(proof, digest(code) + ' ' + (Date.now() + 15 * 60_000))
  console.log('Playlog · 初始管理员设置码 / Owner setup code (15 min):', code)
}
