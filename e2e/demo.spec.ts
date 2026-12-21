import { expect, test } from '@playwright/test'

test('modo demo: datos de ejemplo en una base aparte', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  // The demo starts from Settings
  await page.goto('/ajustes')
  await page.getByRole('button', { name: 'Seguir sin cuenta' }).click()
  await page.getByRole('button', { name: /Probar la demo/ }).click()
  await expect(page.getByText(/Modo demo: datos de ejemplo/)).toBeVisible()

  // Today: grouped habits, a course halfway, tasks, health
  await expect(page.getByText('Pasear al perro')).toBeVisible()
  await expect(page.getByText('Vas por:').first()).toContainText('Room')
  await expect(page.getByText('Dentista')).toBeVisible()
  await expect(page.getByText('Metas de la semana')).toBeVisible()
  await page.screenshot({ path: 'test-results/demo-hoy.png', fullPage: true })

  // Plan: started at room 21
  await page.getByRole('link', { name: /Planes/ }).click()
  await page.getByText('SOC Level 1 · TryHackMe', { exact: true }).click()
  await expect(page.getByText('20 hechos antes del plan')).toBeVisible()
  await expect(page.getByText('Avance', { exact: true })).toBeVisible()
  await page.getByText('Avance', { exact: true }).locator('xpath=ancestor::section[1]').screenshot({ path: 'test-results/demo-burnup.png' })
  await page.screenshot({ path: 'test-results/demo-plan.png', fullPage: true })
  await page.getByRole('link', { name: /Planes/ }).click()
  await page.getByText('Inglés B2', { exact: true }).click()
  await expect(page.getByText('Avance', { exact: true })).toBeVisible()
  await page.getByText('Avance', { exact: true }).locator('xpath=ancestor::section[1]').screenshot({ path: 'test-results/demo-burnup-horas.png' })

  // Month grid and health have history
  await page.getByRole('link', { name: /Hábitos/ }).click()
  await page.getByRole('link', { name: /📅 Mes/ }).click()
  await expect(page.getByText('Progreso diario')).toBeVisible()
  await page.getByRole('link', { name: /ver 20/ }).click()
  // Year: one grid per habit ("year in review"), each with its %.
  await expect(page.getByText('Hábito por hábito')).toBeVisible()
  await expect(page.getByRole('region', { name: /^Pasear al perro 🐕: \d+%$/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/demo-anio.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.getByText('Hábito por hábito').locator('..').locator('..').screenshot({ path: 'test-results/demo-anio-oscuro.png' })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.getByText('Hábito por hábito').locator('..').locator('..').screenshot({ path: 'test-results/demo-anio-claro.png' })
  await page.getByRole('link', { name: /Salud/ }).click()
  await expect(page.getByText('Tendencia (7 días)').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/demo-salud.png', fullPage: true })

  // Stats: overview → one habit in depth → edit from there
  await page.getByRole('link', { name: /Hábitos/ }).first().click()
  await page.getByRole('link', { name: /Estadísticas/ }).click()
  await expect(page.getByText('Constancia · últimos 30 días')).toBeVisible()
  await expect(page.getByText(/Tu mejor día:/)).toBeVisible()
  await expect(page.getByText('Planes · ritmo semanal')).toBeVisible()
  await page.screenshot({ path: 'test-results/demo-stats.png', fullPage: true })
  await page.getByRole('link', { name: /Pasear al perro/ }).click()
  await expect(page.getByText('Mejor racha', { exact: true })).toBeVisible()
  await expect(page.getByText('día por día')).toBeVisible()
  await page.screenshot({ path: 'test-results/demo-habit.png', fullPage: true })
  await page.getByRole('button', { name: 'Editar' }).click()
  await expect(page.getByRole('heading', { name: 'Editar hábito' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Colors: the default is Neón; picking Océano repaints the app (CSS variables on <html>)
  const primary = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--c-primary'))
  const neon = await primary()
  await page.getByRole('link', { name: /Ajustes/ }).click()
  await page.getByRole('button', { name: /Océano/ }).click()
  await expect.poll(primary).not.toBe(neon)
  await page.getByRole('button', { name: /Personalizado/ }).click()
  await expect(page.getByRole('radiogroup', { name: 'Color de acento' }).getByRole('radio', { name: /Celeste/ })).toBeDisabled() // too close to blue
  await page.getByRole('button', { name: /Neón/ }).click()
  await expect.poll(primary).toBe(neon)

  // Leaving the demo goes back to the real (still empty) database
  await page.getByRole('button', { name: 'Salir', exact: true }).click()
  await expect(page.getByText(/Modo demo: datos de ejemplo/)).toHaveCount(0)
  await expect(page.getByText('Hoy no te toca ningún hábito.')).toBeVisible()

  expect(errors).toEqual([])
})
