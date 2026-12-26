import fs from 'node:fs'
import path from 'node:path'
import { imageSize } from 'image-size'

export const migrateCovers = (database, uploadDir) => {
  if (!database.pragma('table_info(items)').some((column) => column.name === 'cover')) return
  database.transaction(() => {
    database.exec(`
      ALTER TABLE items RENAME COLUMN cover TO portrait_cover;
      ALTER TABLE items ADD COLUMN landscape_cover TEXT NOT NULL DEFAULT '';
      ALTER TABLE items ADD COLUMN share_cover INTEGER NOT NULL DEFAULT 0;
      UPDATE items SET share_cover = 1 WHERE portrait_cover <> '';
    `)
    const move = database.prepare("UPDATE items SET landscape_cover = portrait_cover, portrait_cover = '' WHERE id = ?")
    for (const row of database.prepare("SELECT id, portrait_cover FROM items WHERE portrait_cover <> ''").all()) {
      let size
      try {
        size = imageSize(fs.readFileSync(path.join(uploadDir, path.basename(row.portrait_cover))))
      } catch {
        // Keep the original reference shared even if an old file is unavailable.
        continue
      }
      if (size.width > size.height) move.run(row.id)
    }
  })()
}

export const readCovers = (body, files, current = {}) => {
  const resolve = (file, imported, previous = '') => {
    if (file) return file.filename
    if (imported === '') return ''
    return typeof imported === 'string' && imported.startsWith('/uploads/') ? path.basename(imported) : previous
  }
  const portrait = resolve(files.portraitCover?.[0] || files.cover?.[0], body.portraitCoverPath ?? body.coverPath, current.portrait_cover)
  const landscape = resolve(files.landscapeCover?.[0], body.landscapeCoverPath, current.landscape_cover)
  const share = body.shareCover ?? (files.cover || body.coverPath ? true : current.share_cover)
  return {
    portrait_cover: portrait,
    landscape_cover: landscape,
    share_cover: Number(Boolean(portrait) !== Boolean(landscape) && [true, 1, 'true', '1'].includes(share)),
  }
}
