import { defaultDisplayName, generateVisibleUserId } from './id'

export const VISIBLE_ID_KEY = 'aniscroll:visible-id'
export const DISPLAY_NAME_KEY = 'aniscroll:display-name'
export const LAST_ROOM_KEY = 'aniscroll-chat:last-room'
export const DEMO_PROFILE_KEY = 'aniscroll-chat:demo:profile'
export const DEMO_MESSAGES_KEY = 'aniscroll-chat:demo:messages'

export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode, quota). The app still works
    // for the current session, it just cannot remember the identity.
  }
}

export function loadOrCreateVisibleUserId(): string {
  const stored = readStorage(VISIBLE_ID_KEY)?.trim()
  if (stored) return stored

  const generated = generateVisibleUserId()
  writeStorage(VISIBLE_ID_KEY, generated)
  return generated
}

export function loadDisplayName(visibleUserId: string): string {
  const stored = readStorage(DISPLAY_NAME_KEY)?.trim()
  return stored || defaultDisplayName(visibleUserId)
}

export function saveDisplayName(name: string): void {
  writeStorage(DISPLAY_NAME_KEY, name)
}

export function normalizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 32)
}
