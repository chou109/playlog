export const platformHint = (source: string) => {
  if (/switch|任天堂|卡带|\bns2?\b/i.test(source)) return 'switch'
  if (/playstation|\bps[345]?\b/i.test(source)) return 'playstation'
  if (/xbox/i.test(source)) return 'xbox'
}
