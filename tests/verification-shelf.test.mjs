import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { withVerificationShelf } from '../scripts/verification-shelf.mjs'

const shelf = 'formal-verification'

test('proof subjects add one shelf without moving the primary shelf', () => {
  for (const subject of ['Lean', 'lean 4', 'Formal verification', 'formal-verification', 'AnTT', 'Mathlib']) {
    const original = Object.freeze(['math', 'programming'])
    const listed = withVerificationShelf(original, [subject])
    assert.deepEqual(listed, [...original, shelf])
    assert.deepEqual(withVerificationShelf(listed, [subject]), listed)
    assert.deepEqual(withVerificationShelf([shelf, 'math'], [subject]), [shelf, 'math'])
  }
})

test('older contracts retain the catalog cross-listing and unrelated books stay put', () => {
  assert.deepEqual(withVerificationShelf(['programming'], ['finished'], ['programming', shelf]), ['programming', shelf])
  assert.deepEqual(withVerificationShelf(['business'], ['Lean startup', 'Verified backups']), ['business'])
})

test('the public catalog includes the Lean and verification books on every assigned shelf', async () => {
  const { books } = JSON.parse(await readFile(new URL('../public/catalog.json', import.meta.url), 'utf8'))
  for (const book of books) {
    const shelves = book.shelves ?? [book.shelf]
    assert.deepEqual(withVerificationShelf(shelves, book.tags), shelves, book.slug)
  }
  for (const slug of ['fpilfp', 'arnold-meanders', 'rattle-guide', 'rattle-eats-rust', 'pluplu', 'continuous-proving']) {
    const book = books.find(b => b.slug === slug)
    assert(book.shelves.includes(shelf), slug)
    assert.equal(book.shelves[0], book.shelf)
  }
})
