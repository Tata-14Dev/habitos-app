/** UI names for money categories and months (the domain keeps keys; names are translated here). */
import { format } from 'date-fns'
import { enUS, es } from 'date-fns/locale'
import { parseISO } from '../domain/dates'
import { categoryOf, type YearMonth } from '../domain/money'
import { LANG, t } from './i18n'

const NAMES: Record<string, string> = {
  super: t('Súper y almacén'),
  comida: t('Comida afuera y delivery'),
  transporte: t('Transporte'),
  vivienda: t('Alquiler y expensas'),
  servicios: t('Servicios'),
  suscripciones: t('Suscripciones'),
  salud: t('Salud'),
  deporte: t('Deporte'),
  educacion: t('Educación'),
  salidas: t('Salidas y ocio'),
  ropa: t('Ropa'),
  hogar: t('Hogar'),
  tecnologia: t('Tecnología'),
  mascotas: t('Mascotas'),
  regalos: t('Regalos'),
  otros: t('Otros gastos'),
  sueldo: t('Sueldo'),
  freelance: t('Trabajos y freelance'),
  ventas: t('Ventas'),
  'otros-ingresos': t('Otros ingresos'),
  ahorro: t('Ahorro'),
}

/** "Súper y almacén" (translated). */
export const categoryName = (key: string) => NAMES[key] ?? NAMES[categoryOf(key).key] ?? NAMES.otros
/** "🛒 Súper y almacén". */
export const categoryLabel = (key: string) => `${categoryOf(key).emoji} ${categoryName(key)}`

/** "Diciembre de 2026" / "December 2026". */
export function monthLabel(ym: YearMonth): string {
  const s = format(parseISO(`${ym}-01`), LANG === 'en' ? 'MMMM yyyy' : "MMMM 'de' yyyy", { locale: LANG === 'en' ? enUS : es })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** "Dic" / "Dec": short month for chart labels. */
export function shortMonth(ym: YearMonth): string {
  const s = format(parseISO(`${ym}-01`), 'LLL', { locale: LANG === 'en' ? enUS : es }).replace('.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
