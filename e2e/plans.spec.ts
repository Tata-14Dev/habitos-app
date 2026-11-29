import { expect, test } from '@playwright/test'

/** A one-page PDF with one text line per entry (pdf.js rebuilds the missing xref table). */
function pdf(lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => '\\' + c)
  const stream = `BT /F1 12 Tf 50 750 Td 16 TL ${lines.map((l) => `(${esc(l)}) '`).join(' ')} ET`
  return Buffer.from(
    `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${stream.length} >> stream
${stream}
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> endobj
trailer << /Root 1 0 R >>
%%EOF`,
    'latin1',
  )
}

const inDays = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ddmm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`

test('fecha límite: te recomienda cuánto hacer por día', async ({ page }) => {
  await page.goto('/?demo=1')
  await page.getByRole('link', { name: /Planes/ }).click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Parcial de Física')
  await page.getByLabel('¿Cuántos en total?').fill('30')
  await page.getByRole('button', { name: 'Tengo fecha límite' }).click()
  // 30 items, 10 days (today + 9) → 3 per day.
  await page.getByLabel(/Fecha límite/).fill(iso(inDays(9)))
  await expect(page.getByText(/Para llegar al/)).toContainText('3 ítems por día')
  await expect(page.getByLabel(/Ritmo/)).toHaveValue('3')
  // Your own pace: it says when you finish and lets you go back to the recommended one.
  await page.getByLabel(/Ritmo/).fill('2')
  await expect(page.getByText(/A 2 por día terminás el/)).toBeVisible()
  await expect(page.getByText(/Te pasás 5 días/)).toBeVisible()
  await page.getByRole('button', { name: 'Usar el recomendado' }).click()
  await expect(page.getByLabel(/Ritmo/)).toHaveValue('3')
  await page.screenshot({ path: 'test-results/plan-fecha-limite.png', fullPage: true })
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Parcial de Física' })).toBeVisible()
  await expect(page.getByText(/ritmo 3 por día/)).toBeVisible()
})

test('plan desde el programa de la materia (PDF)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?demo=1')
  await page.getByRole('link', { name: /Planes/ }).click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByRole('button', { name: '📄 Programa' }).click()
  const exam = inDays(20)
  await page.getByLabel('Archivo del programa').setInputFiles({
    name: 'programa.pdf',
    mimeType: 'application/pdf',
    buffer: pdf([
      'Asignatura: Química General',
      'Objetivos',
      'Que el alumno conozca la materia.',
      'UNIDAD 1: ESTRUCTURA ATÓMICA',
      'Modelos atómicos. Números cuánticos. Configuración electrónica.',
      'UNIDAD 2: ENLACE QUÍMICO',
      'Enlace iónico. Enlace covalente.',
      'Bibliografía',
      'Chang, R. Química.',
      `Primer parcial: ${ddmm(exam)}`,
    ]),
  })
  await expect(page.getByText('Encontré 2 unidades y 5 temas.')).toBeVisible()
  await expect(page.getByText('Unidad 1 – Estructura atómica')).toBeVisible()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Química General')
  // The exam date becomes the deadline and the pace is worked out from it.
  await page.getByRole('button', { name: new RegExp(`^Primer parcial · ${ddmm(exam)}`) }).click()
  await expect(page.getByRole('button', { name: 'Tengo fecha límite' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Para llegar al/)).toContainText('1 cada 4 días')
  await page.screenshot({ path: 'test-results/plan-programa.png', fullPage: true })
  // One per unit instead.
  await page.getByRole('button', { name: 'Una por unidad (2)' }).click()
  await expect(page.getByText(/Para llegar al/)).toContainText('1 cada 10 días')
  await page.getByRole('button', { name: 'Una tarea por tema (5)' }).click()
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Química General' })).toBeVisible()
  await expect(page.getByText('0/5')).toBeVisible()
  await expect(page.getByText('Números cuánticos', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
