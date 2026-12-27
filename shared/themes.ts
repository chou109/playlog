export const themes = [
  { id: 'p5', zh: ['女神异闻录 5', '绯红假面'], en: ['Persona 5', 'Crimson Masquerade'] },
  { id: 'p3', zh: ['女神异闻录 3', '月夜深蓝'], en: ['Persona 3', 'Midnight Blue'] },
  { id: 'p4', zh: ['女神异闻录 4', '黄金频道'], en: ['Persona 4', 'Golden Channel'] },
  { id: 'wukong', zh: ['黑神话：悟空', '黑风山 · 香火未熄'], en: ['Black Myth: Wukong', 'Black Wind Mountain · Embers'] },
  { id: 'blade', zh: ['影之刃零', '影境 · 夜雨藏锋'], en: ['Phantom Blade Zero', 'Phantom World · Rainfall'] },
  { id: 'frontier', zh: ['荒野大镖客：救赎 2', '新汉诺威 · 1899'], en: ['Red Dead Redemption 2', 'New Hanover · 1899'] },
  { id: 'expedition', zh: ['光与影：33号远征队', '卢明城 · 远征手记'], en: ['Clair Obscur: Expedition 33', 'Lumière · Field journal'] },
  { id: 'wild', zh: ['塞尔达传说：旷野之息', '海拉鲁 · 初始台地'], en: ['The Legend of Zelda: Breath of the Wild', 'Hyrule · Great Plateau'] },
] as const

export type Theme = typeof themes[number]
export type SceneId = Exclude<Theme['id'], 'p3' | 'p4' | 'p5'>
export const isScene = (id: Theme['id']): id is SceneId => !['p3', 'p4', 'p5'].includes(id)
