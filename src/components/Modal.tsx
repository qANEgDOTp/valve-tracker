import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

type Props = { wide?: boolean; title: string; close: () => void; children: ReactNode }

export function Modal({ wide, title, close, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog ref={dialog} onCancel={close} aria-label={title} className={wide ? 'panel modal wide' : 'panel modal'}
      onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div>
        <div className="flex items-center justify-between mb-5">
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Закрыть"><X size={19} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
