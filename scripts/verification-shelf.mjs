// The primary shelf and the order of all source shelves stay intact.
// Match whole subject tags so that descriptions of "lean" or "verified"
// workflows do not put unrelated books on the shelf.
const subjects = new Set([
  'lean', 'lean 4', 'lean4', 'leanox', 'mathlib', 'antt', 'formal verification',
  'proof checker', 'proof assistant', 'proof assistants',
])

export function withVerificationShelf(shelves, tags = [], previous = []) {
  const id = 'formal-verification'
  if (shelves.includes(id)) return shelves
  const relevant = tags.some(tag => subjects.has(String(tag).trim().toLowerCase().replace(/[-_]+/g, ' ')))
  return relevant || previous.includes(id) ? [...shelves, id] : shelves
}
