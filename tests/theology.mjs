// Run with node tests/theology.mjs [https://firstpair.org/].
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const home = process.argv[2] ?? 'http://127.0.0.1:5183/'
const browser = await chromium.launch()
try {
  const catalog = (await (await fetch(new URL('catalog.json', home))).json()).books
  const expected = ['talmud-name', 'behind-the-scriptures', 'bible-yachts']
  const bible = catalog.find(book => book.slug === 'bible-yachts')
  assert(bible?.cover && bible.headboard && bible.cover !== bible.headboard)
  assert.equal(bible.headboardLayout, 'banner')
  for (const width of [360, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 920 }, reducedMotion: 'reduce' })
    await page.goto(home + '#library-shelf-theology')
    const theology = page.locator('#library-shelf-content-theology')
    await theology.waitFor({ state: 'visible', timeout: 15000 })
    const nav = page.getByRole('navigation', { name: 'Browse library shelves' })
    const labels = await nav.locator('a').allTextContents()
    assert.equal(labels.indexOf('Theology'), labels.indexOf('History') + 1)
    const headings = await page.locator('.library-shelf__heading h3').allTextContents()
    assert.equal(headings.indexOf('Theology'), headings.indexOf('History') + 1)
    await page.getByRole('button', { name: 'Close Theology shelf' }).click()
    await nav.getByText('Theology', { exact: true }).click()
    assert(await theology.isVisible())
    for (const shelf of ['theology', 'history', 'programming']) {
      await nav.locator('a[href="#library-shelf-' + shelf + '"]').click()
      const container = page.locator('#library-shelf-content-' + shelf)
      for (const slug of expected) {
        const book = container.locator('article').filter({ has: page.locator('h3 a[href="/books/' + slug + '/"]') })
        assert.equal(await book.count(), 1, shelf + ' / ' + slug)
        assert(await book.isVisible())
        const data = catalog.find(b => b.slug === slug)
        assert.equal(await book.locator('.book-card__cover img').getAttribute('src'), data.cover)
        for (const url of [data.website, data.source].filter(Boolean)) {
          assert.equal(await book.locator('a[href="' + url + '"]').count(), 1)
        }
      }
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.goto(new URL('books/bible-yachts/', home).href)
    const banner = page.locator('.book-detail__banner')
    await banner.waitFor({ state: 'visible' })
    assert.equal(await banner.getAttribute('src'), bible.headboard)
    await banner.evaluate(img => img.decode())
    const picture = await banner.boundingBox()
    const copy = await page.locator('.book-detail__copy').boundingBox()
    assert(picture.y + picture.height <= copy.y + 1, 'Art overlaps the book description')
    const original = await banner.evaluate(el => el.naturalWidth / el.naturalHeight)
    assert(Math.abs(picture.width / picture.height - original) < .01)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    console.log(width, 'px', home, expected.join(', '), 'on History, Theology and Programming')
    await page.close()
  }
} finally {
  await browser.close()
}
