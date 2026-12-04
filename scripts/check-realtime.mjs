/**
 * End-to-end Realtime check.
 *
 * Usage:
 *   npm run check:realtime
 *
 * Two anonymous clients sign in. One subscribes to INSERT events on the lounge;
 * the other sends a message. The message is deleted afterwards. This validates
 * the Realtime publication, RLS visibility, and websocket delivery.
 */

import { createClient } from '@supabase/supabase-js'

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function generateVisibleUserId() {
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  let output = ''
  let buffer = 0
  let bits = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += ALPHABET[(buffer >>> (bits - 5)) & 0x1f]
      bits -= 5
      buffer &= bits === 0 ? 0 : (1 << bits) - 1
    }
  }
  if (bits > 0) output += ALPHABET[(buffer << (5 - bits)) & 0x1f]
  return `AS-${output.match(/.{1,4}/g).join('-')}`
}

function fail(message, detail) {
  console.error(`\n✗ ${message}`)
  if (detail) console.error(`  ${detail}`)
  process.exit(1)
}

try {
  process.loadEnvFile?.('.env')
} catch {
  // No .env.
}

const url = process.env.VITE_SUPABASE_URL?.trim()
const key = (process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()
if (!url || !key || url.includes('your-project-ref')) {
  fail('Missing Supabase configuration in .env.')
}

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const listener = createClient(url, key, options)
const sender = createClient(url, key, options)

async function signIn(client, name) {
  const { data, error } = await client.auth.signInAnonymously()
  if (error) fail('Anonymous sign-in failed.', error.message)
  const id = data.user?.id
  if (!id) fail('No user returned from anonymous sign-in.')

  const { data: existing } = await client
    .from('profiles')
    .select('id')
    .eq('id', id)
    .maybeSingle()

  if (!existing) {
    const { error: profileError } = await client.from('profiles').insert({
      id,
      visible_user_id: generateVisibleUserId(),
      display_name: name,
    })
    if (profileError) fail(`Could not create profile for ${name}.`, profileError.message)
  }
  return id
}

console.log('→ Signing in two anonymous clients…')
const listenerId = await signIn(listener, 'Realtime Listener')
const senderId = await signIn(sender, 'Realtime Sender')
console.log(`✓ Listener ${listenerId.slice(0, 8)}… / sender ${senderId.slice(0, 8)}…`)

const marker = `Realtime check ${Date.now()}`
const channel = listener.channel('realtime-check')
let sent = false

async function sendTestMessage() {
  if (sent) return
  sent = true
  console.log('✓ Listener ready — sending test message')
  const { error } = await sender
    .from('messages')
    .insert({ room_id: 'lounge', sender_id: senderId, body: marker })
  if (error) throw new Error(`Could not send the test message: ${error.message}`)
}

const received = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out waiting for the INSERT event')), 20000)

  // The server confirms when the postgres_changes replication listener is
  // actually ready. Writing immediately after SUBSCRIBED can fall into a small
  // gap where the event is missed.
  channel.on('system', '*', (payload) => {
    if (payload?.extension === 'postgres_changes' && payload?.status === 'ok') {
      void sendTestMessage().catch((error) => {
        clearTimeout(timer)
        reject(error)
      })
    }
  })

  channel.on(
    'postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'messages', filter: 'room_id=eq.lounge' },
    (payload) => {
      const row = payload.new
      if (row?.body === marker) {
        clearTimeout(timer)
        resolve(row)
      }
    },
  )

  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      console.log('✓ Listener subscribed')
      // Fallback for servers that do not emit the system message.
      setTimeout(() => {
        void sendTestMessage().catch((error) => {
          clearTimeout(timer)
          reject(error)
        })
      }, 1500)
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      clearTimeout(timer)
      reject(new Error(`Realtime channel status: ${status}`))
    }
  })
})

try {
  const row = await received
  console.log(`✓ Realtime INSERT received (${row.id})`)

  const { error: deleteError } = await sender.from('messages').delete().eq('id', row.id)
  if (deleteError) fail('Could not delete the test message.', deleteError.message)
  console.log('✓ Test message deleted')
  console.log('\nRealtime is working.\n')
} catch (error) {
  fail('Realtime check failed.', error.message)
} finally {
  await listener.removeChannel(channel)
  process.exit(0)
}
