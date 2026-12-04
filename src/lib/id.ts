/**
 * AniScroll visible user IDs.
 *
 * This is a TypeScript port of the Android generator in
 * `domain/src/main/java/mihon/domain/profile/VisibleUserId.kt`:
 * 80 random bits encoded as 16 Crockford Base32 characters, grouped in fours.
 *
 * The ID is a public, human-readable handle. It is NOT a secret and must never
 * be used on its own as proof of identity. Supabase anonymous auth provides the
 * secure identity; this handle is what people see.
 */

const RANDOM_BYTE_COUNT = 10
const PREFIX = 'AS'
const GROUP_SIZE = 4
const BASE32_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CANONICAL_ID_REGEX = /^AS(?:-[0-9A-HJKMNP-TV-Z]{4}){4}$/

export function generateVisibleUserId(): string {
  const bytes = new Uint8Array(RANDOM_BYTE_COUNT)
  crypto.getRandomValues(bytes)

  let output = ''
  let buffer = 0
  let bitsInBuffer = 0

  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bitsInBuffer += 8

    while (bitsInBuffer >= 5) {
      const index = (buffer >>> (bitsInBuffer - 5)) & 0x1f
      output += BASE32_ALPHABET[index]
      bitsInBuffer -= 5
      buffer &= bitsInBuffer === 0 ? 0 : (1 << bitsInBuffer) - 1
    }
  }

  if (bitsInBuffer > 0) {
    output += BASE32_ALPHABET[(buffer << (5 - bitsInBuffer)) & 0x1f]
  }

  const groups = output.match(new RegExp(`.{1,${GROUP_SIZE}}`, 'g')) ?? []
  return `${PREFIX}-${groups.join('-')}`
}

export function isCanonicalVisibleUserId(value: string): boolean {
  return CANONICAL_ID_REGEX.test(value)
}

export function defaultDisplayName(visibleUserId: string): string {
  const compact = visibleUserId.replace(/-/g, '')
  const suffix = compact.slice(-4)
  return `Reader ${suffix}`
}
