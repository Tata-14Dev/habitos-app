import { expect, test } from '@playwright/test'
import { zipMany } from '../src/test/zip'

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

/**
 * Today + n days in the BROWSER's time zone (see playwright.config.ts). The test process may be in
 * another one: CI runs in UTC, where it's already tomorrow from 21:00 in Argentina.
 */
const inDays = (n: number) => {
  const [y, m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).split('-').map(Number)
  return new Date(y, m - 1, d + n)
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

test('los recuadros dicen cuánto vas atrasado de verdad, no los días que sobran', async ({ page }) => {
  await page.goto('/?demo=1')
  const newPlan = async (name: string) => {
    await page.getByRole('link', { name: /Planes/ }).first().click()
    await page.getByRole('button', { name: '+ Nuevo' }).click()
    await page.getByLabel('Nombre', { exact: true }).fill(name)
  }
  // Started 5 days ago, 1 per day, nothing done, and a deadline with plenty of room.
  const startAndDeadline = async () => {
    await page.getByText('Más opciones').click()
    await page.getByLabel('Inicio', { exact: true }).fill(iso(inDays(-5)))
    await page.getByRole('button', { name: 'Tengo fecha límite' }).click()
    await page.getByLabel(/Fecha límite/).fill(iso(inDays(60)))
    await page.getByLabel(/Ritmo/).fill('1')
    await page.getByRole('button', { name: 'Crear plan' }).click()
  }
  await newPlan('Final atrasado')
  await page.getByLabel('¿Cuántos en total?').fill('20')
  await startAndDeadline()
  // Plan page: the real delay, and the margin apart.
  await expect(page.getByRole('heading', { level: 1, name: 'Final atrasado' })).toBeVisible()
  await expect(page.getByText('⚠️ Atrasado 5 días (5 ítems)')).toBeVisible()
  await expect(page.getByText(/Te sobran \d+ días/)).toBeVisible()

  await newPlan('Lectura atrasada')
  await page.getByRole('button', { name: /Por cantidad/ }).click()
  await page.getByLabel('Total a completar').fill('20')
  await page.getByLabel('Unidad', { exact: true }).fill('horas')
  await startAndDeadline()
  await expect(page.getByRole('heading', { level: 1, name: 'Lectura atrasada' })).toBeVisible()

  // Cards in Planes and Hoy.
  await page.getByRole('link', { name: /Planes/ }).first().click()
  await expect(page.getByRole('link', { name: /Final atrasado/ })).toContainText('⚠️ Atrasado 5 días (5 ítems)')
  await expect(page.getByRole('link', { name: /Lectura atrasada/ })).toContainText('⚠️ Atrasado 5 días (5 horas)')
  await expect(page.getByText(/Te sobran|Te pasás/)).toHaveCount(0)
  await page.screenshot({ path: 'test-results/planes-atraso.png', fullPage: true })

  await page.getByRole('link', { name: /Hoy/ }).first().click()
  const card = page.locator('section').filter({ hasText: 'Final atrasado' }).filter({ hasText: 'Ver plan' }).last()
  await expect(card).toContainText('⚠️ Atrasado 5 días (5 ítems)')
  await expect(page.getByText('⚠️ Atrasado 5 días (5 horas)')).toBeVisible()
  await expect(page.getByText(/Te sobran|Te pasás/)).toHaveCount(0)
  await card.screenshot({ path: 'test-results/hoy-atraso.png' })
  // One left to catch up on reads in singular ("1 ítem", not "1 ítems").
  await expect(page.getByText('Hoy te toca 1 hora', { exact: true })).toBeVisible()
  // Doing one brings the delay down right away.
  await card.getByRole('checkbox').first().click()
  await expect(card).toContainText('⚠️ Atrasado 4 días (4 ítems)')
  await card.getByRole('link', { name: 'Ver plan' }).click()
  for (const n of [2, 3, 4]) await page.getByRole('checkbox', { name: `Ítem ${n}`, exact: true }).last().click()
  await expect(page.getByText('⚠️ Atrasado 1 día (1 ítem)', { exact: true })).toBeVisible()
})

/** A TryHackMe-style path copied as text: modules with their rooms, plus what the site adds around them. */
const PATH = [
  'Start Your Cyber Security Journey',
  'Learn about the careers in cyber security.',
  '- Offensive Security Intro',
  '- Defensive Security Intro',
  'Easy · 10 min',
  'Linux Fundamentals',
  '- Linux Fundamentals Part 1',
  '- Linux Fundamentals Part 2',
  '- Linux Fundamentals Part 3',
].join('\n')

test('lista por módulos: plan nuevo desde un archivo y nombres reales para un plan ya empezado', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?demo=1')

  // New plan from a file: preview grouped by module, then headings with progress per module.
  await page.getByRole('link', { name: /Planes/ }).first().click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Cyber Security 101')
  await page.getByRole('button', { name: 'Pegar la lista' }).click()
  await page.getByLabel('Archivo con la lista').setInputFiles({ name: 'path.txt', mimeType: 'text/plain', buffer: Buffer.from(PATH) })
  await expect(page.getByText('Encontré 2 módulos y 5 ítems.')).toBeVisible()
  await page.screenshot({ path: 'test-results/lista-modulos.png', fullPage: true })
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Cyber Security 101' })).toBeVisible()
  await expect(page.getByText('Start Your Cyber Security Journey', { exact: true })).toBeVisible()
  await expect(page.getByText('Linux Fundamentals', { exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Offensive Security Intro', exact: true }).last().click()
  const intro = page.getByText('Start Your Cyber Security Journey', { exact: true }).locator('..')
  await expect(intro).toContainText('1/2')
  await page.getByText('Ítems', { exact: true }).locator('xpath=ancestor::section[1]').screenshot({ path: 'test-results/items-por-modulo.png' })

  // A plan already under way with numbered rooms gets the real names; what's done stays.
  await page.getByRole('link', { name: /Planes/ }).first().click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Path numerado')
  await page.getByLabel('¿Cuántos en total?').fill('5')
  await page.getByLabel(/Ya hiciste hasta el/).fill('2')
  await page.getByLabel(/Se llaman/).fill('Room')
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Path numerado' })).toBeVisible()
  await expect(page.getByText('Vas por:')).toContainText('Room 3')
  await page.getByRole('button', { name: '📝 Ponerles los nombres reales' }).click()
  await page.getByLabel('Lista con los nombres reales').fill(PATH)
  await expect(page.getByText('Room 1 → Offensive Security Intro')).toBeVisible()
  await expect(page.getByText(/Vas a quedar en:/)).toContainText('Linux Fundamentals Part 1')
  await page.screenshot({ path: 'test-results/nombres-reales.png', fullPage: true })
  await page.getByRole('button', { name: 'Renombrar 5 ítems' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Vas por:')).toContainText('Linux Fundamentals Part 1')
  await expect(page.getByText('2 hechos antes del plan')).toBeVisible()
  await expect(page.getByText('2/5')).toBeVisible()
  await expect(page.getByText('Room 3')).toHaveCount(0)
  expect(errors).toEqual([])
})

/** A one-page PDF with text at given positions (a table: same y, different x). */
function pdfAt(pieces: [x: number, y: number, text: string][]): Buffer {
  const stream = pieces.map(([x, y, s]) => `BT /F1 11 Tf ${x} ${y} Td (${s.replace(/[\\()]/g, (c) => '\\' + c)}) Tj ET`).join('\n')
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

test('la lista se carga pegada o desde Excel, CSV, Word o PDF (con tablas)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?demo=1')
  await page.getByRole('link', { name: /Planes/ }).first().click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByRole('button', { name: 'Pegar la lista' }).click()
  const file = page.getByLabel('Archivo con la lista')
  const list = page.getByRole('textbox', { name: /Uno por línea/ })
  const found = page.getByText(/^Encontré /)

  // Excel (.xlsx): header, a merged module cell, a minutes column.
  const sheet = `<worksheet><sheetData>
<row r="1"><c r="A1" t="inlineStr"><is><t>Módulo</t></is></c><c r="B1" t="inlineStr"><is><t>Room</t></is></c><c r="C1" t="inlineStr"><is><t>Minutos</t></is></c></row>
<row r="2"><c r="A2" t="inlineStr"><is><t>Linux Fundamentals</t></is></c><c r="B2" t="inlineStr"><is><t>Linux Part 1</t></is></c><c r="C2"><v>45</v></c></row>
<row r="3"><c r="B3" t="inlineStr"><is><t>Linux Part 2</t></is></c><c r="C3"><v>30</v></c></row>
<row r="4"><c r="A4" t="inlineStr"><is><t>Networking</t></is></c><c r="B4" t="inlineStr"><is><t>DNS in Detail</t></is></c><c r="C4"><v>20</v></c></row>
</sheetData></worksheet>`
  await file.setInputFiles({ name: 'path.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(zipMany({ 'xl/worksheets/sheet1.xml': sheet })) })
  await expect(found).toHaveText('Encontré 2 módulos y 3 ítems.')
  await expect(list).toHaveValue('Linux Fundamentals > Linux Part 1\nLinux Fundamentals > Linux Part 2\nNetworking > DNS in Detail')

  // CSV from a Spanish Excel (";").
  await file.setInputFiles({ name: 'path.csv', mimeType: 'text/csv', buffer: Buffer.from('Módulo;Room\r\nWeb;Burp Suite Basics\r\nWeb;OWASP Top 10\r\n') })
  await expect(found).toHaveText('Encontré 1 módulo y 2 ítems.')

  // Word with a table.
  const cell = (s: string) => `<w:tc><w:p><w:r><w:t>${s}</w:t></w:r></w:p></w:tc>`
  const doc = `<w:document><w:body><w:tbl><w:tr>${cell('Módulo')}${cell('Room')}</w:tr><w:tr>${cell('Crypto')}${cell('Hashing Basics')}</w:tr><w:tr>${cell('')}${cell('John the Ripper')}</w:tr></w:tbl></w:body></w:document>`
  await file.setInputFiles({ name: 'path.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from(zipMany({ 'word/document.xml': doc })) })
  await expect(list).toHaveValue('Crypto > Hashing Basics\nCrypto > John the Ripper')

  // PDF with a title and a table (columns by position).
  const rows: [number, number, string][] = [[50, 750, 'Cyber Security 101']]
  ;[['Módulo', 'Room', 'Dificultad'], ['Linux Fundamentals', 'Linux Part 1', 'Easy'], ['Linux Fundamentals', 'Linux Part 2', 'Easy']].forEach((r, i) =>
    r.forEach((c, j) => rows.push([50 + j * 180, 700 - i * 20, c])),
  )
  await file.setInputFiles({ name: 'path.pdf', mimeType: 'application/pdf', buffer: pdfAt(rows) })
  await expect(found).toHaveText('Encontré 1 módulo y 3 ítems.')
  await expect(page.getByText('Linux Part 1 · Linux Part 2')).toBeVisible()

  // An old Office file gets a clear message.
  await file.setInputFiles({ name: 'viejo.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') })
  await expect(page.getByText(/formato viejo de Office/)).toBeVisible()

  // Cells pasted from Excel / Google Sheets (tabs).
  await list.fill(['Módulo\tRoom\tDificultad', 'Linux\tPart 1\tEasy', '\tPart 2\tEasy'].join('\n'))
  await expect(found).toHaveText('Encontré 1 módulo y 2 ítems.')
  await page.screenshot({ path: 'test-results/lista-pegada-excel.png', fullPage: true })
  expect(errors).toEqual([])
})

test('plan terminado: sale de Hoy y de Hábitos junto con su hábito, y vuelve al desmarcar', async ({ page }) => {
  // Record the notifications the app shows itself (plan finished). Headless Chromium always
  // answers "denied", so permission is faked along with showNotification.
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' })
    const shown: string[] = []
    ;(window as unknown as { shown: string[] }).shown = shown
    ServiceWorkerRegistration.prototype.showNotification = async function (title: string) {
      shown.push(title)
    }
  })
  await page.goto('/?demo=1')
  await page.getByRole('link', { name: /Planes/ }).click()
  await page.getByRole('button', { name: '+ Nuevo' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Curso corto')
  await page.getByLabel('¿Cuántos en total?').fill('2')
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Curso corto' })).toBeVisible()

  // While in progress, the plan and its habit show in Hoy.
  await page.getByRole('link', { name: /Hoy/ }).click()
  await expect(page.getByText('Estudiar Curso corto')).toBeVisible()
  await expect(page.getByText('Curso corto', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: /Planes/ }).click()
  await page.getByRole('link', { name: /Curso corto/ }).click()

  await page.getByRole('checkbox', { name: 'Ítem 1', exact: true }).first().click()
  await expect(page.getByText('🏆 ¡Plan completado!')).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Ítem 2', exact: true }).first().click()
  await expect(page.getByText('🏆 ¡Plan completado!')).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as unknown as { shown: string[] }).shown)).toContain('🏆 ¡Terminaste Curso corto!')

  await page.getByRole('link', { name: /Planes/ }).click()
  const completed = page.locator('section', { hasText: '🏆 Completados' })
  await expect(completed.getByRole('link', { name: /Curso corto/ })).toContainText('Terminado el')
  await page.screenshot({ path: 'test-results/planes-completados.png', fullPage: true })

  // Gone right away from Hoy (plan and habit) and from Hábitos (not even in "Terminados").
  await page.getByRole('link', { name: /Hoy/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tu día' })).toBeVisible()
  await expect(page.getByText('Estudiar Curso corto')).toHaveCount(0)
  await expect(page.getByText('Curso corto', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: /Hábitos/ }).click()
  await expect(page.getByRole('heading', { name: /Mis hábitos/i })).toBeVisible()
  await expect(page.getByText('Estudiar Curso corto')).toHaveCount(0)
  await expect(page.locator('section', { hasText: '🏁 Terminados' })).toHaveCount(0)

  // The month recap shows when it ended; the next month doesn't list it anymore.
  await page.getByRole('link', { name: /Mes/ }).click()
  await expect(page.getByRole('row', { name: /Estudiar Curso corto/ }).getByRole('rowheader')).toContainText('terminó el')
  await page.screenshot({ path: 'test-results/mes-habito-terminado.png', fullPage: true })
  await page.getByRole('link', { name: 'Mes siguiente' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Estudiar Curso corto')).toHaveCount(0)

  // Unchecking an item puts the plan back in progress, with its habit.
  await page.getByRole('link', { name: /Planes/ }).click()
  await completed.getByRole('link', { name: /Curso corto/ }).click()
  await page.getByRole('checkbox', { name: 'Ítem 2', exact: true }).first().click()
  await expect(page.getByText('🏆 ¡Plan completado!')).toHaveCount(0)
  await page.getByRole('link', { name: /Hábitos/ }).click()
  await expect(page.getByRole('link', { name: /Estudiar Curso corto/ })).toBeVisible()
  await page.getByRole('link', { name: /Hoy/ }).click()
  await expect(page.getByText('Estudiar Curso corto')).toBeVisible()
})
