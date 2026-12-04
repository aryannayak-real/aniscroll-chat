import { CloseIcon } from './icons'

interface DemoBannerProps {
  onDismiss: () => void
}

const README_URL = 'https://github.com/aryannayak-real/aniscroll-chat#connect-supabase'

export function DemoBanner({ onDismiss }: DemoBannerProps) {
  return (
    <div className="demo-banner" role="status">
      <span className="demo-pill">Demo</span>
      <p>
        Messages stay in this browser. To chat with everyone, connect a Supabase project —{' '}
        <a href={README_URL} target="_blank" rel="noreferrer noopener">
          setup guide
        </a>
        .
      </p>
      <button className="icon-button demo-close" onClick={onDismiss} aria-label="Dismiss demo notice">
        <CloseIcon size={15} />
      </button>
    </div>
  )
}
