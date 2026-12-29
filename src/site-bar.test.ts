// The bar laid out by a real browser, because a link hidden at one width is
// still in the HTML.
import { experimental_AstroContainer } from 'astro/container'
import { launch, type Browser, type Page } from 'puppeteer-core'
import { afterAll, beforeAll, expect, test } from 'vitest'

import SiteBar from '../components/SiteBar.astro'

import { readFileSync } from 'node:fs'

const site = {
  name: 'videoskillet',
  home: '/',
  icon: '/favicon.svg',
  app: '/app/',
  nav: [
    ['/gallery/', 'Gallery'],
    ['/lab/', 'Lab'],
    ['/guide/', 'User guide'],
    ['/blog/', 'Blog'],
    ['/about/', 'About'],
  ],
  footer: [],
} as const

const sheet = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8')

let browser: Browser
let page: Page

beforeAll(async () => {
  const container = await experimental_AstroContainer.create()
  const bar = await container.renderToString(SiteBar, { props: { site } })
  browser = await launch({ channel: 'chrome', headless: true })
  page = await browser.newPage()
  await page.setContent(
    `<!doctype html><style>${sheet('tokens.css')}${sheet('../css/base.css')}${sheet('../css/site.css')}</style>${bar}`,
  )
}, 30_000)

afterAll(() => browser.close())

const visible = (selector: string) =>
  page.$$eval(selector, found =>
    found.filter(el => el.checkVisibility()).map(el => el.textContent.trim()),
  )

// Either side of the two widths where site.css changes the bar.
const WIDTHS = [320, 390, 704, 705, 896, 897, 1280]

const names = site.nav.map(([, label]) => label)

test.each(WIDTHS)(
  'every link can be reached at %ipx, one way at a time',
  async width => {
    await page.setViewport({ width, height: 700 })
    const inBar = await visible('.barNav a')
    const closed = await visible('.barMenu a')
    const button = await page.$('.barMenuBtn')
    const hasMenu = button !== null && (await button.isVisible())
    if (hasMenu) await button.click()
    const inMenu = await visible('.barMenu a')
    await page.keyboard.press('Escape')

    expect(closed).toEqual([])
    expect(inBar).toEqual(hasMenu ? [] : names)
    expect(inMenu).toEqual(hasMenu ? names : [])
    expect(await visible('.barMenu a')).toEqual([])
  },
)

test.each(WIDTHS)(
  'the bar fits a %ipx window with nothing overlapping',
  async width => {
    await page.setViewport({ width, height: 700 })
    const boxes = await page.$$eval(
      '.barBrand, .barNav a, .barEnd > *',
      found =>
        found
          .filter(el => el.checkVisibility())
          .map(el => el.getBoundingClientRect())
          .map(({ left, right }) => ({ left, right })),
    )
    boxes.reduce((before, box) => {
      expect(box.left).toBeGreaterThanOrEqual(before.right)
      return box
    })
    expect(boxes.at(-1)?.right).toBeLessThanOrEqual(width)
  },
)
