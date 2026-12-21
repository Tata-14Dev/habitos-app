/** Where the password recovery mail lands: choose the new password, or ask for another link. */
import { useState } from 'react'
import type { RecoveryLink } from '../../data/recovery'
import { setNewPassword } from '../../data/sync'
import { AccountForm } from '../AccountForm'
import { authErrorText } from '../authErrors'
import { Button, Card, Field, inputCls } from '../components'
import { t } from '../i18n'

export function NewPasswordScreen({ link, onDone }: { link: RecoveryLink; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const expired = link.kind === 'expired'
  return (
    <main className="mx-auto min-h-dvh max-w-xl space-y-6 px-4 pb-8 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <header className="text-center">
        <img src="/pwa-192x192.png" alt="" className="mx-auto size-16 rounded-2xl shadow-sm" />
        <h1 className="mx-auto mt-4 pb-1 text-3xl font-semibold text-brand">{expired ? t('El enlace no sirve más') : t('Elegí tu contraseña nueva')}</h1>
        {expired && <p className="mt-2 text-ink-soft dark:text-neutral-400">{t('Venció o ya se usó. Pedí otro y abrí el último que te llegue.')}</p>}
      </header>
      <Card>
        {link.kind === 'expired' ? (
          <AccountForm initialMode="forgot" />
        ) : (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              const err = await setNewPassword(link, password)
              setBusy(false)
              if (err) setError(authErrorText(err))
              else onDone()
            }}
          >
            <Field label={t('Contraseña nueva')} hint={t('Mínimo 6 caracteres. El iPhone te ofrece guardarla en el llavero.')}>
              <input type="password" autoComplete="new-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoFocus />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" className="w-full" disabled={busy}>
              {busy ? '…' : t('Guardar y entrar')}
            </Button>
            <p className="text-xs text-ink-soft dark:text-neutral-400">
              {t('¿Usás la app instalada en el celular? El enlace se abre en el navegador: después entrá en la app con la contraseña nueva.')}
            </p>
          </form>
        )}
      </Card>
      <div className="text-center">
        <Button variant="ghost" className="underline" onClick={onDone}>
          {t('Volver a la app')}
        </Button>
      </div>
    </main>
  )
}
