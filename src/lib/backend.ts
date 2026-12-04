import { createDemoBackend } from './demo'
import { isSupabaseConfigured, supabase } from './supabase'
import { createSupabaseBackend } from './supabase-backend'
import type { ChatBackend } from './types'

/**
 * The whole app talks to one of two backends:
 *
 * - `supabase` when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are present
 * - `demo` otherwise, so the UI is fully usable before a project is connected
 */
export const backend: ChatBackend =
  isSupabaseConfigured && supabase ? createSupabaseBackend(supabase) : createDemoBackend()
