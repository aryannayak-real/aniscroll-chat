import { useCallback, useEffect, useRef, useState } from 'react'
import { backend } from '../lib/backend'
import { LAST_ROOM_KEY, readStorage, writeStorage } from '../lib/identity'
import type { ConnectionStatus, Message, Profile, Room, TypingUser } from '../lib/types'

function sortMessages(messages: Message[]): Message[] {
  return [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

function mergeMessage(messages: Message[], incoming: Message): Message[] {
  if (messages.some((message) => message.id === incoming.id)) return messages
  return sortMessages([...messages, incoming])
}

function messageFromError(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function useChat() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [rooms, setRooms] = useState<Room[]>([])
  const [roomId, setRoomId] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [online, setOnline] = useState(1)
  const [typing, setTyping] = useState<TypingUser | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set())
  const [ready, setReady] = useState(false)
  const typingTimer = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false

    backend
      .init()
      .then(({ profile: loadedProfile, rooms: loadedRooms }) => {
        if (cancelled) return
        setProfile(loadedProfile)
        setRooms(loadedRooms)

        const stored = readStorage(LAST_ROOM_KEY)
        const initial = loadedRooms.find((room) => room.id === stored)?.id ?? loadedRooms[0]?.id
        if (initial) setRoomId(initial)
        setReady(true)
      })
      .catch((initError) => {
        if (cancelled) return
        setStatus('offline')
        setError(messageFromError(initError))
      })

    return () => {
      cancelled = true
    }
  }, [])

  const profileId = profile?.id

  useEffect(() => {
    if (!roomId || !profileId) return

    let active = true
    setMessages([])
    setStatus('connecting')
    setTyping(null)

    const handleTyping = (user: TypingUser | null) => {
      setTyping(user)
      if (typingTimer.current !== null) window.clearTimeout(typingTimer.current)
      if (user) {
        typingTimer.current = window.setTimeout(() => {
          setTyping(null)
          typingTimer.current = null
        }, 3200)
      }
    }

    const unsubscribe = backend.subscribe(roomId, {
      onMessage: (message) => {
        if (!active) return
        setMessages((current) => mergeMessage(current, message))
      },
      onMessageDeleted: (id) => {
        if (!active) return
        setMessages((current) => current.filter((message) => message.id !== id))
      },
      onStatus: (nextStatus) => {
        if (active) setStatus(nextStatus)
      },
      onPresence: (count) => {
        if (active) setOnline(count)
      },
      onTyping: handleTyping,
    })

    backend
      .listMessages(roomId)
      .then((history) => {
        if (!active) return
        setMessages((current) => {
          const merged = new Map(history.map((message) => [message.id, message]))
          for (const message of current) {
            if (!merged.has(message.id)) merged.set(message.id, message)
          }
          return sortMessages([...merged.values()])
        })
      })
      .catch((historyError) => {
        if (active) setError(messageFromError(historyError))
      })

    return () => {
      active = false
      unsubscribe()
      if (typingTimer.current !== null) {
        window.clearTimeout(typingTimer.current)
        typingTimer.current = null
      }
      setTyping(null)
    }
  }, [roomId, profileId])

  const selectRoom = useCallback((nextRoomId: string) => {
    writeStorage(LAST_ROOM_KEY, nextRoomId)
    setRoomId(nextRoomId)
  }, [])

  const sendMessage = useCallback(
    async (body: string) => {
      if (!roomId) return
      try {
        const message = await backend.sendMessage(roomId, body)
        setMessages((current) => mergeMessage(current, message))
      } catch (sendError) {
        setError(messageFromError(sendError))
        throw sendError
      }
    },
    [roomId],
  )

  const deleteMessage = useCallback(async (id: string) => {
    try {
      await backend.deleteMessage(id)
      setMessages((current) => current.filter((message) => message.id !== id))
    } catch (deleteError) {
      setError(messageFromError(deleteError))
    }
  }, [])

  const reportMessage = useCallback(
    async (id: string, reason: string, details?: string) => {
      if (reportedIds.has(id)) return
      setError(null)
      try {
        await backend.reportMessage(id, reason, details)
        setReportedIds((current) => {
          if (current.has(id)) return current
          const next = new Set(current)
          next.add(id)
          return next
        })
        setNotice('Report sent for review. Thank you.')
      } catch (reportError) {
        setError(messageFromError(reportError))
        throw reportError
      }
    },
    [reportedIds],
  )

  const updateDisplayName = useCallback(async (name: string) => {
    const updated = await backend.updateDisplayName(name)
    setProfile(updated)
    setMessages((current) =>
      current.map((message) =>
        message.senderId === updated.id && message.sender
          ? { ...message, sender: { ...message.sender, displayName: updated.displayName } }
          : message,
      ),
    )
    return updated
  }, [])

  const notifyTyping = useCallback(() => {
    if (roomId) backend.sendTyping(roomId)
  }, [roomId])

  const clearError = useCallback(() => setError(null), [])
  const clearNotice = useCallback(() => setNotice(null), [])

  return {
    mode: backend.mode,
    profile,
    rooms,
    roomId,
    messages,
    status,
    online,
    typing,
    error,
    notice,
    reportedIds,
    ready,
    selectRoom,
    sendMessage,
    deleteMessage,
    reportMessage,
    updateDisplayName,
    notifyTyping,
    clearError,
    clearNotice,
  }
}
