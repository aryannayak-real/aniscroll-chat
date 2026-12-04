import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Message, Profile } from '../lib/types'
import { classes, dayKey, dayLabel, formatTime } from '../lib/utils'
import { Avatar } from './Avatar'
import { ReportDialog } from './ReportDialog'
import { CheckIcon, FlagIcon, JumpIcon, TrashIcon } from './icons'

interface MessageListProps {
  roomId: string
  roomName: string
  roomDescription: string
  messages: Message[]
  profile: Profile | null
  typingName: string | null
  reportedIds: ReadonlySet<string>
  onDelete: (id: string) => void
  onReport: (id: string, reason: string, details: string) => Promise<void>
}

const LINK_PATTERN = /(https?:\/\/[^\s<>"']+)/g

function renderBody(body: string): ReactNode[] {
  return body.split(LINK_PATTERN).map((part, index) => {
    if (!part) return null
    if (/^https?:\/\//.test(part)) {
      return (
        <a key={index} href={part} target="_blank" rel="noreferrer noopener">
          {part}
        </a>
      )
    }
    return <span key={index}>{part}</span>
  })
}

export function MessageList({
  roomId,
  roomName,
  roomDescription,
  messages,
  profile,
  typingName,
  reportedIds,
  onDelete,
  onReport,
}: MessageListProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [reportTarget, setReportTarget] = useState<Message | null>(null)
  const atBottomRef = useRef(true)

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const element = scroller.current
    if (!element) return
    element.scrollTo({ top: element.scrollHeight, behavior })
  }

  useEffect(() => {
    atBottomRef.current = true
    setAtBottom(true)
    scrollToBottom()
  }, [roomId])

  useEffect(() => {
    if (atBottomRef.current) scrollToBottom()
  }, [messages.length, typingName])

  const handleScroll = () => {
    const element = scroller.current
    if (!element) return
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    const next = distance < 90
    atBottomRef.current = next
    setAtBottom(next)
  }

  return (
    <div className="messages-wrap">
      <div className="messages" ref={scroller} onScroll={handleScroll} role="log" aria-live="polite">
        <div className="room-intro">
          <span className="room-intro-glyph">#</span>
          <h2>{roomName}</h2>
          <p>{roomDescription}</p>
          <p className="room-intro-note">
            Be kind, keep it spoiler-aware, and remember everyone here is anonymous.
          </p>
        </div>

        {messages.length === 0 && (
          <div className="empty-state">
            <p className="empty-title">No messages yet.</p>
            <p>Start the conversation — say hi.</p>
          </div>
        )}

        {messages.map((message, index) => {
          const previous = messages[index - 1]
          const newDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt)
          const showHeader =
            newDay ||
            !previous ||
            previous.senderId !== message.senderId ||
            new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() >
              5 * 60_000

          const own = Boolean(profile && message.senderId === profile.id)
          const name = message.sender?.displayName ?? 'Unknown reader'
          const handle = message.sender?.visibleUserId ?? ''

          return (
            <div key={message.id}>
              {newDay && (
                <div className="day-divider">
                  <span>{dayLabel(message.createdAt)}</span>
                </div>
              )}

              <article className={classes('message', own && 'is-own', !showHeader && 'is-continuation')}>
                <div className="message-avatar">
                  {showHeader ? <Avatar id={message.senderId} name={name} size={36} /> : null}
                </div>
                <div className="message-main">
                  {showHeader && (
                    <header className="message-head">
                      <span className="message-name">{name}</span>
                      {handle && <span className="message-handle">{handle}</span>}
                      <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                    </header>
                  )}
                  <div className="message-body">{renderBody(message.body)}</div>
                </div>
                {own ? (
                  <button
                    className="message-delete"
                    onClick={() => onDelete(message.id)}
                    aria-label="Delete your message"
                    title="Delete message"
                  >
                    <TrashIcon />
                  </button>
                ) : (
                  <button
                    className="message-report"
                    onClick={() => setReportTarget(message)}
                    disabled={reportedIds.has(message.id)}
                    aria-label={
                      reportedIds.has(message.id) ? 'Message already reported' : 'Report message'
                    }
                    title={reportedIds.has(message.id) ? 'Reported for review' : 'Report message'}
                  >
                    {reportedIds.has(message.id) ? <CheckIcon /> : <FlagIcon />}
                  </button>
                )}
              </article>
            </div>
          )
        })}

        {typingName && (
          <div className="typing" aria-live="polite">
            <span className="typing-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>
              <strong>{typingName}</strong> is typing…
            </span>
          </div>
        )}
      </div>

      {!atBottom && (
        <button
          className="jump-button"
          onClick={() => {
            atBottomRef.current = true
            setAtBottom(true)
            scrollToBottom('smooth')
          }}
        >
          <JumpIcon />
          Latest
        </button>
      )}

      <ReportDialog
        message={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmit={onReport}
      />
    </div>
  )
}
