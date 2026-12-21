/** Sign in / create account / recover the password. Used in the welcome screen and in Ajustes. */
import { useState } from 'react'
import { requestPasswordReset, signIn, signUp } from '../data/sync'
import { authErrorText } from './authErrors'
import { Button, Field, inputCls } from './components'
import { t } from './i18n'

type Mode = 'in' | 'up' | 'forgot'

export function AccountForm({ initialMode = 'in' }: { initialMode?: Mode }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState(initialMode)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const pick = (m: Mode) => {
    setMode(m)
    setError(null)
    setSent(false)
  }
  const forgot = mode === 'forgot'
  return (
    <>
      {forgot ? (
        <div className="mb-3">
          <h2 className="font-medium">{t('Recuperar la contraseña')}</h2>
          <p className="mt-1 text-sm text-ink-soft dark:text-neutral-400">{t('Poné el mail de tu cuenta y te mando un enlace para elegir una contraseña nueva.')}</p>
        </div>
      ) : (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Button variant={mode === 'in' ? 'primary' : 'soft'} aria-pressed={mode === 'in'} onClick={() => pick('in')}>
            {t('Iniciar sesión')}
          </Button>
          <Button variant={mode === 'up' ? 'primary' : 'soft'} aria-pressed={mode === 'up'} onClick={() => pick('up')}>
            {t('Crear cuenta')}
          </Button>
        </div>
      )}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setSent(false)
          const mail = email.trim()
          const err = forgot ? await requestPasswordReset(mail) : await (mode === 'in' ? signIn : signUp)(mail, password)
          setError(authErrorText(err))
          setSent(forgot && !err)
          setBusy(false)
        }}
      >
        <Field label={t('Mail')}>
          <input type="email" autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        {!forgot && (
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
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        {/* Same answer whether the account exists or not: it doesn't reveal who has one. */}
        {sent && (
          <p role="status" className="rounded-xl bg-primary/15 p-3 text-sm dark:bg-primary/10">
            {t('📬 Si hay una cuenta con ese mail, te llega un enlace en unos minutos. Fijate también en spam.')}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? '…' : forgot ? t('Mandame el enlace') : mode === 'in' ? t('Entrar') : t('Crear mi cuenta')}
        </Button>
      </form>
      {mode !== 'up' && (
        <Button variant="ghost" className="mt-2 w-full text-sm underline" onClick={() => pick(forgot ? 'in' : 'forgot')}>
          {forgot ? t('Volver a iniciar sesión') : t('Olvidé mi contraseña')}
        </Button>
      )}
    </>
  )
}
