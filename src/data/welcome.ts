/**
 * Who sees the welcome screen: visitors without a session who haven't chosen to go on without an
 * account. Both choices are remembered on the device (not synced: there's no account to sync to).
 */
const SKIP_KEY = 'habitos.welcomeSkipped'
const HAD_ACCOUNT_KEY = 'habitos.hadAccount'

// Fallback for browsers that block storage: the choice lasts until the page is reloaded.
const memory = new Map<string, string>()

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

function write(key: string, value: string | null) {
  if (value === null) memory.delete(key)
  else memory.set(key, value)
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage blocked: `memory` has it.
  }
}

/** Where supabase-js keeps the session by default: "sb-<project>-auth-token". */
export const sessionStorageKey = (supabaseUrl: string) => `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`

/**
 * Is there a session saved on this device? Unlike the sync status, it's known right away on
 * startup and it's still there offline with an expired token (supabase-js reports no session
 * then, but keeps it to renew it later). It's gone after signing out or if it was revoked.
 */
export const hasStoredSession = (supabaseUrl: string | undefined) => !!supabaseUrl && read(sessionStorageKey(supabaseUrl)) !== null

/** "Seguir sin cuenta". */
export const skipWelcome = () => write(SKIP_KEY, '1')
export const welcomeSkipped = () => read(SKIP_KEY) !== null

/** On sign-in: the welcome comes back after signing out, offering to sign in instead of up. */
export function rememberAccount() {
  write(SKIP_KEY, null)
  write(HAD_ACCOUNT_KEY, '1')
}
export const hadAccount = () => read(HAD_ACCOUNT_KEY) !== null

export function needsWelcome(s: { syncConfigured: boolean; signedOut: boolean; storedSession: boolean; skipped: boolean }): boolean {
  return s.syncConfigured && s.signedOut && !s.storedSession && !s.skipped
}
