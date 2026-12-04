import type { Profile, Room } from '../lib/types'
import { Avatar } from './Avatar'
import { ChatMark, CloseIcon, PencilIcon, UsersIcon } from './icons'

interface SidebarProps {
  rooms: Room[]
  activeRoomId: string
  profile: Profile | null
  mode: 'demo' | 'supabase'
  online: number
  onSelectRoom: (id: string) => void
  onEditProfile: () => void
  onClose: () => void
}

export function Sidebar({
  rooms,
  activeRoomId,
  profile,
  mode,
  online,
  onSelectRoom,
  onEditProfile,
  onClose,
}: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="Chat navigation">
      <div className="sidebar-head">
        <div className="brand">
          <span className="brand-mark">
            <ChatMark size={30} />
          </span>
          <span className="brand-text">
            <span className="brand-name">
              AniScroll <em>Chat</em>
            </span>
            <span className="brand-tag">No account. Just talk.</span>
          </span>
        </div>
        <button className="icon-button sidebar-close" onClick={onClose} aria-label="Close menu">
          <CloseIcon />
        </button>
      </div>

      <nav className="room-nav" aria-label="Rooms">
        <p className="nav-label">Rooms</p>
        {rooms.map((room) => (
          <button
            key={room.id}
            className={`room-button${room.id === activeRoomId ? ' is-active' : ''}`}
            onClick={() => onSelectRoom(room.id)}
            aria-current={room.id === activeRoomId ? 'page' : undefined}
          >
            <span className="room-glyph">#</span>
            <span className="room-copy">
              <span className="room-name">{room.name}</span>
              <span className="room-desc">{room.description}</span>
            </span>
          </button>
        ))}
      </nav>

      <div className="sidebar-foot">
        <div className="online-row">
          <UsersIcon />
          <span>
            {online} {online === 1 ? 'person' : 'people'} here
          </span>
          <span className={`mode-dot${mode === 'supabase' ? ' is-live' : ''}`} title={mode === 'supabase' ? 'Live' : 'Demo'} />
        </div>

        {profile && (
          <button className="user-card" onClick={onEditProfile}>
            <Avatar id={profile.id} name={profile.displayName} size={40} />
            <span className="user-copy">
              <span className="user-name">{profile.displayName}</span>
              <span className="user-id" title={profile.visibleUserId}>
                {profile.visibleUserId}
              </span>
            </span>
            <span className="user-edit" aria-hidden="true">
              <PencilIcon />
            </span>
          </button>
        )}

        <p className="foot-note">
          {mode === 'supabase'
            ? 'Anonymous identity · stored on this device'
            : 'Demo mode · messages stay in this browser'}
        </p>
      </div>
    </aside>
  )
}
