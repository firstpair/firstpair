import assert from 'node:assert/strict'
import test from 'node:test'

import reader from '../api/reader.mjs'
import { readerBooks } from '../reader-map.mjs'

function renderPage(t) {
  const book = readerBooks.find((entry) => entry.htmlSource?.endsWith('.html'))
  const request = { method: 'GET', url: '/read/' + book.slug + '/' }
  let body
  t.mock.method(globalThis, 'fetch', async () => new Response(body))
  return async (html) => {
    body = html
    let result
    const response = { setHeader() {}, end(text) { result = text } }
    await reader(request, response)
    assert.equal(response.statusCode, 200)
    return result
  }
}

test('a book may style the library link before the reader supplies it', async (t) => {
  const render = renderPage(t)
  const style = '<style>body > .firstpair-library-link { position: static }</style>'
  const source = '<html><head>' + style + '</head><body><h1>One</h1></body></html>'
  const first = await render(source)
  assert.ok(first.includes(style))
  assert.match(first, /<body>\s*<a class="firstpair-library-link" href="\/"/)
  assert.ok(first.includes('<h1>One</h1>'))
  assert.equal(await render(first), first)
})

test('an existing library link needs no second copy', async (t) => {
  const render = renderPage(t)
  const link = "<a href='/' class='home firstpair-library-link compact'>Library</a>"
  const source = '<html><head></head><body>' + link + '</body></html>'
  assert.equal(await render(source), source)
})
