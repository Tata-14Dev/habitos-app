import { expect, test, type Page } from '@playwright/test'

/** A pretend Supabase (playwright.config.ts builds the app against this URL; nothing listens there). */
const API = 'http://localhost:54321'
const PASSWORD = 'secreto1'

async function fakeSupabase(page: Page) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'ana@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }
  await page.route(`${API}/**`, async (route) => {
    const req = route.request()
    const reply = (status: number, body?: unknown) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) })
    const { pathname: path, searchParams } = new URL(req.url())
    if (req.method() === 'OPTIONS') return reply(200)
    if (searchParams.get('grant_type') === 'refresh_token') return reply(200, session)
    if (path.endsWith('/token')) {
      return req.postDataJSON().password === PASSWORD ? reply(200, session) : reply(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
    }
    if (path.endsWith('/signup')) return reply(200, session)
    if (path.endsWith('/logout')) return reply(204)
    if (path.includes('/rest/v1/')) return reply(200, [])
    return reply(404, {})
  })
}

const welcome = (page: Page) => page.getByRole('heading', { name: 'Te damos la bienvenida' })

test('bienvenida: sin sesión aparece primero, y se puede seguir sin cuenta', async ({ page }) => {
  // On any address, not only the home page; without the tabs.
  await page.goto('/habitos')
  await expect(welcome(page)).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/bienvenida.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/bienvenida-oscuro.png', fullPage: true })

  await page.getByRole('button', { name: 'Seguir sin cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Hábitos', exact: true })).toBeVisible()
  // The choice is remembered, and the account is still offered in Ajustes.
  await page.goto('/ajustes')
  await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeVisible()
  await expect(welcome(page)).toHaveCount(0)
})

test('bienvenida: crear cuenta, volver a abrir (también sin conexión) y salir', async ({ page, context }) => {
  await fakeSupabase(page)
  await page.goto('/')
  await page.getByLabel('Mail').fill('ana@example.com')
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Tu día', exact: true })).toBeVisible()

  // Opening the app again must not even flash the welcome screen.
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('h1')?.textContent?.match(/bienvenida|Hola de nuevo/)) sessionStorage.setItem('sawWelcome', '1')
    }).observe(document, { childList: true, subtree: true })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tu día', exact: true })).toBeVisible()

  // Offline with the token expired: the app keeps working with the data on the device.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))!
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), expires_at: 1000 }))
  })
  await page.unroute(`${API}/**`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tu día', exact: true })).toBeVisible()
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => sessionStorage.getItem('sawWelcome'))).toBeNull()
  await context.setOffline(false)

  // Signing out brings it back, now offering to sign in.
  await fakeSupabase(page)
  await page.goto('/ajustes')
  await expect(page.getByText('ana@example.com')).toBeVisible()
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('heading', { name: '¡Hola de nuevo!' })).toBeVisible()

  await page.getByLabel('Mail').fill('ana@example.com')
  await page.getByLabel('Contraseña').fill('otra-clave')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toHaveText('Mail o contraseña incorrectos.')
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText('ana@example.com')).toBeVisible()
})
