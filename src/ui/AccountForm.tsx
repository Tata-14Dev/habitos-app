/** Sign in / create account (email + password). Used in the welcome screen and in Ajustes. */
import { useState } from 'react'
import { signIn, signUp } from '../data/sync'
import { Button, Field, inputCls } from './components'
import { t } from './i18n'

/** The data layer returns Spanish messages: translate the ones people actually run into. */
const ERRORS: Record<string, string> = {
  'Mail o contraseña incorrectos.': t('Mail o contraseña incorrectos.'),
  'Ya existe una cuenta con ese mail. Iniciá sesión.': t('Ya existe una cuenta con ese mail. Iniciá sesión.'),
  'La contraseña tiene que tener al menos 6 caracteres.': t('La contraseña tiene que tener al menos 6 caracteres.'),
  'Sin conexión. Probá de nuevo cuando tengas internet.': t('Sin conexión. Probá de nuevo cuando tengas internet.'),
}

export function AccountForm({ initialMode = 'in' }: { initialMode?: 'in' | 'up' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState(initialMode)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const pick = (m: 'in' | 'up') => {
    setMode(m)
    setError(null)
  }
  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Button variant={mode === 'in' ? 'primary' : 'soft'} aria-pressed={mode === 'in'} onClick={() => pick('in')}>
          {t('Iniciar sesión')}
        </Button>
        <Button variant={mode === 'up' ? 'primary' : 'soft'} aria-pressed={mode === 'up'} onClick={() => pick('up')}>
          {t('Crear cuenta')}
        </Button>
      </div>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const err = await (mode === 'in' ? signIn : signUp)(email.trim(), password)
          setError(err && (ERRORS[err] ?? err))
          setBusy(false)
        }}
      >
        <Field label={t('Mail')}>
          <input type="email" autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label={t('Contraseña')} hint={mode === 'up' ? t('Mínimo 6 caracteres. El iPhone te ofrece guardarla en el llavero.') : undefined}>
          <input
            type="password"
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            className={inputCls}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? '…' : mode === 'in' ? t('Entrar') : t('Crear mi cuenta')}
        </Button>
      </form>
    </>
  )
}
