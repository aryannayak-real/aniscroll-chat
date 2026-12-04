import {
  DEMO_MESSAGES_KEY,
  DEMO_PROFILE_KEY,
  loadDisplayName,
  loadOrCreateVisibleUserId,
  normalizeDisplayName,
  readStorage,
  saveDisplayName,
  writeStorage,
} from './identity'
import type {
  ChatBackend,
  ConnectionStatus,
  Message,
  Room,
  SubscriptionHandlers,
  TypingUser,
} from './types'

export const DEMO_ROOMS: Room[] = [
  {
    id: 'lounge',
    name: 'The Lounge',
    description: 'Say hello, talk about anything.',
    position: 0,
  },
  {
    id: 'anime',
    name: 'Anime',
    description: 'Seasonal picks, rewatches, and hot takes.',
    position: 1,
  },
  {
    id: 'manga',
    name: 'Manga & Novels',
    description: 'Panels, pages, and reading recommendations.',
    position: 2,
  },
]

const DEMO_CHANNEL = 'aniscroll-chat-demo'

interface StoredProfile {
  id: string
  visibleUserId: string
  displayName: string
  avatarUrl: string | null
}

interface DemoBroadcast {
  type: 'update' | 'typing'
  tabId: string
  sender?: TypingUser
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function loadProfile(): StoredProfile {
  const existing = safeParse<StoredProfile | null>(readStorage(DEMO_PROFILE_KEY), null)
  const visibleUserId = loadOrCreateVisibleUserId()

  if (existing && existing.visibleUserId === visibleUserId) {
    const displayName = loadDisplayName(visibleUserId)
    if (existing.displayName !== displayName) {
      const updated = { ...existing, displayName }
      writeStorage(DEMO_PROFILE_KEY, JSON.stringify(updated))
      return updated
    }
    return existing
  }

  const profile: StoredProfile = {
    id: crypto.randomUUID(),
    visibleUserId,
    displayName: loadDisplayName(visibleUserId),
    avatarUrl: null,
  }
  writeStorage(DEMO_PROFILE_KEY, JSON.stringify(profile))
  return profile
}

function seedMessages(profile: StoredProfile): Message[] {
  const now = Date.now()
  const minutes = (value: number) => new Date(now - value * 60_000).toISOString()

  return [
    {
      id: crypto.randomUUID(),
      roomId: 'lounge',
      senderId: 'demo-mika',
      body: 'Welcome to AniScroll Chat! This is the demo lounge — messages stay in this browser until Supabase is connected.',
      createdAt: minutes(48),
      sender: {
        id: 'demo-mika',
        displayName: 'Mika',
        visibleUserId: 'AS-7K2M-9Q1X-4T8B-6N3V',
      },
    },
    {
      id: crypto.randomUUID(),
      roomId: 'lounge',
      senderId: 'demo-ren',
      body: 'No account needed, which is honestly the best part. Just pick a name and talk.',
      createdAt: minutes(41),
      sender: {
        id: 'demo-ren',
        displayName: 'Ren',
        visibleUserId: 'AS-2C4F-8H1J-5K7M-9P3R',
      },
    },
    {
      id: crypto.randomUUID(),
      roomId: 'lounge',
      senderId: 'demo-sora',
      body: 'Try opening this page in a second tab — the demo syncs between tabs too.',
      createdAt: minutes(33),
      sender: {
        id: 'demo-sora',
        displayName: 'Sora',
        visibleUserId: 'AS-3D6G-9J2K-5N7P-1R4T',
      },
    },
    {
      id: crypto.randomUUID(),
      roomId: 'anime',
      senderId: 'demo-ren',
      body: 'What is everyone watching this season?',
      createdAt: minutes(26),
      sender: {
        id: 'demo-ren',
        displayName: 'Ren',
        visibleUserId: 'AS-2C4F-8H1J-5K7M-9P3R',
      },
    },
    {
      id: crypto.randomUUID(),
      roomId: 'anime',
      senderId: profile.id,
      body: 'Just started a rewatch of Frieren. The adaptation is gorgeous.',
      createdAt: minutes(19),
      sender: {
        id: profile.id,
        displayName: profile.displayName,
        visibleUserId: profile.visibleUserId,
      },
    },
    {
      id: crypto.randomUUID(),
      roomId: 'manga',
      senderId: 'demo-mika',
      body: 'Drop your favourite underrated manga here.',
      createdAt: minutes(12),
      sender: {
        id: 'demo-mika',
        displayName: 'Mika',
        visibleUserId: 'AS-7K2M-9Q1X-4T8B-6N3V',
      },
    },
    {
      id: crypto.randomUUID(),
      roomId: 'lounge',
      senderId: profile.id,
      body: 'The AniScroll ID above uses the same format as the handle on the app\'s More screen. One identity, everywhere.',
      createdAt: minutes(6),
      sender: {
        id: profile.id,
        displayName: profile.displayName,
        visibleUserId: profile.visibleUserId,
      },
    },
  ]
}

function loadMessages(profile: StoredProfile): Message[] {
  const stored = safeParse<Message[] | null>(readStorage(DEMO_MESSAGES_KEY), null)
  if (stored && Array.isArray(stored) && stored.length > 0) {
    return stored
  }
  const seeded = seedMessages(profile)
  writeStorage(DEMO_MESSAGES_KEY, JSON.stringify(seeded))
  return seeded
}

function saveMessages(messages: Message[]): void {
  writeStorage(DEMO_MESSAGES_KEY, JSON.stringify(messages))
}

function sortMessages(messages: Message[]): Message[] {
  return [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

function clearTypingTimer(timer: number | null): void {
  if (timer !== null) window.clearTimeout(timer)
}

export function createDemoBackend(): ChatBackend {
  const tabId = crypto.randomUUID()
  let profile = loadProfile()
  let lastTypingAt = 0

  // A dedicated channel for sending. Each subscription owns its own listener
  // channel so that switching rooms never closes a channel still in use.
  const postChannel =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DEMO_CHANNEL) : null

  const post = (payload: DemoBroadcast) => {
    postChannel?.postMessage(payload)
  }

  return {
    mode: 'demo',

    async init() {
      profile = loadProfile()
      loadMessages(profile)
      return {
        profile: { ...profile },
        rooms: DEMO_ROOMS,
      }
    },

    async listMessages(roomId, limit = 80) {
      const messages = loadMessages(profile)
        .filter((message) => message.roomId === roomId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      return messages.slice(-limit)
    },

    async sendMessage(roomId, body) {
      const trimmed = body.trim()
      if (!trimmed) throw new Error('Message is empty.')
      if (trimmed.length > 2000) throw new Error('Messages are limited to 2000 characters.')

      const message: Message = {
        id: crypto.randomUUID(),
        roomId,
        senderId: profile.id,
        body: trimmed,
        createdAt: new Date().toISOString(),
        sender: {
          id: profile.id,
          displayName: profile.displayName,
          visibleUserId: profile.visibleUserId,
        },
      }

      const messages = loadMessages(profile)
      messages.push(message)
      saveMessages(sortMessages(messages))
      post({ type: 'update', tabId })
      return message
    },

    async deleteMessage(id) {
      const messages = loadMessages(profile)
      const target = messages.find((message) => message.id === id)
      if (!target) return
      if (target.senderId !== profile.id) {
        throw new Error('You can only delete your own messages.')
      }
      saveMessages(messages.filter((message) => message.id !== id))
      post({ type: 'update', tabId })
    },

    async reportMessage() {
      throw new Error('Reports are sent only in the live chat. Connect Supabase to enable reporting.')
    },

    async updateDisplayName(name) {
      const normalized = normalizeDisplayName(name)
      if (normalized.length === 0) throw new Error('Please choose a name.')

      profile = { ...profile, displayName: normalized }
      writeStorage(DEMO_PROFILE_KEY, JSON.stringify(profile))
      saveDisplayName(normalized)
      post({ type: 'update', tabId })
      return { ...profile }
    },

    sendTyping() {
      const now = Date.now()
      if (now - lastTypingAt < 1800) return
      lastTypingAt = now

      post({
        type: 'typing',
        tabId,
        sender: { id: profile.id, displayName: profile.displayName },
      })
    },

    subscribe(roomId, handlers: SubscriptionHandlers) {
      let known = new Map(loadMessages(profile).map((message) => [message.id, message]))
      let typingTimer: number | null = null
      const status: ConnectionStatus = 'online'
      const listener =
        typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DEMO_CHANNEL) : null

      const emitDiff = () => {
        const current = loadMessages(profile)
        const currentIds = new Set(current.map((message) => message.id))

        for (const message of known.values()) {
          if (!currentIds.has(message.id)) handlers.onMessageDeleted(message.id)
        }

        for (const message of current) {
          if (!known.has(message.id) && message.roomId === roomId) handlers.onMessage(message)
        }

        known = new Map(current.map((message) => [message.id, message]))
      }

      const onMessage = (event: MessageEvent<DemoBroadcast>) => {
        const payload = event.data
        if (!payload || payload.tabId === tabId) return

        if (payload.type === 'update') {
          emitDiff()
          return
        }

        if (payload.type === 'typing' && payload.sender) {
          const user = payload.sender
          handlers.onTyping(user)
          clearTypingTimer(typingTimer)
          typingTimer = window.setTimeout(() => handlers.onTyping(null), 2800)
        }
      }

      const onStorage = (event: StorageEvent) => {
        if (event.key === DEMO_MESSAGES_KEY) emitDiff()
        if (event.key === DEMO_PROFILE_KEY) emitDiff()
      }

      listener?.addEventListener('message', onMessage)
      window.addEventListener('storage', onStorage)
      const poll = window.setInterval(emitDiff, 2000)

      handlers.onStatus(status)
      handlers.onPresence(1)

      return () => {
        window.clearInterval(poll)
        clearTypingTimer(typingTimer)
        listener?.removeEventListener('message', onMessage)
        listener?.close()
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}
