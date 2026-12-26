import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import './panels.css'

type Props = {
  title: string
  closeLabel: string
  onClose: () => void
  children: ReactNode
  mode: 'detail' | 'edit' | 'delete'
}

export function RecordDialog({ title, closeLabel, onClose, children, mode }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const panel = ref.current!
    panel.showModal()
    return () => panel.close()
  }, [])

  return <dialog className="record-dialog" data-mode={mode} ref={ref} aria-label={title}
    onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="record-panel">
      <header className="drawer-top">
        <h2 className="eyebrow">{title}</h2>
        <button type="button" className="icon-button" aria-label={closeLabel} onClick={onClose}>×</button>
      </header>
      {children}
    </div>
  </dialog>
}

export function FilePreview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    const src = URL.createObjectURL(file)
    image.current!.src = src
    return () => URL.revokeObjectURL(src)
  }, [file])
  return <img ref={image} alt={file.name} title={file.name} />
}
