import { useRef, useState } from 'react'
import { exportBackup, downloadFile, importBackup } from '../../data/backup'
import { updateSettings } from '../../data/repo'
import { DEMO, enterDemo, exitDemo } from '../../data/demoFlag'
import { loadExample } from '../../data/seed'
import { syncConfigured } from '../../data/supabase'
import { signIn, signOut, signUp, syncNow } from '../../data/sync'
import { todayISO } from '../../domain/dates'
import { Button, Card, cx, Field, inputCls, SectionTitle } from '../components'
import { usePendingChanges, useSettings, useSyncState } from '../hooks'
import { getLangPref, LANG, setLangPref, t, tn, type LangPref } from '../i18n'
import { getThemePref, setThemePref, type ThemePref } from '../theme'
import { ColorsCard } from './ColorsCard'
import { RemindersCard } from './RemindersCard'
import { ShortcutsCard } from './ShortcutsCard'
import { downloadCsv, type CsvKind } from '../exportCsv'

export function SettingsScreen() {
  const settings = useSettings()
  const [theme, setTheme] = useState<ThemePref>(getThemePref())
  const lang = getLangPref()
  const [msg, setMsg] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div className="space-y-5">
      <h1 className="pt-2 text-2xl font-semibold text-brand">{t('Ajustes')}</h1>

      <AccountCard />
      <ColorsCard />
      <RemindersCard />
      <ShortcutsCard />

      <Card>
        <SectionTitle>{t('Apariencia')}</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['system', t('Automático')],
              ['light', t('Claro')],
              ['dark', t('Oscuro')],
            ] as const
          ).map(([v, label]) => (
            <Button
              key={v}
              variant={theme === v ? 'primary' : 'soft'}
              onClick={() => {
                setThemePref(v)
                setTheme(v)
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        <p className="mb-1 mt-4 text-sm text-ink-soft dark:text-neutral-400">{t('Idioma')}</p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('Idioma')}>
          {(
            [
              ['system', t('Automático')],
              ['es', 'Español'],
              ['en', 'English'],
            ] as [LangPref, string][]
          ).map(([v, label]) => (
            <Button key={v} variant={lang === v ? 'primary' : 'soft'} aria-pressed={lang === v} onClick={() => v !== lang && setLangPref(v)}>
              {label}
            </Button>
          ))}
        </div>
        <label className="mt-3 flex min-h-11 items-center justify-between gap-3">
          <span>{t('La semana empieza el lunes')}</span>
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={settings.weekStartsMonday}
            onChange={(e) => void updateSettings({ weekStartsMonday: e.target.checked })}
          />
        </label>
      </Card>

      <Card>
        <SectionTitle>{t('Salud')}</SectionTitle>
        <label className="flex min-h-11 items-center justify-between gap-3">
          <span>
            {t('Seguimiento de peso y calorías')}
            <span className="block text-xs text-ink-soft dark:text-neutral-400">{t('Suma la pestaña 🍎 Salud y un resumen en Hoy.')}</span>
          </span>
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={!!settings.healthEnabled}
            onChange={(e) => void updateSettings({ healthEnabled: e.target.checked })}
          />
        </label>
      </Card>

      <Card>
        <SectionTitle>{t('Finanzas')}</SectionTitle>
        <label className="flex min-h-11 items-center justify-between gap-3">
          <span>
            {t('Gastos, ingresos y ahorro')}
            <span className="block text-xs text-ink-soft dark:text-neutral-400">
              {t('Suma la pestaña 💰 Finanzas: gastos dictados o con formulario, pesos y dólares, presupuestos, fijos y cuotas, y metas de ahorro.')}
            </span>
          </span>
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={!!settings.financeEnabled}
            onChange={(e) => void updateSettings({ financeEnabled: e.target.checked })}
          />
        </label>
      </Card>

      <Card>
        <SectionTitle>{t('Datos')}</SectionTitle>
        <div className="space-y-2">
          <Button
            className="w-full"
            onClick={async () => {
              const data = await exportBackup()
              downloadFile(`habitos-${todayISO()}.json`, JSON.stringify(data, null, 2))
            }}
          >
            {t('⬇️ Exportar respaldo (JSON)')}
          </Button>
          <Button className="w-full" onClick={() => fileRef.current?.click()}>
            {t('⬆️ Importar respaldo')}
          </Button>
          <p className="pt-2 text-sm text-ink-soft dark:text-neutral-400">{t('Exportar a planilla (CSV, para Excel o Google Sheets)')}</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['habits', t('✅ Hábitos')],
                ['plans', t('📚 Planes')],
                ['tasks', t('📝 Tareas')],
                ['health', t('⚖️ Salud')],
                ['money', t('💰 Finanzas')],
              ] as [CsvKind, string][]
            ).map(([kind, label]) => (
              <Button key={kind} onClick={() => void downloadCsv(kind).then((n) => setMsg(tn(n, '✅ Exportada 1 fila.', '✅ Exportadas {n} filas.')))}>
                {label}
              </Button>
            ))}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const n = await importBackup(JSON.parse(await file.text()))
                setMsg(tn(n, '✅ Se importó 1 registro.', '✅ Se importaron {n} registros.'))
              } catch (err) {
                setMsg(`⚠️ ${(err as Error).message}`)
              }
            }}
          />
          {msg && <p className="text-sm">{msg}</p>}
        </div>
      </Card>

      <ExamplesCard />
    </div>
  )
}

/** Everything to try the app with sample data lives here, so the other screens stay clean. */
function ExamplesCard() {
  const [msg, setMsg] = useState<string | null>(null)
  const hint = 'text-xs text-ink-soft dark:text-neutral-400'
  return (
    <Card>
      <SectionTitle>{t('Datos de ejemplo')}</SectionTitle>
      <div className="space-y-2">
        {DEMO ? (
          <Button className="w-full" onClick={exitDemo}>
            {t('🧪 Salir del modo demo')}
          </Button>
        ) : (
          <>
            <Button className="w-full" onClick={enterDemo}>
              {t('🧪 Probar la demo')}
            </Button>
            <p className={hint}>
              {t('Mirá la app con seis semanas de datos de ejemplo: hábitos, un curso a mitad de camino, gráficos y salud. No toca tus datos.')}
            </p>
          </>
        )}
        <Button
          className="w-full"
          onClick={async () =>
            setMsg((await loadExample()) ? t('✅ Ejemplo cargado: plan SOC Level 1 con etapas y el hábito "Estudiar SOC".') : t('El ejemplo ya estaba cargado.'))
          }
        >
          {t('📋 Cargar el plan de ejemplo')}
        </Button>
        <p className={hint}>{t('Este sí se agrega a tus planes y hábitos.')}</p>
        {msg && <p className="text-sm">{msg}</p>}
      </div>
    </Card>
  )
}

function AccountCard() {
  const sync = useSyncState()
  const pending = usePendingChanges()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!syncConfigured) {
    return (
      <Card>
        <SectionTitle>{t('Cuenta y sincronización')}</SectionTitle>
        <p className="text-sm text-ink-soft dark:text-neutral-400">
          {DEMO
            ? t('En el modo demo no hay cuenta ni sincronización: los datos de ejemplo viven solo en este navegador.')
            : t('La sincronización no está configurada todavía (faltan las claves de Supabase en .env.local). Todo se guarda en este dispositivo.')}
        </p>
      </Card>
    )
  }

  if (sync.status !== 'signedOut') {
    const label: Record<string, string> = {
      idle: t('✅ Sincronizado'),
      syncing: t('🔄 Sincronizando…'),
      offline: t('📴 Sin conexión: se sube cuando vuelva internet'),
      error: t('⚠️ Error: {msg}', { msg: sync.error ?? '' }),
    }
    return (
      <Card>
        <SectionTitle>{t('Cuenta y sincronización')}</SectionTitle>
        <p className="text-base">{sync.email}</p>
        <p className="mt-1 text-sm">
          {label[sync.status] ?? ''}
          {sync.realtime && <span className="ml-2 text-xs text-ink-soft dark:text-neutral-400">{t('⚡ en vivo')}</span>}
        </p>
        <p className="text-xs text-ink-soft dark:text-neutral-400">
          {pending > 0 ? tn(pending, '1 cambio sin subir', '{n} cambios sin subir') + ' · ' : ''}
          {sync.lastSyncAt
            ? t('Última vez: {time}', {
                time: new Date(sync.lastSyncAt).toLocaleTimeString(LANG === 'en' ? 'en-US' : 'es-AR', { hour: '2-digit', minute: '2-digit' }),
              })
            : ''}
        </p>
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={() => void syncNow()}>
            {t('Sincronizar ahora')}
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              if (!confirm(t('¿Cerrar sesión? Se borra la copia local de este dispositivo (tus datos quedan en la nube).'))) return
              const err = await signOut()
              if (err) alert(err)
            }}
          >
            {t('Salir')}
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card>
      <SectionTitle>{t('Cuenta y sincronización')}</SectionTitle>
      <p className="mb-3 text-sm text-ink-soft dark:text-neutral-400">
        {t('Entrá con la misma cuenta en el teléfono y en la compu para tener todo sincronizado. Solo la primera vez en cada dispositivo, sin mails de confirmación.')}
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Button variant={mode === 'in' ? 'primary' : 'soft'} onClick={() => setMode('in')}>
          {t('Iniciar sesión')}
        </Button>
        <Button variant={mode === 'up' ? 'primary' : 'soft'} onClick={() => setMode('up')}>
          {t('Crear cuenta')}
        </Button>
      </div>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(await (mode === 'in' ? signIn : signUp)(email.trim(), password))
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
        {error && <p className={cx('text-sm text-red-700 dark:text-red-300')}>{error}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? '…' : mode === 'in' ? t('Entrar') : t('Crear cuenta')}
        </Button>
      </form>
    </Card>
  )
}
