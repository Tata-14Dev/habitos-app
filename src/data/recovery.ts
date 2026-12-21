/**
 * Password recovery links. Supabase's mail opens the app with the keys in the URL hash
 * (`#access_token=…&refresh_token=…&type=recovery`) or with an error if the link is old or used.
 *
 * We read it ourselves (supabase-js has `detectSessionInUrl` off) because it would sign the person
 * in as soon as the link opens; here nothing happens until the new password is saved.
 */
export type RecoveryLink = { kind: 'link'; accessToken: string; refreshToken: string } | { kind: 'expired' }

export function parseRecoveryHash(hash: string): RecoveryLink | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const accessToken = p.get('access_token')
  const refreshToken = p.get('refresh_token')
  if (p.get('type') === 'recovery' && accessToken && refreshToken) return { kind: 'link', accessToken, refreshToken }
  // Recovery is the only link the app mails, so an error in the hash is always about one.
  return p.get('error_code') ? { kind: 'expired' } : null
}

/** Reads the link once at startup and takes the keys out of the address bar and the history. */
function takeLink(): RecoveryLink | null {
  if (typeof window === 'undefined') return null
  const link = parseRecoveryHash(window.location.hash)
  if (link) window.history.replaceState(null, '', window.location.pathname + window.location.search)
  return link
}

let current = takeLink()

export const recoveryLink = () => current
export const finishRecovery = () => {
  current = null
}
