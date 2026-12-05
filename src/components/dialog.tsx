'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Dialog({title,onClose,children,wide=false}: {title:string;onClose:()=>void;children:ReactNode;wide?:boolean}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  },[])
  return <dialog ref={ref} className={wide?'modal wide':'modal'} aria-label={title} onCancel={event=>{event.preventDefault();onClose()}}>
    <header className="modal-head"><h2>{title}</h2><button type="button" className="icon" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></header>
    {children}
  </dialog>
}
