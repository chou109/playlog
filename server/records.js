const imageUrl = (file) => file ? `/uploads/${file}` : ''

export const toItem = ({ portrait_cover, landscape_cover, share_cover, ...row }) => ({
  ...row,
  price: Number(row.price),
  played: row.category === 'game' ? Boolean(row.played) : undefined,
  gallery: JSON.parse(row.gallery || '[]'),
  cover: imageUrl(portrait_cover || landscape_cover),
  portraitCover: imageUrl(portrait_cover),
  landscapeCover: imageUrl(landscape_cover),
  shareCover: Boolean(share_cover),
})

export const parseBody = (body, current = {}) => {
  const category = String(body.category || current.category || 'game')
  const played = body.played ?? (current.category === 'game' && Boolean(current.played))
  return {
    date: String(body.date || current.date || new Date().toISOString().slice(0, 10)),
    title: String(body.title || current.title || '').trim(),
    category,
    price: Math.max(0, Number(body.price ?? current.price ?? 0) || 0),
    played: category === 'game' && [true, 1, 'true', '1'].includes(played),
    source: String(body.source ?? current.source ?? '').trim(),
    description: String(body.description ?? current.description ?? '').trim(),
  }
}

export const listItems = (rows, { search = '', category = 'all', played = 'all' } = {}) =>
  rows
    .map(toItem)
    .filter((item) => category === 'all' || item.category === category)
    .filter((item) => played === 'all' || item.played === (played === 'played'))
    .filter((item) => `${item.title} ${item.source} ${item.description}`.toLowerCase().includes(String(search).toLowerCase()))

const sumPrices = (rows) => rows.reduce((cents, row) => cents + Math.round(row.price * 100), 0) / 100

export const summarize = (rows) => {
  const games = rows.filter((row) => row.category === 'game')
  const unplayed = games.filter((row) => !row.played)
  return {
    total: sumPrices(rows),
    records: rows.length,
    games: games.length,
    unplayed: unplayed.length,
    unplayedTotal: sumPrices(unplayed),
  }
}
