// A new entry above the viewport moves every row. Keep the first surviving
// visible row in place, even when the edited record leaves the current filter.
export function captureTimelinePosition() {
  const timeline = document.querySelector('.timeline-section')
  if (!timeline || timeline.getBoundingClientRect().top >= 0) return null
  const toolbarBottom = timeline.querySelector('.toolbar')!.getBoundingClientRect().bottom
  const visible: { row: Element; top: number }[] = []
  for (const row of timeline.querySelectorAll('.timeline-list button')) {
    const { top, bottom } = row.getBoundingClientRect()
    if (top >= window.innerHeight) break
    if (bottom > toolbarBottom) visible.push({ row, top })
  }
  return () => {
    const anchor = visible.find(({ row }) => row.isConnected)
    return anchor ? anchor.row.getBoundingClientRect().top - anchor.top : 0
  }
}
