import { expect, test } from '@playwright/test'

test('finanzas: gastos dictados, cuotas, dólares, presupuesto, fijos y ahorro', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/ajustes')
  await page.getByRole('button', { name: 'Seguir sin cuenta' }).click()

  // Off by default: no tab until it's turned on.
  await expect(page.getByRole('link', { name: /Finanzas/ })).toHaveCount(0)
  const toggle = page.getByRole('checkbox', { name: /Gastos, ingresos y ahorro/ })
  await toggle.click()
  await expect(toggle).toBeChecked()
  await page.getByRole('link', { name: /Finanzas/ }).click()
  await expect(page.getByRole('heading', { name: 'Finanzas' })).toBeVisible()

  // Dollar rate and a budget.
  await page.getByRole('button', { name: 'Dólar y presupuestos' }).click()
  await page.getByLabel(/Cotización del dólar/).fill('1000')
  await page.getByLabel('Presupuesto de Comida afuera y delivery').fill('10.000')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Typed: expenses, income, installments and dollars, with a preview.
  const box = page.getByLabel('Escribí o dictá tus gastos')
  await box.fill('café 2500, súper 18.000, cobré el sueldo 500 mil, zapatillas 120.000 en 6 cuotas, netflix usd 10, pizza 9000')
  const preview = box.locator('xpath=following-sibling::ul[1]')
  await expect(preview).toContainText('Zapatillas')
  await expect(preview).toContainText('6 cuotas de $ 20.000')
  await expect(preview).toContainText('US$ 10')
  await page.getByRole('button', { name: 'Agregar 6 movimientos' }).click()
  await expect(box).toHaveValue('')

  // Month: 500.000 in; 2.500 + 18.000 + 20.000 (1st installment) + 10.000 (10 dollars) + 9.000 out.
  const stat = (label: string) => page.locator('dt', { hasText: new RegExp(`^${label}$`) }).locator('..')
  await expect(stat('Ingresos')).toContainText('$ 500.000')
  await expect(stat('Gastos')).toContainText('$ 59.500')
  await expect(stat('Te queda')).toContainText('$ 440.500')
  await expect(page.getByText('cuota 1 de 6', { exact: false }).first()).toBeVisible()

  // Budget for eating out: 2.500 + 9.000 of 10.000 → over.
  await expect(page.getByText('⚠️ Te pasaste $ 1.500')).toBeVisible()

  // A fixed expense from two months ago logs those months on its own.
  await page.getByRole('button', { name: '+ Fijo o cuotas' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nombre').fill('Alquiler')
  await dialog.getByLabel('Monto por mes').fill('300000')
  await dialog.getByLabel('Día del mes').fill('1')
  const ym = await page.evaluate(() => {
    const d = new Date()
    d.setMonth(d.getMonth() - 2)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  await dialog.getByLabel('Desde').fill(ym)
  await dialog.getByRole('button', { name: 'Guardar' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(stat('Gastos')).toContainText('$ 359.500')
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(stat('Gastos')).toContainText('$ 300.000')
  await page.getByRole('button', { name: 'Mes siguiente' }).click()

  // Savings goal: put money in, it counts as saved in the month.
  await page.getByRole('button', { name: '+ Meta' }).click()
  await page.getByRole('dialog').getByLabel('¿Para qué?').fill('Viaje')
  await page.getByRole('dialog').getByLabel('Meta').fill('100.000')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: '+ Sumar' }).click()
  await page.getByLabel('Cuánto sumás a Viaje').fill('40000')
  await page.getByRole('button', { name: 'Sumar', exact: true }).click()
  await expect(page.getByText('Te faltan $ 60.000.')).toBeVisible()
  await expect(stat('Ahorrado')).toContainText('$ 40.000')
  await page.screenshot({ path: 'test-results/finanzas.png', fullPage: true })

  // Edit a movement with the form.
  await page.getByRole('button', { name: 'Editar Café' }).click()
  await page.getByRole('dialog').getByLabel('Monto').fill('3000')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(stat('Gastos')).toContainText('$ 360.000')

  // Today shows the card with what's left.
  await page.getByRole('link', { name: /Hoy/ }).first().click()
  await expect(page.getByText(/Te queda en el mes:/)).toBeVisible()
  expect(errors).toEqual([])
})

test('finanzas en la demo', async ({ page }) => {
  await page.goto('/?demo=1')
  await page.getByRole('link', { name: /Finanzas/ }).click()
  await expect(page.getByText('Presupuestos', { exact: true })).toBeVisible()
  await expect(page.getByText(/Notebook/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /^🐷 Viaje al sur \$/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/finanzas-demo.png', fullPage: true })
  await page.getByText('Gastos por categoría').locator('xpath=ancestor::section[1]').screenshot({ path: 'test-results/finanzas-categorias.png' })
})
