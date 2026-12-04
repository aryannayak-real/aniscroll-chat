import { ChatMark } from './icons'

const RULES = [
  'Respect everyone. No harassment, hate speech, or personal attacks.',
  'No spam, advertising, or repeated messages.',
  'Keep spoilers behind a warning.',
  'Use the report button if something feels wrong. Reports are private.',
]

interface WelcomeDialogProps {
  open: boolean
  onContinue: () => void
}

export function WelcomeDialog({ open, onContinue }: WelcomeDialogProps) {
  if (!open) return null

  return (
    <div className="modal-backdrop welcome-backdrop">
      <div className="modal welcome-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <span className="welcome-mark" aria-hidden="true">
          <ChatMark size={30} />
        </span>

        <h2 id="welcome-title">Welcome to AniScroll Chat</h2>
        <p className="welcome-intro">
          A place to talk anime, manga, and everything in between. No account needed — your
          AniScroll ID is your name here.
        </p>

        <ul className="welcome-rules">
          {RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>

        <button className="primary-button welcome-continue" onClick={onContinue} autoFocus>
          Continue to chat
        </button>
      </div>
    </div>
  )
}
