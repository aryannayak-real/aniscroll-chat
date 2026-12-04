import { useEffect } from 'react'
import { CloseIcon } from './icons'

interface ToastProps {
  message: string | null
  onClose: () => void
}

export function Toast({ message, onClose }: ToastProps) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(onClose, 7000)
    return () => window.clearTimeout(timer)
  }, [message, onClose])

  if (!message) return null

  return (
    <div className="toast" role="alert">
      <p>{message}</p>
      <button className="icon-button" onClick={onClose} aria-label="Dismiss message">
        <CloseIcon size={15} />
      </button>
    </div>
  )
}
