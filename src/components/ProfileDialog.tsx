import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Profile } from '../lib/types'
import { Avatar } from './Avatar'
import { CheckIcon, CloseIcon, CopyIcon } from './icons'

interface ProfileDialogProps {
  open: boolean
  profile: Profile
  mode: 'demo' | 'supabase'
  onClose: () => void
  onSave: (name: string) => Promise<Profile>
}

export function ProfileDialog({ open, profile, mode, onClose, onSave }: ProfileDialogProps) {
  const [name, setName] = useState(profile.displayName)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setName(profile.displayName)
    setError(null)
    setCopied(false)
    const timer = window.setTimeout(() => {
      input.current?.focus()
      input.current?.select()
    }, 60)

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, profile.displayName, onClose])

  if (!open) return null

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await onSave(name)
      onClose()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your name.')
    } finally {
      setSaving(false)
    }
  }

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.visibleUserId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not copy automatically. Select the ID and copy it manually.')
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close profile">
          <CloseIcon />
        </button>

        <div className="profile-head">
          <Avatar id={profile.id} name={profile.displayName} size={52} />
          <div>
            <h2 id="profile-title">Your identity</h2>
            <p>No sign-up. A name and a handle, that is it.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="profile-form">
          <label htmlFor="display-name">Display name</label>
          <div className="name-row">
            <input
              id="display-name"
              ref={input}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={32}
              autoComplete="nickname"
              placeholder="Choose a name"
            />
            <button type="submit" className="primary-button" disabled={saving || name.trim().length === 0}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
          {error && <p className="form-error">{error}</p>}
        </form>

        <div className="id-block">
          <span className="id-label">AniScroll ID</span>
          <div className="id-row">
            <code>{profile.visibleUserId}</code>
            <button className="ghost-button" onClick={copyId} type="button">
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="id-note">
            This is your public handle. It matches the ID style used by the AniScroll Android app.
            It is <strong>not</strong> a password — anyone can see it, so never use it to prove who
            you are.
          </p>
        </div>

        <p className="profile-foot">
          {mode === 'supabase'
            ? 'Your session is anonymous and stored only on this device. Clearing site data starts a fresh identity.'
            : 'Demo mode: this identity and all messages live in this browser only. Connect Supabase to chat with other people.'}
        </p>
      </div>
    </div>
  )
}
