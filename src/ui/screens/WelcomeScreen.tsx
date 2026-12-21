/**
 * First thing a visitor without a session sees (see data/welcome.ts): what the app does and the
 * sign in / sign up form, so nobody has to guess that it lives in Ajustes.
 */
import { enterDemo } from '../../data/demoFlag'
import { hadAccount } from '../../data/welcome'
import { AccountForm } from '../AccountForm'
import { Button, Card } from '../components'
import { t } from '../i18n'

const FEATURES: [string, string, string][] = [
  ['✅', t('Hábitos'), t('Marcalos con un toque y mirá tus rachas y tu año.')],
  ['📚', t('Planes de estudio'), t('Decís la fecha del examen y te digo cuánto hacer por día.')],
  ['📝', t('Tareas'), t('Dictá tu día y se arma la lista sola.')],
  ['🔄', t('En todos tus dispositivos'), t('Lo que cargás en el celular aparece en la compu.')],
]

export function WelcomeScreen({ onSkip }: { onSkip: () => void }) {
  const returning = hadAccount()
  return (
    <main className="mx-auto min-h-dvh max-w-xl space-y-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
      <header className="text-center">
        <img src="/pwa-192x192.png" alt="" className="mx-auto size-16 rounded-2xl shadow-sm" />
        <h1 className="mx-auto mt-4 pb-1 text-3xl font-semibold text-brand">{returning ? t('¡Hola de nuevo!') : t('Te damos la bienvenida')}</h1>
        <p className="mt-2 text-ink-soft dark:text-neutral-400">
          {returning ? t('Iniciá sesión para ver tus hábitos, planes y tareas.') : t('Tus hábitos, tus planes de estudio y tus tareas, en un solo lugar.')}
        </p>
      </header>

      {!returning && (
        <ul className="grid grid-cols-2 gap-3">
          {FEATURES.map(([icon, title, text]) => (
            <li key={title} className="rounded-2xl bg-white p-3 shadow-sm dark:bg-neutral-800">
              <p className="text-sm font-medium">
                <span aria-hidden>{icon}</span> {title}
              </p>
              <p className="mt-1 text-xs text-ink-soft dark:text-neutral-400">{text}</p>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <AccountForm initialMode={returning ? 'in' : 'up'} />
      </Card>

      <div className="text-center">
        <Button variant="ghost" className="underline" onClick={onSkip}>
          {t('Seguir sin cuenta')}
        </Button>
        <p className="text-xs text-ink-soft dark:text-neutral-400">
          {t('Tus datos quedan solo en este dispositivo. Podés crear la cuenta después, desde Ajustes, sin perder nada.')}
        </p>
        {!returning && (
          <Button variant="ghost" className="mt-3 text-sm underline" onClick={enterDemo}>
            {t('🧪 Probar la demo')}
          </Button>
        )}
      </div>
    </main>
  )
}
