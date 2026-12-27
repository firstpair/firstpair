// Run with node tests/formal-verification.mjs [https://firstpair.org/].
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const home = new URL(process.argv[2] ?? 'http://127.0.0.1:5183/')
const id = 'formal-verification'
const anchor = '#library-shelf-' + id
const members = book => book.shelves ?? [book.shelf]
const { books } = await (await fetch(new URL('catalog.json', home))).json()
const expected = books.filter(book => members(book).includes(id))
for (const slug of ['fpilfp', 'arnold-meanders', 'leanox', 'rat', 'pluplu']) {
  assert(expected.some(book => book.slug === slug), 'Missing ' + slug)
}
const browser = await chromium.launch()
try {
  for (const width of [360, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 920 }, reducedMotion: 'reduce' })
    await page.goto(new URL(anchor, home).href, { waitUntil: 'domcontentloaded' })
    const shelf = page.locator('#library-shelf-content-' + id)
    await shelf.waitFor({ state: 'visible' })
    const shortcut = page.getByRole('navigation', { name: 'Browse library shelves' })
      .getByRole('link', { name: 'Formal Verification', exact: true })
    assert.equal(await shortcut.getAttribute('href'), anchor)
    assert.equal(await shelf.locator('article.book-card').count(), expected.length)
    for (const book of expected) {
      for (const name of members(book)) {
        const card = page.locator('#library-shelf-content-' + name + ' h3 a[href="/books/' + book.slug + '/"]')
        assert.equal(await card.count(), 1, book.slug + ' on ' + name)
      }
    }
    const ids = await page.locator('article.book-card').evaluateAll(cards => cards.map(card => card.id))
    assert.equal(new Set(ids).size, ids.length)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.getByRole('button', { name: 'Close Formal Verification shelf' }).click()
    await shelf.waitFor({ state: 'hidden' })
    await shortcut.click()
    await shelf.waitFor({ state: 'visible' })
    console.log(width, 'px', home.href, expected.length, 'titles, cross-listings and navigation passed')
    await page.close()
  }
} finally {
  await browser.close()
}
