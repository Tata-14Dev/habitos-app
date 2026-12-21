import { describe, expect, it } from 'vitest'
import { parseRecoveryHash } from './recovery'

describe('parseRecoveryHash', () => {
  it('a recovery link brings the keys', () => {
    expect(parseRecoveryHash('#access_token=aaa&expires_in=3600&refresh_token=rrr&token_type=bearer&type=recovery')).toEqual({
      kind: 'link',
      accessToken: 'aaa',
      refreshToken: 'rrr',
    })
  })

  it('an old or already used link', () => {
    expect(parseRecoveryHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=')).toEqual({ kind: 'expired' })
  })

  it('anything else is ignored', () => {
    expect(parseRecoveryHash('')).toBeNull()
    expect(parseRecoveryHash('#seccion')).toBeNull()
    expect(parseRecoveryHash('#access_token=aaa&refresh_token=rrr&type=magiclink')).toBeNull()
    expect(parseRecoveryHash('#access_token=aaa&type=recovery')).toBeNull()
  })
})
