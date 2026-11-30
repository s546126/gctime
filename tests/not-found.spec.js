const { test: base, expect } = require('@playwright/test')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

const site = resolve(__dirname, '../dist/site')
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await use(page)
    expect(errors, '404 页面不应出现未捕获的 JavaScript 异常').toEqual([])
  }
})

test('404.html renders noindex without canonical, ads, or analytics and follows browser locale', async ({ page }) => {
  await page.goto('./404.html')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
  await expect(page.locator('#gc-sponsor-slot')).toHaveCount(0)
  await expect(page.locator('h1')).toHaveText('找不到这个页面')
  await expect(page.locator('#nf-home')).toHaveAttribute('href', '/')
  await expect(page.locator('#nf-hub')).toHaveAttribute('href', '/zh/visa-bulletin/')
  await expect(page.locator('.links a')).toHaveCount(11)
})

test('HTTP 404 responses adapt language from path prefix and fallback to browser preference', async ({ browser, baseURL }) => {
  const html404 = readFileSync(resolve(site, '404.html'), 'utf8')
  const origin = new URL(baseURL).origin

  const context = await browser.newContext({ locale: 'en-US' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    return route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: html404 })
  })

  await page.goto(`${origin}/ar/missing-page`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('h1')).toHaveText('الصفحة غير موجودة')
  await expect(page.locator('#nf-hub')).toHaveAttribute('href', '/ar/visa-bulletin/')

  await page.goto(`${origin}/es/missing-page`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('h1')).toHaveText('Página no encontrada')
  await expect(page.locator('#nf-hub')).toHaveAttribute('href', '/es/visa-bulletin/')

  await page.goto(`${origin}/errorCorrectionLevel`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('h1')).toHaveText('Page not found')
  await expect(page.locator('#nf-hub')).toHaveAttribute('href', '/visa-bulletin/')

  expect(errors).toEqual([])
  await context.close()
})
