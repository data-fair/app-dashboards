import { test, expect } from './fixtures'

test('shows and reports an incomplete configuration, outside the draft mode too', async ({ page }) => {
  const reports: string[] = []
  await page.route('**/error', (route) => {
    reports.push((route.request().postDataJSON() as { message: string }).message)
    return route.fulfill({ status: 204 })
  })
  // the dev-server serves a valid configuration: drop it as the page reads it
  await page.addInitScript(() => {
    let application: Record<string, unknown>
    Object.defineProperty(window, 'APPLICATION', {
      get: () => application,
      set: (value) => { application = { ...value, configuration: {} } }
    })
  })

  await page.goto('/app/')

  await expect(page.locator('.v-empty-state__text')).toHaveText('Veuillez choisir une source de données pour le filtre commun')
  await expect.poll(() => reports).toEqual(['Configuration incomplète. Veuillez choisir une source de données pour le filtre commun'])
})
