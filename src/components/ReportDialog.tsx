import { useEffect, useState, type FormEvent } from 'react'
import type { Message } from '../lib/types'
import { CloseIcon } from './icons'

const REASONS = [
  'Spam or advertising',
  'Harassment or bullying',
  'Hate speech',
  'Sexual content',
  'Something else',
]

interface ReportDialogProps {
  message: Message | null
  onClose: () => void
  onSubmit: (messageId: string, reason: string, details: string) => Promise<void>
}

export function ReportDialog({ message, onClose, onSubmit }: ReportDialogProps) {
  const [reason, setReason] = useState(REASONS[0])
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!message) return
    setReason(REASONS[0])
    setDetails('')
    setError(null)
    setSubmitting(false)
  }, [message])

  useEffect(() => {
    if (!message) return

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [message, onClose])

  if (!message) return null

  const sender = message.sender?.displayName ?? 'Unknown reader'

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit(message.id, reason, details)
      onClose()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not send the report.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose()
      }}
    >
      <div className="modal report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
        <button
          className="icon-button modal-close"
          onClick={onClose}
          aria-label="Close report form"
          disabled={submitting}
        >
          <CloseIcon />
        </button>

        <div className="report-head">
          <h2 id="report-title">Report message</h2>
          <p>Reports are private. The reader you report will not be told.</p>
        </div>

        <div className="report-preview">
          <span>{sender}</span>
          <p>{message.body}</p>
        </div>

        <form onSubmit={handleSubmit} className="report-form">
          <label htmlFor="report-reason">Reason</label>
          <select
            id="report-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={submitting}
          >
            {REASONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <label htmlFor="report-details">Details <span>(optional)</span></label>
          <textarea
            id="report-details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Add anything that helps the moderators understand the report."
            maxLength={500}
            rows={3}
            disabled={submitting}
          />

          {error && <p className="form-error">{error}</p>}

          <div className="report-actions">
            <button type="button" className="ghost-button" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? 'Sending…' : 'Send report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
