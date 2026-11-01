import { expect, test } from '@playwright/test'

test('loads Miru without application errors', async ({ page, baseURL }) => {
  const errors: string[] = []
  const appOrigin = new URL(baseURL!).origin
  const isAppAsset = (url: string, resourceType: string) =>
    new URL(url).origin === appOrigin &&
    ['script', 'stylesheet'].includes(resourceType)

  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('requestfailed', (request) => {
    if (isAppAsset(request.url(), request.resourceType())) {
      errors.push(`${request.url()}: ${request.failure()?.errorText}`)
    }
  })
  page.on('response', (response) => {
    const request = response.request()
    if (response.status() >= 400 && isAppAsset(response.url(), request.resourceType())) {
      errors.push(`${response.url()}: HTTP ${response.status()}`)
    }
  })

  const response = await page.goto('/', { waitUntil: 'load' })
  expect(response?.status()).toBe(200)
  await expect(page).toHaveTitle('Miru')
  expect(errors, 'Application errors during page load').toEqual([])
})
