<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowRight,
  BookOpen,
  Braces,
  BrainCircuit,
  ChevronDown,
  ExternalLink,
  GraduationCap,
  Library,
  Link as LinkIcon,
  PenLine,
  SearchCheck,
  Sparkles,
  UserRound,
} from '@lucide/vue'
import EditionDoi from './EditionDoi.vue'
import { isPreviewBook } from './library-status.js'
import { obsidianHandbookHtml } from './generated/obsidian-handbook.js'
import { emacsHandbookHtml } from './generated/emacs-handbook.js'
import NotebookLinks from './NotebookLinks.vue'
import LanguageVersions, { type LanguageRow } from './LanguageVersions.vue'

const libraryShelfConfig = [
  {
    id: 'programming',
    label: 'Programming',
    deck: 'Learn a language by writing programs and proving what they do.',
  },
  {
    id: 'formal-verification',
    label: 'Formal Verification',
    deck: 'Write a proof in Lean, check it with a second kernel, and see what holds when a program changes.',
  },
  {
    id: 'querygraph',
    label: 'QueryGraph',
    deck: 'The graph, catalog, security, and data systems bookshelf.',
  },
  {
    id: 'eigentimes',
    label: 'Eigen Times',
    deck: 'Papers on news, people, mathematical history, and learning.',
  },
  {
    id: 'math',
    label: 'Math',
    deck: 'Mathematical companions with worked examples and notebooks.',
  },
  {
    id: 'history',
    label: 'History',
    deck: 'Historical previews and arguments from Venice to Russophobia.',
  },
  {
    id: 'theology',
    label: 'Theology',
    deck: 'Read scripture and commentary, trace names and places, and follow the reasoning in Lean and AnTT.',
  },
  {
    id: 'literature',
    label: 'Literature',
    deck: 'Classic texts read in the original beside their translations.',
  },
  {
    id: 'music',
    label: 'Music',
    deck: 'Practical music guides and listening-led learning books.',
  },
  {
    id: 'howto',
    label: 'HOWTO',
    deck: 'Practical manuals for installing tools, repairing systems, and checking results.',
  },
  {
    id: 'business',
    label: 'Business',
    deck: 'Books about startups and the business of technology.',
  },
  {
    id: 'unix',
    label: 'Unix',
    deck: 'Tools, protocols and systems for working on Unix.',
  },
  {
    id: 'photography',
    label: 'Photography',
    deck: 'Keeping, comparing and repairing photographs.',
  },
  {
    id: 'publishing',
    label: 'Publishing',
    deck: 'First Pair Press tooling and field guides.',
  },
  {
    id: 'other',
    label: 'Other',
    deck: 'Uncategorized books and tutorials.',
  },
] as const

type LibraryShelfId = (typeof libraryShelfConfig)[number]['id']

type Book = {
  slug: string
  title: string
  author?: string
  kicker: string
  description: string
  accent: string
  shelf?: LibraryShelfId
  shelves?: LibraryShelfId[]
  source?: string
  // A full web edition of the book hosted outside the readers (a docs-style site).
  website?: string
  homepage?: string
  pdf: string
  epub: string
  html: string
  htmlChapters: string
  htmlSource?: string
  htmlChaptersSource?: string
  tutorial?: string
  tutorialSource?: string
  cover?: string
  headboard?: string
  headboardLayout?: 'banner' | 'background'
  post?: string
  vault?: string
  mobileVault?: string
  vaultGuide?: string
  vaultGuideSource?: string
  emacs?: string
  emacsGuide?: string
  emacsGuideSource?: string
  notebooks?: { python: string; ocaml: string }
  tags: string[]
  // BCP 47 code of the title's own (default) deliverables, e.g. 'en'.
  lang?: string
  versionLabel?: string
  versions?: BookVersion[]
}

// A version of a title — a language edition, say — with its own deliverables
// under /<slug>/<version>/… and /read/<slug>/<version>/…
type BookVersion = LanguageRow & {
  id: string
  headboard?: string
}

type Catalog = {
  books: Book[]
}

type LibraryFilter = 'all' | 'finished' | 'previews' | 'tutorials'

const books = ref<Book[]>([])
const catalogError = ref('')
const activeFilter = ref<LibraryFilter>('all')
const routePath = ref(window.location.pathname)
const openShelfIds = ref<LibraryShelfId[]>(['programming'])

const catalogUrl = computed(() => `${import.meta.env.BASE_URL}catalog.json`)
const previewCount = computed(() => books.value.filter(isPreviewBook).length)
const finishedCount = computed(() => books.value.length - previewCount.value)
const tutorialCount = computed(() => books.value.filter((book) => book.tutorial).length)

const filters = computed(() => [
  { id: 'all' as const, label: 'All titles', count: books.value.length },
  { id: 'finished' as const, label: 'Finished', count: finishedCount.value },
  { id: 'previews' as const, label: 'Previews', count: previewCount.value },
  { id: 'tutorials' as const, label: 'Learn', count: tutorialCount.value },
])

const bookDetailHref = (book: Book): string => `/books/${book.slug}/`
const bookPageHref = (book: Book): string => bookDetailHref(book)
// Keep the chosen edition when moving between the shelf and the book page.
const openVersions = ref<Record<string, string | null | undefined>>({})
const activeVersion = (book: Book) =>
  book.versions?.find((version) => version.id === openVersions.value[book.slug])
const bookCover = (book: Book) => activeVersion(book)?.cover ?? book.cover
const bookHeroImage = (book: Book) => activeVersion(book)?.headboard ?? book.headboard ?? ''
const stableDeliverableHref = (book: Book, format: 'pdf' | 'epub' | 'vault' | 'mobile-vault' | 'emacs' | 'cover'): string => {
  const version = activeVersion(book)
  return version ? `/${book.slug}/${version.id}/${format}/` : `/${book.slug}/${format}/`
}
const bookVersions = (book: Book): LanguageRow[] =>
  book.versions?.length
    ? [{ ...book, id: null, label: book.versionLabel ?? 'Default edition' }, ...book.versions]
    : []

const knownLibraryShelfIds = new Set<string>(libraryShelfConfig.map((shelf) => shelf.id))

// A book sits on every shelf in `shelves`; `shelf` alone means one shelf.
const bookShelves = (book: Book): LibraryShelfId[] => {
  const known = (book.shelves ?? (book.shelf ? [book.shelf] : [])).filter((shelf) =>
    knownLibraryShelfIds.has(shelf),
  )
  return known.length ? known : ['other']
}

// Keep the primary anchor stable and give each additional card its own controls.
const cardId = (book: Book, shelf: LibraryShelfId) =>
  bookShelves(book)[0] === shelf ? book.slug : `${book.slug}--${shelf}`

const filteredBooks = computed(() => {
  switch (activeFilter.value) {
    case 'finished':
      return books.value.filter((book) => !isPreviewBook(book))
    case 'previews':
      return books.value.filter(isPreviewBook)
    case 'tutorials':
      return books.value.filter((book) => book.tutorial)
    default:
      return books.value
  }
})

const libraryShelves = computed(() =>
  libraryShelfConfig
    .map((shelf) => ({
      ...shelf,
      books: filteredBooks.value.filter((book) => bookShelves(book).includes(shelf.id)),
    }))
    .filter((shelf) => shelf.books.length > 0),
)

const shelfLinks = computed(() =>
  libraryShelfConfig.filter((shelf) => books.value.some((book) => bookShelves(book).includes(shelf.id))),
)

const isShelfOpen = (shelfId: LibraryShelfId): boolean =>
  openShelfIds.value.includes(shelfId)

function openShelf(shelfId: LibraryShelfId) {
  if (!isShelfOpen(shelfId)) {
    openShelfIds.value = [...openShelfIds.value, shelfId]
  }
}

// A shared shelf link may arrive before the catalog has created the heading.
function openShelfFromHash() {
  const shelf = libraryShelves.value.find(({ id }) => window.location.hash === `#library-shelf-${id}`)
  if (!shelf) return
  openShelf(shelf.id)
  requestAnimationFrame(() => document.getElementById(`library-shelf-${shelf.id}`)?.scrollIntoView())
}

function toggleShelf(shelfId: LibraryShelfId) {
  openShelfIds.value = isShelfOpen(shelfId)
    ? openShelfIds.value.filter((id) => id !== shelfId)
    : [...openShelfIds.value, shelfId]
}

const selectedBookSlug = computed(() => {
  const match = /^\/books\/([^/]+)\/?$/.exec(routePath.value)
  return match ? decodeURIComponent(match[1]) : null
})

const selectedBook = computed(() =>
  selectedBookSlug.value ? books.value.find((book) => book.slug === selectedBookSlug.value) : null,
)
const selectedFormats = computed(() => {
  const book = selectedBook.value
  return book && (activeVersion(book) ?? book)
})
// A full-width panorama keeps both ends visible above the text on phones.
const editionBanner = computed(() => {
  const book = selectedBook.value
  if (!book) return ''
  return book.headboardLayout === 'banner' || book.versions?.some(v => v.headboard && v.headboard !== book.headboard)
    ? bookHeroImage(book)
    : ''
})
const isObsidianGuide = computed(() => /^\/obsidian\/?$/.test(routePath.value))
const isEmacsGuide = computed(() => /^\/emacs\/?$/.test(routePath.value))

function updateRoute() {
  routePath.value = window.location.pathname
}

function navigateInApp(event: MouseEvent, href: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return
  }

  const url = new URL(href, window.location.origin)

  if (url.origin !== window.location.origin) {
    return
  }

  event.preventDefault()
  window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`)
  routePath.value = window.location.pathname

  if (url.hash) {
    requestAnimationFrame(() => document.querySelector(url.hash)?.scrollIntoView())
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
}

onMounted(async () => {
  window.addEventListener('popstate', updateRoute)
  window.addEventListener('hashchange', openShelfFromHash)

  try {
    const response = await fetch(catalogUrl.value)

    if (!response.ok) {
      throw new Error(`Catalog request failed: ${response.status}`)
    }

    const catalog = (await response.json()) as Catalog
    books.value = catalog.books
    openShelfFromHash()
  } catch (error) {
    catalogError.value = 'The library catalog is temporarily unavailable.'
    console.error(error)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', updateRoute)
  window.removeEventListener('hashchange', openShelfFromHash)
})

watch([selectedBook, isObsidianGuide, isEmacsGuide], ([book, guide, emacsGuide]) => {
  document.title = guide
    ? 'The FirstPair Guide to Reading Books in Obsidian'
    : emacsGuide
      ? 'The FirstPair Guide to Reading Books in Emacs'
      : book
        ? `${book.title} - First Pair`
        : 'First Pair'
}, { immediate: true })

const sources = [
  { label: 'First principles', icon: Braces },
  { label: 'AI research', icon: SearchCheck },
  { label: 'Rosetta Scored', icon: BrainCircuit },
  { label: 'Human authorship', icon: PenLine },
  { label: 'Preview editions', icon: BookOpen },
]

const fragments = [
  'first principles',
  'source triangulation',
  'archival leads',
  'human judgment',
  'AI research map',
  'Rosetta Scored review',
  'citations and links',
  'editorial voice',
  'PDF EPUB HTML',
]
</script>

<template>
  <main class="site-shell">
    <header class="topbar" aria-label="First Pair">
      <a class="brand" href="/" @click="navigateInApp($event, '/')">
        <span class="brand-mark"><Library :size="18" /></span>
        <span>firstpair.org</span>
      </a>
      <nav class="nav-links" aria-label="Primary">
        <a href="/#books" @click="navigateInApp($event, '/#books')">Books</a>
        <a href="/#sources" @click="navigateInApp($event, '/#sources')">Sources</a>
        <a href="/obsidian/" @click="navigateInApp($event, '/obsidian/')">Obsidian guide</a>
        <a href="/emacs/" @click="navigateInApp($event, '/emacs/')">Emacs guide</a>
        <a
          href="https://firstpair.press/"
          target="_blank"
          rel="noreferrer"
          aria-label="First Pair Press blog: the story of First Pair Press and every book"
        >
          Story
          <ExternalLink :size="14" />
        </a>
        <a href="https://github.com/firstpair/firstpair" target="_blank" rel="noreferrer">
          GitHub
          <ExternalLink :size="14" />
        </a>
      </nav>
    </header>

    <section v-if="isObsidianGuide" class="obsidian-handbook-shell" aria-label="Obsidian reader guide">
      <a class="book-detail__back" href="/" @click="navigateInApp($event, '/')">Back to library</a>
      <article class="obsidian-handbook" v-html="obsidianHandbookHtml"></article>
    </section>

    <section v-else-if="isEmacsGuide" class="obsidian-handbook-shell" aria-label="Emacs reader guide">
      <a class="book-detail__back" href="/" @click="navigateInApp($event, '/')">Back to library</a>
      <article class="obsidian-handbook" v-html="emacsHandbookHtml"></article>
    </section>

    <section
      v-else-if="selectedBook && selectedFormats"
      class="book-detail"
      :style="{ '--book-accent': selectedBook.accent }"
      :aria-labelledby="`book-detail-${selectedBook.slug}`"
    >
      <a class="book-detail__back" href="/#books" @click="navigateInApp($event, '/#books')">
        Back to library
      </a>

      <div
        class="book-detail__hero"
        :class="{ 'book-detail__hero--banner': editionBanner, 'book-detail__hero--image': !editionBanner && bookHeroImage(selectedBook), 'book-detail__hero--cover': bookCover(selectedBook) && !bookHeroImage(selectedBook) }"
        :style="!editionBanner && bookHeroImage(selectedBook) ? { backgroundImage: `linear-gradient(90deg, rgba(12, 16, 19, 0.84), rgba(12, 16, 19, 0.54), rgba(12, 16, 19, 0.18)), url('${bookHeroImage(selectedBook)}')` } : undefined"
      >
        <img v-if="editionBanner" class="book-detail__banner" :src="editionBanner" alt="" />
        <img
          v-else-if="bookCover(selectedBook) && !bookHeroImage(selectedBook)"
          class="book-detail__cover-image"
          :src="bookCover(selectedBook)"
          :alt="`${selectedBook.title} cover`"
        />
        <div class="book-detail__copy">
          <div class="book-detail__title">
            <p class="eyebrow">{{ activeVersion(selectedBook)?.label ?? selectedBook.versionLabel ?? selectedBook.kicker }}</p>
            <h1 :id="`book-detail-${selectedBook.slug}`">{{ selectedBook.title }}</h1>
            <EditionDoi :slug="selectedBook.slug" :author="selectedBook.author" detail :edition="selectedFormats" />
          </div>
          <p>{{ selectedBook.description }}</p>
          <div class="book-detail__primary">
            <a :href="stableDeliverableHref(selectedBook, 'pdf')">PDF</a>
            <a :href="stableDeliverableHref(selectedBook, 'epub')">EPUB</a>
            <a :href="selectedFormats.html" target="_blank" rel="noopener noreferrer">Read online</a>
            <a :href="selectedFormats.htmlChapters" target="_blank" rel="noopener noreferrer">Chapters</a>
          </div>
        </div>
      </div>

      <div class="book-detail__body">
        <section class="book-detail__section" aria-labelledby="book-detail-formats">
          <div>
            <p class="eyebrow">Formats</p>
            <h2 id="book-detail-formats">{{ activeVersion(selectedBook)?.label ?? selectedBook.versionLabel ?? 'Current public editions' }}</h2>
          </div>
          <div class="book-detail__links">
            <a :href="stableDeliverableHref(selectedBook, 'pdf')">PDF</a>
            <a :href="stableDeliverableHref(selectedBook, 'epub')">EPUB</a>
            <a :href="selectedFormats.html" target="_blank" rel="noopener noreferrer">Hosted HTML</a>
            <a :href="selectedFormats.htmlChapters" target="_blank" rel="noopener noreferrer">Chapter HTML</a>
            <NotebookLinks :notebooks="selectedBook.notebooks" />
            <a
              v-if="selectedFormats.vault"
              :href="stableDeliverableHref(selectedBook, 'vault')"
              download
            >
              Obsidian Vault
            </a>
            <a
              v-if="selectedFormats.mobileVault"
              :href="stableDeliverableHref(selectedBook, 'mobile-vault')"
              download
            >
              Mobile Obsidian Vault
            </a>
            <a
              v-if="selectedFormats.vaultGuide"
              :href="selectedFormats.vaultGuide"
              target="_blank"
              rel="noopener noreferrer"
            >
              Vault guide
            </a>
            <a
              v-if="selectedFormats.emacs"
              :href="stableDeliverableHref(selectedBook, 'emacs')"
              download
            >
              Emacs edition
            </a>
            <a
              v-if="selectedFormats.emacsGuide"
              :href="selectedFormats.emacsGuide"
              target="_blank"
              rel="noopener noreferrer"
            >
              Emacs guide
            </a>
            <a
              v-if="selectedBook.tutorial"
              :href="selectedBook.tutorial"
              target="_blank"
              rel="noopener noreferrer"
            >
              Learn
            </a>
            <a
              v-if="selectedFormats.cover"
              :href="stableDeliverableHref(selectedBook, 'cover')"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cover
            </a>
          </div>
        </section>
        <section v-if="bookVersions(selectedBook).length" class="book-detail__section" aria-labelledby="book-detail-versions">
          <div>
            <p class="eyebrow">Versions</p>
            <h2 id="book-detail-versions">{{ selectedBook.lang ? 'Language versions' : 'Editions' }}</h2>
          </div>
          <LanguageVersions
            v-model="openVersions[selectedBook.slug]"
            :slug="selectedBook.slug"
            :rows="bookVersions(selectedBook)"
            initially-open
          />
        </section>

        <section class="book-detail__section" aria-labelledby="book-detail-context">
          <div>
            <p class="eyebrow">Context</p>
            <h2 id="book-detail-context">Sources and story</h2>
          </div>
          <div class="book-detail__links">
            <a
              v-if="selectedBook.post"
              :href="selectedBook.post"
              target="_blank"
              rel="noreferrer"
            >
              Story
              <ExternalLink :size="14" />
            </a>
            <a
              v-if="selectedBook.website"
              :href="selectedBook.website"
              target="_blank"
              rel="noreferrer"
            >
              Web edition
              <ExternalLink :size="14" />
            </a>
            <a
              v-if="selectedBook.source"
              :href="selectedBook.source"
              target="_blank"
              rel="noreferrer"
            >
              Source
              <ExternalLink :size="14" />
            </a>
            <a v-if="selectedBook.homepage" :href="selectedBook.homepage">Preview page</a>
          </div>
          <div class="tag-row">
            <span v-for="tag in selectedBook.tags" :key="tag">{{ tag }}</span>
          </div>
        </section>
      </div>
    </section>

    <template v-else>
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">First Pair Press</p>
        <h1 id="hero-title">
          <span class="title-phrase">First-principles</span> books,
          <span class="title-phrase">AI-researched</span>
        </h1>
        <p class="lede">
          First Pair makes First Principles AI-Researched Books. Human authorship
          and AI research work as a pair: questions are reduced to first
          principles, sources are traced, and Rosetta Scored review turns the
          collaboration into beautiful, easy-to-review PDF, EPUB, and web
          editions.
        </p>
        <div class="hero-actions">
          <a class="primary-link" href="#books">
            Browse books
            <ArrowRight :size="17" />
          </a>
          <a class="secondary-link" href="https://github.com/firstpair/firstpair/tree/main/publishing" target="_blank" rel="noreferrer">
            Publishing sources
            <LinkIcon :size="16" />
          </a>
        </div>
        <nav v-if="shelfLinks.length" class="shelf-shortcuts" aria-label="Browse library shelves">
          <span>Shelves</span>
          <a
            v-for="shelf in shelfLinks"
            :key="shelf.id"
            :href="`#library-shelf-${shelf.id}`"
            @click="openShelf(shelf.id)"
          >
            {{ shelf.label }}
          </a>
        </nav>
      </div>

      <div class="press-stage" aria-label="Animated human and AI coauthorship">
        <div class="collab-orbit" aria-hidden="true">
          <article class="collab-card collab-human">
            <UserRound :size="18" />
            <span>Human author</span>
            <strong>judgment, memory, voice</strong>
          </article>
          <article class="collab-card collab-ai">
            <BrainCircuit :size="18" />
            <span>AI researcher</span>
            <strong>sources, Rosetta scores, checks</strong>
          </article>
        </div>

        <div class="source-stack">
          <article class="source-page page-md">
            <span>human notes</span>
            <code>Why did this republic form?</code>
            <code>What is the first cause?</code>
            <code>voice, stakes, judgment</code>
          </article>
          <article class="source-page page-tr">
            <span>AI research</span>
            <code>archive -> claim -> citation</code>
            <code>Rosetta Scored review</code>
            <code>find contradictions</code>
          </article>
        </div>

        <div class="make-line">
          <span v-for="fragment in fragments" :key="fragment">{{ fragment }}</span>
        </div>

        <div class="edition-wrap">
          <article class="book-object">
            <div class="book-spine"></div>
            <div class="book-cover">
              <Sparkles :size="30" />
              <span>First Pair</span>
              <strong>Review-Ready Book</strong>
            </div>
            <div class="book-pages">
              <span v-for="index in 8" :key="index"></span>
            </div>
          </article>
          <div class="format-badges">
            <span>PDF</span>
            <span>EPUB</span>
            <span>HTML</span>
            <span>Chapters</span>
            <span>Learn</span>
          </div>
        </div>
      </div>
    </section>

    <section id="sources" class="source-band" aria-label="Source pipeline">
      <div v-for="item in sources" :key="item.label" class="source-step">
        <component :is="item.icon" :size="20" />
        <span>{{ item.label }}</span>
      </div>
    </section>

    <section id="books" class="library-area" aria-labelledby="books-title">
      <div class="library-heading">
        <p class="eyebrow">Library</p>
        <h2 id="books-title">Public books and previews, beautifully typeset.</h2>
      </div>

      <div v-if="books.length" class="library-filters" role="tablist" aria-label="Filter the library">
        <button
          v-for="filter in filters"
          :key="filter.id"
          type="button"
          role="tab"
          class="library-filter"
          :class="{ 'library-filter--active': activeFilter === filter.id }"
          :aria-selected="activeFilter === filter.id"
          @click="activeFilter = filter.id"
        >
          <GraduationCap v-if="filter.id === 'tutorials'" :size="15" />
          <span>{{ filter.label }}</span>
          <span class="library-filter__count">{{ filter.count }}</span>
        </button>
      </div>

      <p v-if="catalogError" class="catalog-error">{{ catalogError }}</p>

      <div v-if="libraryShelves.length" class="library-shelves">
        <section
          v-for="shelf in libraryShelves"
          :key="shelf.id"
          class="library-shelf"
          :aria-labelledby="`library-shelf-${shelf.id}`"
        >
          <div class="library-shelf__heading">
            <div>
              <p class="eyebrow">Shelf</p>
              <h3 :id="`library-shelf-${shelf.id}`">{{ shelf.label }}</h3>
            </div>
            <div class="library-shelf__actions">
              <span class="library-shelf__count">
                {{ shelf.books.length }} {{ shelf.books.length === 1 ? 'title' : 'titles' }}
              </span>
              <button
                type="button"
                class="library-shelf__toggle"
                :aria-expanded="isShelfOpen(shelf.id)"
                :aria-controls="`library-shelf-content-${shelf.id}`"
                :aria-label="`${isShelfOpen(shelf.id) ? 'Close' : 'Open'} ${shelf.label} shelf`"
                @click="toggleShelf(shelf.id)"
              >
                <span>{{ isShelfOpen(shelf.id) ? 'Close' : 'Open' }}</span>
                <ChevronDown :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div
            v-show="isShelfOpen(shelf.id)"
            :id="`library-shelf-content-${shelf.id}`"
            class="library-shelf__content"
            role="region"
            :aria-labelledby="`library-shelf-${shelf.id}`"
          >
            <p class="library-shelf__deck">{{ shelf.deck }}</p>

            <div class="book-grid">
              <article
                v-for="book in shelf.books"
                :id="cardId(book, shelf.id)"
                :key="book.slug"
                class="book-card"
                :style="{ '--book-accent': book.accent }"
              >
                <component
                  :is="bookPageHref(book) ? 'a' : 'div'"
                  class="book-card__cover"
                  :class="{ 'book-card__cover--image': bookCover(book) }"
                  :href="bookPageHref(book)"
                  @click="navigateInApp($event, bookPageHref(book))"
                >
                  <img v-if="bookCover(book)" :src="bookCover(book)" :alt="`${book.title} cover`" loading="lazy" />
                  <template v-else>
                    <Sparkles :size="24" />
                    <span>{{ book.kicker }}</span>
                    <strong>{{ book.title }}</strong>
                  </template>
                </component>
                <div class="book-card__body">
                  <div>
                    <p class="book-kicker">{{ book.kicker }}</p>
                    <h3>
                      <a
                        v-if="bookPageHref(book)"
                        :href="bookPageHref(book)"
                        @click="navigateInApp($event, bookPageHref(book))"
                      >
                        {{ book.title }}
                      </a>
                      <template v-else>{{ book.title }}</template>
                    </h3>
                    <EditionDoi :slug="book.slug" :author="book.author" :edition="activeVersion(book) ?? book" />
                    <p>{{ book.description }}</p>
                  </div>
                  <div class="tag-row">
                    <span v-for="tag in book.tags" :key="tag">{{ tag }}</span>
                  </div>
                  <div class="book-links">
                    <a :href="bookDetailHref(book)" @click="navigateInApp($event, bookDetailHref(book))">
                      Book page
                    </a>
                    <a v-if="book.homepage" :href="book.homepage">Preview</a>
                    <template v-if="!book.versions?.length">
                    <a :href="stableDeliverableHref(book, 'pdf')">PDF</a>
                    <a :href="stableDeliverableHref(book, 'epub')">EPUB</a>
                    <a :href="book.html" target="_blank" rel="noopener noreferrer">Read</a>
                    <a :href="book.htmlChapters" target="_blank" rel="noopener noreferrer">Chapters</a>
                    <NotebookLinks :notebooks="book.notebooks" />
                    <a v-if="book.vault" :href="stableDeliverableHref(book, 'vault')" download>Vault</a>
                    <a v-if="book.mobileVault" :href="stableDeliverableHref(book, 'mobile-vault')" download>Mobile Vault</a>
                    <a v-if="book.vaultGuide" :href="book.vaultGuide" target="_blank" rel="noopener noreferrer">Vault guide</a>
                    <a v-if="book.emacs" :href="stableDeliverableHref(book, 'emacs')" download>Emacs</a>
                    <a v-if="book.emacsGuide" :href="book.emacsGuide" target="_blank" rel="noopener noreferrer">Emacs guide</a>
                    </template>
                    <LanguageVersions
                      v-else
                      v-model="openVersions[book.slug]"
                      class="book-links__languages"
                      :slug="book.slug"
                      :card-id="cardId(book, shelf.id)"
                      :rows="bookVersions(book)"
                    />
                    <a v-if="book.post" :href="book.post" target="_blank" rel="noreferrer">
                      Story
                      <ExternalLink :size="14" />
                    </a>
                    <a
                      v-if="book.tutorial"
                      class="book-link--learn"
                      :href="book.tutorial"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <GraduationCap :size="15" />
                      Learn
                    </a>
                    <a v-if="book.website" :href="book.website" target="_blank" rel="noreferrer">
                      Web edition
                      <ExternalLink :size="14" />
                    </a>
                    <a v-if="book.source" :href="book.source" target="_blank" rel="noreferrer">
                      Source
                      <ExternalLink :size="14" />
                    </a>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>
      </div>
      <p v-else-if="books.length" class="catalog-error">No books match this filter.</p>
    </section>
    </template>
  </main>
</template>
