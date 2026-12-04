import { useCallback, useState } from 'react'
import { Composer } from './components/Composer'
import { DemoBanner } from './components/DemoBanner'
import { MenuIcon } from './components/icons'
import { MessageList } from './components/MessageList'
import { ProfileDialog } from './components/ProfileDialog'
import { Sidebar } from './components/Sidebar'
import { Toast } from './components/Toast'
import { WelcomeDialog } from './components/WelcomeDialog'
import { Avatar } from './components/Avatar'
import { useChat } from './hooks/useChat'
import { classes, relativeConnection } from './lib/utils'

const BANNER_KEY = 'aniscroll-chat:demo-banner-dismissed'
const WELCOME_KEY = 'aniscroll-chat:welcome-seen'
const README_URL = 'https://github.com/aryannayak-real/aniscroll-chat#connect-supabase'

export default function App() {
  const chat = useChat()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [welcomeOpen, setWelcomeOpen] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) !== '1'
    } catch {
      return true
    }
  })
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(BANNER_KEY) === '1'
    } catch {
      return false
    }
  })

  const activeRoom = chat.rooms.find((room) => room.id === chat.roomId) ?? chat.rooms[0]
  const fatal = !chat.ready && chat.error

  const closeProfile = useCallback(() => setProfileOpen(false), [])

  const continueToChat = () => {
    setWelcomeOpen(false)
    try {
      localStorage.setItem(WELCOME_KEY, '1')
    } catch {
      // Non-critical.
    }
  }

  const dismissBanner = () => {
    setBannerDismissed(true)
    try {
      sessionStorage.setItem(BANNER_KEY, '1')
    } catch {
      // Non-critical.
    }
  }

  return (
    <div className="app">
      <div className={classes('sidebar-container', sidebarOpen && 'is-open')}>
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
        />
        <Sidebar
          rooms={chat.rooms}
          activeRoomId={chat.roomId}
          profile={chat.profile}
          mode={chat.mode}
          online={chat.online}
          onSelectRoom={(id) => {
            chat.selectRoom(id)
            setSidebarOpen(false)
          }}
          onEditProfile={() => {
            setProfileOpen(true)
            setSidebarOpen(false)
          }}
          onClose={() => setSidebarOpen(false)}
        />
      </div>

      <main className="main">
        <header className="topbar">
          <button
            className="icon-button menu-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <MenuIcon />
          </button>

          <div className="topbar-room">
            <h1>
              <span className="hash">#</span>
              {activeRoom?.name ?? 'AniScroll Chat'}
            </h1>
            <p>{activeRoom?.description ?? 'A place to talk.'}</p>
          </div>

          <div className="topbar-right">
            <span className={`status-pill is-${chat.status}`} title={relativeConnection(chat.status)}>
              <span className="status-dot" />
              <span className="status-text">{relativeConnection(chat.status)}</span>
            </span>

            {chat.profile && (
              <button
                className="topbar-profile"
                onClick={() => setProfileOpen(true)}
                aria-label="Edit your profile"
              >
                <Avatar id={chat.profile.id} name={chat.profile.displayName} size={34} />
              </button>
            )}
          </div>
        </header>

        {chat.mode === 'demo' && !bannerDismissed && <DemoBanner onDismiss={dismissBanner} />}

        {fatal ? (
          <div className="fatal">
            <div className="fatal-card">
              <span className="fatal-badge">Setup needed</span>
              <h2>Chat could not connect</h2>
              <p>{chat.error}</p>
              <div className="fatal-actions">
                <button className="primary-button" onClick={() => window.location.reload()}>
                  Try again
                </button>
                <a className="ghost-button" href={README_URL} target="_blank" rel="noreferrer noopener">
                  Open setup guide
                </a>
              </div>
            </div>
          </div>
        ) : (
          <>
            <MessageList
              roomId={chat.roomId}
              roomName={activeRoom?.name ?? 'Chat'}
              roomDescription={activeRoom?.description ?? ''}
              messages={chat.messages}
              profile={chat.profile}
              typingName={chat.typing?.displayName ?? null}
              reportedIds={chat.reportedIds}
              onDelete={(id) => {
                if (window.confirm('Delete this message?')) void chat.deleteMessage(id)
              }}
              onReport={chat.reportMessage}
            />
            <Composer
              disabled={!chat.ready || !chat.roomId}
              roomName={activeRoom?.name ?? 'chat'}
              onSend={chat.sendMessage}
              onTyping={chat.notifyTyping}
            />
          </>
        )}
      </main>

      {chat.profile && (
        <ProfileDialog
          open={profileOpen}
          profile={chat.profile}
          mode={chat.mode}
          onClose={closeProfile}
          onSave={chat.updateDisplayName}
        />
      )}

      <WelcomeDialog open={chat.ready && welcomeOpen} onContinue={continueToChat} />

      <Toast
        message={chat.error ?? chat.notice}
        onClose={() => {
          chat.clearError()
          chat.clearNotice()
        }}
      />
    </div>
  )
}
