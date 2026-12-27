import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const target = process.env.FIRSTPAIR_SITE_URL ?? 'http://127.0.0.1:5183/'
const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)))
const records = read('src/generated/zenodo.json')
const expected = new Map()
for (const book of read('public/catalog.json').books) {
  const entry = records[book.slug]
  const matches = entry && ['pdf', 'epub'].every(format => {
    const [, digest] = new URL(book[format]).pathname.match(/\/([a-f0-9]{16})-/) ?? []
    return digest === entry[format].slice(0, 16)
  })
  if (matches) expected.set(book.slug, 'https://doi.org/' + entry.doi)
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/*', route => route.request().resourceType() === 'image' ? route.abort() : route.continue())
  const visit = async path => {
    await page.goto(new URL(path, target).href, { waitUntil: 'domcontentloaded' })
    await page.locator(path === '/' ? '.book-card' : '.book-detail__title').first().waitFor({ state: 'attached' })
  }
  const link = page.locator('.edition-doi')
  const correction = page.locator('.edition-correction')
  const detail = async slug => {
    await visit('/books/' + slug + '/')
    assert.equal(await link.count(), expected.has(slug) ? 1 : 0, slug)
    const tools = expected.has(slug) && records[slug]?.assistance
    assert.equal(await correction.count(), tools ? 1 : 0, slug + ' correction')
    if (tools) {
      assert.equal(await correction.getAttribute('href'),
        `https://zenodo.org/records/${records[slug].record}/files/${slug}-authorship-correction.txt`)
      assert.equal(await page.locator('.book-detail__author').textContent(), 'By Alexy Khrabrov · Assisted by ' + tools)
    }
    if (expected.has(slug)) {
      assert.equal(await link.getAttribute('href'), expected.get(slug))
      assert.ok(await link.isVisible())
      const tooltip = await link.getAttribute('title')
      assert.ok(tooltip?.includes(records[slug].version))
      if (records[slug].epubVersion) assert.ok(tooltip?.includes(records[slug].epubVersion))
    }
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 880 })
    await visit('/')
    const cards = await page.locator('.book-card').evaluateAll(nodes => nodes.map(card => ({
      slug: card.querySelector('h3 a')?.pathname.split('/')[2],
      links: [...card.querySelectorAll('a.edition-doi')].map(a => a.href),
    })))
    const seen = new Set()
    for (const { slug, links } of cards) {
      assert.deepEqual(links, expected.has(slug) ? [expected.get(slug)] : [], slug)
      if (links.length) seen.add(slug)
    }
    assert.deepEqual(seen, new Set(expected.keys()))
    await detail('continuous-proving')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    console.log(width, 'px,', cards.length, 'cards,', seen.size, 'distinct cited editions')
  }
  for (const slug of expected.keys()) await detail(slug)
  console.log('All', expected.size, 'archived book pages have their edition links')
  for (const slug of Object.keys(read('publishing/zenodo/review.json').held)) await detail(slug)
  for (const slug of ['rattle-eats-rust', 'antt-eats-lean']) {
    await detail(slug)
    const tabs = page.locator('.language-versions__tab')
    await tabs.nth(1).click()
    assert.equal(await link.count(), 0, 'Alternate edition inherited the main DOI')
    await tabs.first().click()
    assert.equal(await link.count(), expected.has(slug) ? 1 : 0)
  }
  // Simulate a release through the normal catalog request without changing a single hosted file.
  await page.route('**/catalog.json*', async route => {
    const json = read('public/catalog.json')
    for (const book of json.books.filter(b => ['continuous-proving', 'dng-compare'].includes(b.slug))) {
      book.epub = book.epub.replace(/\/[a-f0-9]{16}-/, '/0000000000000000-')
    }
    await route.fulfill({ json })
  })
  await visit('/books/continuous-proving/')
  assert.equal(await link.count(), 0, 'A replacement EPUB inherited a stale DOI')
  await visit('/books/dng-compare/')
  assert.equal(await correction.count(), 0, 'A new edition inherited an old correction')
  assert.match(await page.locator('.book-detail__author').textContent(), /Claude as co-author/)
  console.log('Edition switching and stale DOI checks passed')
} finally {
  await browser.close()
}
