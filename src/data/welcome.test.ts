import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hadAccount, hasStoredSession, needsWelcome, rememberAccount, sessionStorageKey, skipWelcome, welcomeSkipped } from './welcome'

const URL_ = 'https://abcd.supabase.co'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('welcome', () => {
  const visitor = { syncConfigured: true, signedOut: true, storedSession: false, skipped: false }

  it('only for visitors without a session who did not skip it', () => {
    expect(needsWelcome(visitor)).toBe(true)
    expect(needsWelcome({ ...visitor, signedOut: false })).toBe(false)
    expect(needsWelcome({ ...visitor, skipped: true })).toBe(false)
    expect(needsWelcome({ ...visitor, syncConfigured: false })).toBe(false) // demo, or no Supabase
    // Starting up, or offline with an expired token: the session is saved, so no welcome.
    expect(needsWelcome({ ...visitor, storedSession: true })).toBe(false)
  })

  it('finds the saved session under the key supabase-js uses', () => {
    expect(sessionStorageKey(URL_)).toBe('sb-abcd-auth-token')
    expect(hasStoredSession(URL_)).toBe(false)
    localStorage.setItem('sb-abcd-auth-token', '{}')
    expect(hasStoredSession(URL_)).toBe(true)
    expect(hasStoredSession(undefined)).toBe(false)
  })

  it('signing in forgets "Seguir sin cuenta", so it shows again after signing out', () => {
    skipWelcome()
    expect(welcomeSkipped()).toBe(true)
    rememberAccount()
    expect([welcomeSkipped(), hadAccount()]).toEqual([false, true])
  })

  it('works with storage blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
      removeItem: () => { throw new Error('blocked') },
    })
    skipWelcome()
    expect(welcomeSkipped()).toBe(true)
  })
})
