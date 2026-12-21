import assert from 'node:assert/strict'
import test from 'node:test'
import { readerBooks } from '../reader-map.mjs'

test('the reviewed script is confined to its book and chapter pages', async (t) => {
  const fixture = {
    htmlSource: 'https://example.org/book.html',
    htmlChaptersSource: 'https://example.org/chapters/index.html',
    htmlChaptersBase: 'https://example.org/chapters',
    vaultGuideSource: 'https://example.org/guide.html',
    tutorialSource: 'https://example.org/tutorial.html',
  }
  readerBooks.push({ ...fixture, slug: 'behind-the-scriptures' }, { ...fixture, slug: 'other-test-book' })
  const { default: serve } = await import('../api/reader.mjs?script-test')
  readerBooks.splice(-2)
  t.mock.method(globalThis, 'fetch', async () => new Response('<html><body>A chapter</body></html>'))
  async function policy(url) {
    const headers = {}
    const res = { setHeader(key, value) { headers[key.toLowerCase()] = value }, end() {} }
    await serve({ method: 'GET', url }, res)
    assert.equal(res.statusCode, 200)
    return headers['content-security-policy'].split('; ').find(v => v.startsWith('script-src'))
  }
  const home = '/read/behind-the-scriptures/'
  const rule = await policy(home)
  assert.match(rule, /^script-src 'self' 'sha256-[a-zA-Z0-9+/]{43}='$/)
  assert.equal(await policy(home + 'chapters/'), rule)
  assert.equal(await policy(home + 'chapters/chapter-018.html'), rule)
  assert.equal(await policy(home + 'guide/'), undefined)
  assert.equal(await policy('/read/other-test-book/'), undefined)
  assert.equal(await policy('/learn/other-test-book/'), "script-src 'self' 'unsafe-inline'")
})
