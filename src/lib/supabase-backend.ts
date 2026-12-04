import type { SupabaseClient } from '@supabase/supabase-js'
import {
  loadDisplayName,
  loadOrCreateVisibleUserId,
  normalizeDisplayName,
  saveDisplayName,
  writeStorage,
  VISIBLE_ID_KEY,
} from './identity'
import { generateVisibleUserId } from './id'
import type {
  ChatBackend,
  Message,
  Profile,
  Room,
  Sender,
  SubscriptionHandlers,
  TypingUser,
} from './types'

interface ProfileRow {
  id: string
  visible_user_id: string
  display_name: string
  avatar_url: string | null
}

interface MessageRow {
  id: string
  room_id: string
  sender_id: string
  body: string
  created_at: string
  profiles?: ProfileRow | ProfileRow[] | null
}

interface RoomRow {
  id: string
  name: string
  description: string | null
  position: number | null
}

const MESSAGE_SELECT =
  'id, room_id, sender_id, body, created_at, profiles!messages_sender_id_fkey(display_name, visible_user_id)'

function mapSender(row: ProfileRow | ProfileRow[] | null | undefined): Sender | null {
  if (!row) return null
  const profile = Array.isArray(row) ? row[0] : row
  if (!profile) return null
  return {
    id: profile.id,
    displayName: profile.display_name,
    visibleUserId: profile.visible_user_id,
  }
}

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    visibleUserId: row.visible_user_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
  }
}

function mapMessage(row: MessageRow): Message {
  return {
    id: row.id,
    roomId: row.room_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    sender: mapSender(row.profiles),
  }
}

function friendlyError(error: { message?: string; code?: string } | null): Error {
  const message = error?.message ?? 'Something went wrong.'
  if (/anonymous.*(disabled|not.*enabled)|Anonymous sign-ins are disabled/i.test(message)) {
    return new Error(
      'Anonymous sign-ins are disabled in this Supabase project. Enable them in Authentication → Providers → Anonymous, then reload.',
    )
  }
  if (/relation .* does not exist|Could not find the table|schema cache/i.test(message)) {
    return new Error(
      'The chat tables are missing. Run supabase/migrations/0001_init.sql and supabase/seed.sql in the Supabase SQL editor.',
    )
  }
  if (/rate limit/i.test(message)) {
    return new Error('Slow down a little — you are sending messages too quickly.')
  }
  if (/row-level security|permission denied/i.test(message)) {
    return new Error('The database refused that action. Check that the RLS policies were applied.')
  }
  return new Error(message)
}

export function createSupabaseBackend(client: SupabaseClient): ChatBackend {
  let profile: Profile | null = null
  const senderCache = new Map<string, Sender>()
  let activeChannel: ReturnType<SupabaseClient['channel']> | null = null
  let channelReady = false
  let lastTypingAt = 0

  function requireProfile(): Profile {
    if (!profile) throw new Error('Chat is still starting up. Try again in a moment.')
    return profile
  }

  async function ensureSession() {
    const { data, error } = await client.auth.getSession()
    if (error) throw friendlyError(error)
    if (data.session) return data.session

    const { data: anonymous, error: signInError } = await client.auth.signInAnonymously()
    if (signInError) throw friendlyError(signInError)
    if (!anonymous.session) {
      throw new Error('Could not start an anonymous session. Check the Supabase Auth settings.')
    }
    return anonymous.session
  }

  async function ensureProfile(userId: string): Promise<Profile> {
    const { data: existing, error: readError } = await client
      .from('profiles')
      .select('id, visible_user_id, display_name, avatar_url')
      .eq('id', userId)
      .maybeSingle<ProfileRow>()

    if (readError) throw friendlyError(readError)
    if (existing) {
      writeStorage(VISIBLE_ID_KEY, existing.visible_user_id)
      saveDisplayName(existing.display_name)
      return mapProfile(existing)
    }

    const storedId = loadOrCreateVisibleUserId()
    let candidate = storedId
    const displayName = loadDisplayName(candidate)

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const { data, error } = await client
        .from('profiles')
        .insert({
          id: userId,
          visible_user_id: candidate,
          display_name: displayName,
        })
        .select('id, visible_user_id, display_name, avatar_url')
        .single<ProfileRow>()

      if (!error && data) {
        writeStorage(VISIBLE_ID_KEY, data.visible_user_id)
        saveDisplayName(data.display_name)
        return mapProfile(data)
      }

      // The handle is already claimed by another account. Generate a fresh one.
      if (error?.code === '23505') {
        candidate = generateVisibleUserId()
        continue
      }

      throw friendlyError(error)
    }

    throw new Error('Could not reserve an AniScroll ID. Please reload and try again.')
  }

  async function hydrateSender(senderId: string): Promise<Sender | null> {
    const cached = senderCache.get(senderId)
    if (cached) return cached

    const { data, error } = await client
      .from('profiles')
      .select('id, visible_user_id, display_name, avatar_url')
      .eq('id', senderId)
      .maybeSingle<ProfileRow>()

    if (error || !data) return null
    const sender: Sender = {
      id: data.id,
      displayName: data.display_name,
      visibleUserId: data.visible_user_id,
    }
    senderCache.set(senderId, sender)
    return sender
  }

  return {
    mode: 'supabase',

    async init() {
      const session = await ensureSession()
      await client.realtime.setAuth(session.access_token).catch(() => undefined)

      profile = await ensureProfile(session.user.id)
      senderCache.set(profile.id, {
        id: profile.id,
        displayName: profile.displayName,
        visibleUserId: profile.visibleUserId,
      })

      const { data, error } = await client
        .from('rooms')
        .select('id, name, description, position')
        .order('position', { ascending: true })

      if (error) throw friendlyError(error)

      const rooms: Room[] = ((data ?? []) as RoomRow[]).map((room) => ({
        id: room.id,
        name: room.name,
        description: room.description ?? '',
        position: room.position ?? 0,
      }))

      if (rooms.length === 0) {
        throw new Error(
          'No chat rooms were found. Run supabase/seed.sql in the Supabase SQL editor.',
        )
      }

      return { profile, rooms }
    },

    async listMessages(roomId, limit = 80) {
      const { data, error } = await client
        .from('messages')
        .select(MESSAGE_SELECT)
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(limit)

      if (error) throw friendlyError(error)
      return ((data ?? []) as unknown as MessageRow[]).map(mapMessage).reverse()
    },

    async sendMessage(roomId, body) {
      const current = requireProfile()
      const trimmed = body.trim()
      if (!trimmed) throw new Error('Message is empty.')
      if (trimmed.length > 2000) throw new Error('Messages are limited to 2000 characters.')

      const { data, error } = await client
        .from('messages')
        .insert({ room_id: roomId, sender_id: current.id, body: trimmed })
        .select(MESSAGE_SELECT)
        .single<MessageRow>()

      if (error) throw friendlyError(error)
      if (!data) throw new Error('The message was not saved. Please try again.')

      const message = mapMessage(data)
      if (!message.sender) {
        message.sender = {
          id: current.id,
          displayName: current.displayName,
          visibleUserId: current.visibleUserId,
        }
      }
      return message
    },

    async deleteMessage(id) {
      const current = requireProfile()
      const { error } = await client
        .from('messages')
        .delete()
        .eq('id', id)
        .eq('sender_id', current.id)

      if (error) throw friendlyError(error)
    },

    async reportMessage(id, reason, details) {
      requireProfile()
      const trimmedReason = reason.trim()
      if (!trimmedReason) throw new Error('Choose a reason for the report.')

      const { error } = await client.rpc('submit_report', {
        target_message_id: id,
        target_reason: trimmedReason,
        target_details: details?.trim() || null,
      })

      if (error) throw friendlyError(error)
    },

    async updateDisplayName(name) {
      const current = requireProfile()
      const normalized = normalizeDisplayName(name)
      if (normalized.length === 0) throw new Error('Please choose a name.')

      const { data, error } = await client
        .from('profiles')
        .update({ display_name: normalized })
        .eq('id', current.id)
        .select('id, visible_user_id, display_name, avatar_url')
        .single<ProfileRow>()

      if (error) throw friendlyError(error)
      saveDisplayName(normalized)
      profile = mapProfile(data)
      senderCache.set(profile.id, {
        id: profile.id,
        displayName: profile.displayName,
        visibleUserId: profile.visibleUserId,
      })
      return profile
    },

    sendTyping() {
      const current = profile
      if (!current || !activeChannel || !channelReady) return

      const now = Date.now()
      if (now - lastTypingAt < 1800) return
      lastTypingAt = now

      void activeChannel
        .send({
          type: 'broadcast',
          event: 'typing',
          payload: { id: current.id, displayName: current.displayName },
        })
        .catch(() => undefined)
    },

    subscribe(roomId, handlers: SubscriptionHandlers) {
      const current = requireProfile()
      handlers.onStatus('connecting')
      channelReady = false

      const channel = client.channel(`room:${roomId}`, {
        config: {
          presence: { key: current.id },
          broadcast: { self: false },
        },
      })
      activeChannel = channel

      channel.on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as MessageRow
          void hydrateSender(row.sender_id).then((sender) => {
            handlers.onMessage({
              id: row.id,
              roomId: row.room_id,
              senderId: row.sender_id,
              body: row.body,
              createdAt: row.created_at,
              sender,
            })
          })
        },
      )

      channel.on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const old = payload.old as { id?: string }
          if (old?.id) handlers.onMessageDeleted(old.id)
        },
      )

      channel.on('presence', { event: 'sync' }, () => {
        handlers.onPresence(Object.keys(channel.presenceState()).length)
      })

      channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
        const user = payload as Partial<TypingUser>
        if (!user?.id || user.id === current.id) return
        handlers.onTyping({
          id: user.id,
          displayName: user.displayName || 'Someone',
        })
      })

      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          channelReady = true
          handlers.onStatus('online')
          void channel
            .track({
              id: current.id,
              displayName: current.displayName,
            })
            .catch(() => undefined)
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          channelReady = false
          handlers.onStatus('offline')
        }
      })

      return () => {
        if (activeChannel === channel) {
          activeChannel = null
          channelReady = false
        }
        void client.removeChannel(channel)
      }
    },
  }
}
