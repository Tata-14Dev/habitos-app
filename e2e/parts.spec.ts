import { expect, test, type Page } from '@playwright/test'

/** The part's box follows the saved data, so wait for it instead of expecting an instant change. */
async function tick(page: Page, name: string) {
  const box = page.getByRole('checkbox', { name, exact: true })
  await box.click()
  await expect(box).toBeChecked()
}

/** Habits done in parts: they open in "Hoy" and count as done only when every part is ticked. */
test('hábitos en partes', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?demo=1')

  // ── The demo's "Pasear al perro" has two walks ──
  const main = page.getByRole('checkbox', { name: 'Pasear al perro', exact: true })
  const toggle = page.getByRole('button', { name: /Pasear al perro.*0 de 2 hechas/ })
  await expect(main).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await tick(page, 'Paseo de la mañana')
  await expect(page.getByText('1 de 2 hechas')).toBeVisible()
  await expect(main).toHaveAttribute('aria-checked', 'false') // one of two isn't the whole habit

  await tick(page, 'Paseo de la noche')
  await expect(page.getByText('2 de 2 hechas')).toBeVisible()
  await expect(main).toHaveAttribute('aria-checked', 'true')
  await page.screenshot({ path: 'test-results/partes-hoy.png', fullPage: true })

  // Unticking the main box clears every part.
  await main.click()
  await expect(page.getByText('0 de 2 hechas')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Paseo de la noche' })).not.toBeChecked()

  // ── A new habit in parts from the form ──
  await page.getByRole('link', { name: /Hábitos/ }).first().click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Entrenar')
  await page.getByText('En partes (opcional)').click()
  await page.getByRole('textbox', { name: 'Parte 1' }).fill('Aeróbico')
  await page.getByRole('textbox', { name: 'Parte 2' }).fill('Musculación')
  await page.getByRole('button', { name: '+ Agregar parte' }).click()
  await page.getByRole('textbox', { name: 'Parte 3' }).fill('Elongar')
  await page.getByRole('button', { name: 'Quitar parte 3' }).click()
  await expect(page.getByText('2 partes: se tilda cuando hacés todas')).toBeVisible()
  await page.screenshot({ path: 'test-results/partes-form.png', fullPage: true })
  await page.getByRole('button', { name: 'Guardar' }).click()

  await page.getByRole('link', { name: /Hoy/ }).first().click()
  await page.getByRole('button', { name: /Entrenar.*0 de 2 hechas/ }).click()
  await tick(page, 'Musculación')
  await expect(page.getByRole('checkbox', { name: 'Entrenar', exact: true })).toHaveAttribute('aria-checked', 'false')
  await tick(page, 'Aeróbico')
  await expect(page.getByRole('checkbox', { name: 'Entrenar', exact: true })).toHaveAttribute('aria-checked', 'true')

  expect(errors).toEqual([])
})
