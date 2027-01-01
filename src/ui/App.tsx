import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { setPalette, type PaletteChoice } from './palette'
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import { cx } from './components'
import { DEMO, exitDemo } from '../data/demoFlag'
import { finishRecovery, recoveryLink } from '../data/recovery'
import { supabaseUrl, syncConfigured } from '../data/supabase'
import { hasStoredSession, needsWelcome, skipWelcome, welcomeSkipped } from '../data/welcome'
import { useSettings, useSyncState } from './hooks'
import { NewPasswordScreen } from './screens/NewPasswordScreen'
import { PlanCompletion } from './PlanCompletion'
import { Celebrations } from './Celebrations'
import { TodayScreen } from './screens/TodayScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import { t } from './i18n'

// "Hoy" ships in the main bundle; every other screen (and Recharts, the food dictionary…) is
// loaded on first visit. The service worker precaches all chunks, so offline still works.
const named = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })))
const HabitsScreen = named(() => import('./screens/HabitsScreen'), 'HabitsScreen')
const MonthScreen = named(() => import('./screens/MonthScreen'), 'MonthScreen')
const YearScreen = named(() => import('./screens/YearScreen'), 'YearScreen')
const StatsScreen = named(() => import('./screens/StatsScreen'), 'StatsScreen')
const HabitDetailScreen = named(() => import('./screens/HabitDetailScreen'), 'HabitDetailScreen')
const PlansScreen = named(() => import('./screens/PlansScreen'), 'PlansScreen')
const PlanDetailScreen = named(() => import('./screens/PlanDetailScreen'), 'PlanDetailScreen')
const HealthScreen = named(() => import('./screens/HealthScreen'), 'HealthScreen')
const FinanceScreen = named(() => import('./screens/FinanceScreen'), 'FinanceScreen')
const SettingsScreen = named(() => import('./screens/SettingsScreen'), 'SettingsScreen')
const QuickCheckScreen = named(() => import('./screens/QuickCheckScreen'), 'QuickCheckScreen')

const TABS = [
  { to: '/', label: t('Hoy'), icon: '☀️', end: true },
  { to: '/habitos', label: t('Hábitos'), icon: '✅', end: false },
  { to: '/planes', label: t('Planes'), icon: '📚', end: false },
  { to: '/ajustes', label: t('Ajustes'), icon: '⚙️', end: false },
]

const HEALTH_TAB = { to: '/salud', label: t('Salud'), icon: '🍎', end: false }
const FINANCE_TAB = { to: '/finanzas', label: t('Finanzas'), icon: '💰', end: false }

export default function App() {
  const signedOut = useSyncState().status === 'signedOut'
  const [, rerender] = useState(0)
  const { healthEnabled, financeEnabled, palette } = useSettings()
  // The palette is a synced setting: apply it when it arrives (or changes on another device).
  useEffect(() => {
    if (palette) setPalette(palette as PaletteChoice)
  }, [palette])
  const recovery = syncConfigured ? recoveryLink() : null
  if (recovery) {
    return (
      <NewPasswordScreen
        link={recovery}
        onDone={() => {
          finishRecovery()
          rerender((n) => n + 1)
        }}
      />
    )
  }
  if (needsWelcome({ syncConfigured, signedOut, storedSession: hasStoredSession(supabaseUrl), skipped: welcomeSkipped() })) {
    return (
      <WelcomeScreen
        onSkip={() => {
          skipWelcome()
          rerender((n) => n + 1)
        }}
      />
    )
  }
  // Optional tabs go before Ajustes.
  const tabs = [...TABS.slice(0, 3), ...(healthEnabled ? [HEALTH_TAB] : []), ...(financeEnabled ? [FINANCE_TAB] : []), TABS[3]]
  return (
    <BrowserRouter>
      <div className="mx-auto min-h-dvh max-w-xl px-4 pb-28 pt-[max(0.5rem,env(safe-area-inset-top))]">
        {DEMO && <DemoBanner />}
        <SyncBadge />
        <PlanCompletion />
        <Celebrations />
        <Suspense fallback={<p className="py-16 text-center text-ink-soft dark:text-neutral-400">{t('Cargando…')}</p>}>
        <Routes>
          <Route path="/" element={<TodayScreen />} />
          <Route path="/habitos" element={<HabitsScreen />} />
          <Route path="/habitos/mes/:year/:month" element={<MonthScreen />} />
          <Route path="/habitos/anio/:year" element={<YearScreen />} />
          <Route path="/habitos/estadisticas" element={<StatsScreen />} />
          <Route path="/habitos/h/:id" element={<HabitDetailScreen />} />
          <Route path="/planes" element={<PlansScreen />} />
          <Route path="/planes/:id" element={<PlanDetailScreen />} />
          <Route path="/salud" element={<HealthScreen />} />
          <Route path="/finanzas" element={<FinanceScreen />} />
          <Route path="/ajustes" element={<SettingsScreen />} />
          <Route path="/marcar/:id" element={<QuickCheckScreen />} />
          <Route path="*" element={<TodayScreen />} />
        </Routes>
        </Suspense>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-neutral-700 dark:bg-neutral-900/95">
        <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cx(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs',
                    isActive ? 'font-semibold text-primary' : 'text-ink-soft dark:text-neutral-400',
                  )
                }
              >
                <span className="text-xl leading-none">{t.icon}</span>
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </BrowserRouter>
  )
}

/** Sticky notice while browsing sample data. */
function DemoBanner() {
  return (
    <div className="sticky top-0 z-30 -mx-4 mb-2 flex items-center justify-between gap-2 border-b border-accent/40 bg-white/90 px-4 py-2 text-sm text-ink backdrop-blur dark:bg-neutral-900/90 dark:text-neutral-100">
      <span>{t('🧪 Modo demo: datos de ejemplo, no se guardan en ninguna cuenta.')}</span>
      <button className="shrink-0 rounded-lg bg-accent px-3 py-1 font-medium text-white dark:text-neutral-900" onClick={exitDemo}>
        {t('Salir')}
      </button>
    </div>
  )
}

/** Small top-right indicator, only when something needs attention. */
function SyncBadge() {
  const s = useSyncState()
  const text = s.status === 'offline' ? '📴 Sin conexión' : s.status === 'error' ? '⚠️ Error al sincronizar' : s.status === 'syncing' ? '🔄' : null
  if (!text) return null
  return (
    <NavLink to="/ajustes" className="fixed right-3 top-[max(0.5rem,env(safe-area-inset-top))] z-30 rounded-full bg-white px-3 py-1 text-xs shadow dark:bg-neutral-800">
      {text}
    </NavLink>
  )
}
