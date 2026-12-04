/**
 * End-to-end Supabase check.
 *
 * Usage:
 *   cp .env.example .env   # fill in URL + publishable/anon key
 *   npm run check:supabase
 *
 * It signs in anonymously, reads rooms, creates the caller's profile, sends a
 * message, and deletes it again. It prints a clear failure reason instead of a
 * stack trace. Requires the SQL migration and seed to have been applied.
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
  // No .env; fall through to the checks below.
}

const url = process.env.VITE_SUPABASE_URL?.trim()
const key = (process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()

if (!url || !key || url.includes('your-project-ref')) {
  fail(
    'Missing Supabase configuration.',
    'Copy .env.example to .env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
  )
}

const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

console.log('→ Signing in anonymously…')
const { data: auth, error: authError } = await client.auth.signInAnonymously()
if (authError) {
  if (/anonymous/i.test(authError.message)) {
    fail(
      'Anonymous sign-ins are disabled.',
      'Enable Authentication → Providers → Anonymous in the Supabase dashboard.',
    )
  }
  fail('Anonymous sign-in failed.', authError.message)
}

const userId = auth.user?.id
if (!userId) fail('Anonymous sign-in returned no user.')
console.log(`✓ Signed in as ${userId}`)

console.log('→ Reading rooms…')
const { data: rooms, error: roomError } = await client.from('rooms').select('id, name')
if (roomError) {
  fail('Could not read rooms. Run the SQL migration and seed first.', roomError.message)
}
if (!rooms?.length) fail('No rooms found. Run supabase/seed.sql.')
console.log(`✓ ${rooms.length} rooms: ${rooms.map((room) => room.name).join(', ')}`)

console.log('→ Creating a profile…')
const { data: existing, error: profileReadError } = await client
  .from('profiles')
  .select('id, visible_user_id, display_name')
  .eq('id', userId)
  .maybeSingle()

if (profileReadError) fail('Could not read profiles.', profileReadError.message)

let profile = existing
if (!profile) {
  const { data, error } = await client
    .from('profiles')
    .insert({
      id: userId,
      visible_user_id: generateVisibleUserId(),
      display_name: 'Setup Check',
    })
    .select('id, visible_user_id, display_name')
    .single()

  if (error) {
    if (/row-level security|permission denied/i.test(error.message)) {
      fail('Profile insert blocked by RLS. Re-run the migration.', error.message)
    }
    fail('Could not create a profile.', error.message)
  }
  profile = data
}
console.log(`✓ Profile: ${profile.display_name} (${profile.visible_user_id})`)

console.log('→ Sending a test message…')
const { data: message, error: sendError } = await client
  .from('messages')
  .insert({ room_id: rooms[0].id, sender_id: userId, body: 'Setup check — deleting this now.' })
  .select('id, body')
  .single()

if (sendError) {
  fail('Could not send a message. Check the messages policies and rate limit trigger.', sendError.message)
}
console.log(`✓ Message inserted (${message.id})`)

const { error: deleteError } = await client.from('messages').delete().eq('id', message.id)
if (deleteError) fail('Could not delete the test message.', deleteError.message)
console.log('✓ Test message deleted')

console.log('\nAll good. The real Supabase backend is working.\n')
process.exit(0)
