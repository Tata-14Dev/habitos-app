import { useEffect } from 'react'
import { achievementsToAnnounce } from '../domain/achievements'
import { DEMO } from '../data/demoFlag'
import { canNotify, notifyHere } from '../data/push'
import { ACHIEVEMENT_TEXT, useAchievements } from './achievements'
import { useSettings, useToday } from './hooks'
import { t } from './i18n'

/** Ids of the achievements already handled on this device (demo data keeps its own list). */
const SEEN_KEY = DEMO ? 'habitos.announcedAchievements.demo' : 'habitos.announcedAchievements'

function readSeen(): string[] | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    return raw ? (JSON.parse(raw) as string[]) : null
  } catch {
    return null
  }
}

/**
 * Notification when an achievement is reached. Only mounted with notifications allowed and the
 * setting on, so the achievements aren't computed on every screen for nothing.
 */
export function Celebrations() {
  const { celebrations } = useSettings()
  if (celebrations === false || !canNotify()) return null
  return <AchievementNotifier />
}

function AchievementNotifier() {
  const today = useToday()
  const list = useAchievements(today)
  useEffect(() => {
    if (!list) return
    const { announce, seen } = achievementsToAnnounce(list, readSeen(), today)
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
    for (const a of announce) {
      const txt = ACHIEVEMENT_TEXT[a.id]
      void notifyHere(t('{emoji} Logro: {title}', { emoji: txt.emoji, title: txt.title }), txt.desc, `achievement-${a.id}`, '/habitos/estadisticas')
    }
  }, [list, today])
  return null
}
