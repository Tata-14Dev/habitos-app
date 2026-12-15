import { useEffect } from 'react'
import type { ISODate } from '../domain/dates'
import { applyRecurring } from '../data/repo'
import { useRecurringMoney, useSettings } from './hooks'

/** Logs the fixed expenses and installments due by today, whenever they or the day change. */
export function useApplyRecurring(today: ISODate) {
  const recurring = useRecurringMoney()
  const { usdRate } = useSettings()
  const key = (recurring ?? []).map((r) => r.id + r.updatedAt).join()
  useEffect(() => {
    if (key) void applyRecurring(today, usdRate)
  }, [key, today, usdRate])
}
