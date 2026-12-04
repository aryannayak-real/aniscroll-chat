import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { SendIcon } from './icons'

const MAX_LENGTH = 2000

interface ComposerProps {
  disabled: boolean
  roomName: string
  onSend: (body: string) => Promise<void>
  onTyping: () => void
}

export function Composer({ disabled, roomName, onSend, onTyping }: ComposerProps) {
  const [value, setValue] = useState('')
  const [sending, setSending] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const element = textarea.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`
  }, [value])

  const submit = async () => {
    const body = value.trim()
    if (!body || sending || disabled) return

    setSending(true)
    try {
      await onSend(body)
      setValue('')
    } catch {
      // The parent shows the error; keep the draft so nothing is lost.
    } finally {
      setSending(false)
      textarea.current?.focus()
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void submit()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submit()
    }
  }

  const remaining = MAX_LENGTH - value.length

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <div className="composer-box">
        <textarea
          ref={textarea}
          value={value}
          onChange={(event) => {
            setValue(event.target.value.slice(0, MAX_LENGTH))
            onTyping()
          }}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? 'Connecting…' : `Message #${roomName}`}
          rows={1}
          maxLength={MAX_LENGTH}
          disabled={disabled}
          aria-label={`Message ${roomName}`}
        />
        {remaining < 200 && <span className="char-count">{remaining}</span>}
        <button
          type="submit"
          className="send-button"
          disabled={disabled || sending || value.trim().length === 0}
          aria-label="Send message"
        >
          <SendIcon />
        </button>
      </div>
      <p className="composer-hint">
        <span>Enter to send · Shift + Enter for a new line</span>
        <span className="composer-anon">Anonymous · no account required</span>
      </p>
    </form>
  )
}
