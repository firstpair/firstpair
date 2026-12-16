import { chromium } from '@playwright/test'

const target = process.env.FIRSTPAIR_SITE_URL ?? 'http://127.0.0.1:5183/'
const queryGraphStoryUrl = 'https://firstpair.press/announcing-querygraph-stack'
const rosettaStoryUrl = 'https://firstpair.press/comparative-voice-engineering-firstpair/'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })

// Wait for the app to render, then give third-party assets (Blob covers) a
// bounded chance to settle; a slow image host must not fail the site checks.
async function visit(url, ready = 'body') {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForSelector(ready, { timeout: 30000 })
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
}
await visit(target, '.book-card')
await page.screenshot({ path: 'dist-prod/firstpair-site-smoke.png', fullPage: true })

const checks = await page.evaluate(({ queryGraphStoryUrl, rosettaStoryUrl }) => {
  const openShelves = [...document.querySelectorAll('.library-shelf__toggle[aria-expanded="true"]')]
    .map((button) => button.getAttribute('aria-controls'))
  const links = [...document.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '')
  const readerLinks = [...document.querySelectorAll('a[href^="/read/"]')]
  const stage = document.querySelector('.press-stage')?.getBoundingClientRect()
  const cardCount = document.querySelectorAll('.book-card').length
  const queryGraphCard = [...document.querySelectorAll('.book-card')].find(
    (card) => card.querySelector('h3')?.textContent?.trim() === 'The QueryGraph Stack',
  )
  const queryGraphCardLinks = [...(queryGraphCard?.querySelectorAll('.book-links a') ?? [])].map(
    (link) => link.getAttribute('href') ?? '',
  )
  const rosettaCard = [...document.querySelectorAll('.book-card')].find(
    (card) =>
      card.querySelector('h3')?.textContent?.trim() ===
      'Rosetta: Comparative Voice Engineering as Editorial Method',
  )
  const rosettaCardLinks = [...(rosettaCard?.querySelectorAll('.book-links a') ?? [])].map(
    (link) => link.getAttribute('href') ?? '',
  )

  return {
    title: document.title,
    openShelves,
    programmingHasFPILFP: Boolean(document.querySelector('#library-shelf-content-programming .book-card h3 a[href="/books/fpilfp/"]')),
    queryGraphFirst: document.querySelector('#library-shelf-content-querygraph .book-card h3 a')?.getAttribute('href'),
    hasPdfLink: links.some((href) => /\/pdf\/?$/.test(href) || href.endsWith('.pdf')),
    hasEpubLink: links.some((href) => /\/epub\/?$/.test(href) || href.endsWith('.epub')),
    hasStablePdfLink: links.some((href) => /\/pdf\/?$/.test(href)),
    hasStableEpubLink: links.some((href) => /\/epub\/?$/.test(href)),
    hasBookPageLink: links.some((href) => href.startsWith('/books/')),
    hasHostedHtmlLink: links.some((href) => href.startsWith('/read/')),
    hasHostedChaptersLink: links.some((href) => href.startsWith('/read/') && href.includes('/chapters/')),
    hasHostedVaultGuideLink: links.some(
      (href) => href.startsWith('/read/') && href.endsWith('/guide/'),
    ),
    hasExternalHtmlDownloadLink: links.some(
      (href) => href.includes('public.blob.vercel-storage.com/books/') && href.includes('/html/'),
    ),
    hasExternalChapterDownloadLink: links.some(
      (href) => href.includes('public.blob.vercel-storage.com/books/') && href.includes('/chapters/'),
    ),
    hasExternalPdfDownloadLink: links.some(
      (href) => href.includes('public.blob.vercel-storage.com/books/') && href.includes('/pdf/'),
    ),
    hasExternalEpubDownloadLink: links.some(
      (href) => href.includes('public.blob.vercel-storage.com/books/') && href.includes('/epub/'),
    ),
    readerLinksOpenInNewTabs: readerLinks.every(
      (link) => link.target === '_blank' && link.relList.contains('noopener'),
    ),
    hasQueryGraphStoryCardLink: queryGraphCardLinks.includes(queryGraphStoryUrl),
    hasRosettaStoryCardLink: rosettaCardLinks.includes(rosettaStoryUrl),
    cardCount,
    stageWidth: Math.round(stage?.width ?? 0),
    stageHeight: Math.round(stage?.height ?? 0),
  }
}, { queryGraphStoryUrl, rosettaStoryUrl })

await visit(new URL('/books/sail-rust-book/', target).href)

const bookPageChecks = await page.evaluate(() => {
  const links = [...document.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '')
  const hero = document.querySelector('.book-detail__hero')?.getAttribute('style') ?? ''

  return {
    hasBookDetail: Boolean(document.querySelector('.book-detail')),
    title: document.querySelector('h1')?.textContent?.trim() ?? '',
    hasHeadboard: hero.includes('sail-rust-book-headboard.png'),
    hasDescription: (document.querySelector('.book-detail__copy p:not(.eyebrow)')?.textContent ?? '').includes('Sail'),
    hasStablePdfLink: links.includes('/sail-rust-book/pdf/'),
    hasStableEpubLink: links.includes('/sail-rust-book/epub/'),
    hasStableVaultLink: links.includes('/sail-rust-book/vault/'),
    hasReaderLink: links.includes('/read/sail-rust-book/'),
    hasChapterLink: links.includes('/read/sail-rust-book/chapters/'),
    hasVaultGuideLink: links.includes('/read/sail-rust-book/guide/'),
    hasPostLink: links.includes('https://firstpair.press/announcing-sail-rust-book'),
  }
})

await visit(new URL('/books/querygraph/', target).href)

const queryGraphBookPageChecks = await page.evaluate((storyUrl) => {
  const links = [...document.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '')

  return {
    hasBookDetail: Boolean(document.querySelector('.book-detail')),
    title: document.querySelector('h1')?.textContent?.trim() ?? '',
    hasPostLink: links.includes(storyUrl),
  }
}, queryGraphStoryUrl)

await visit(new URL('/books/rosetta/', target).href)

const rosettaBookPageChecks = await page.evaluate((storyUrl) => {
  const links = [...document.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '')

  return {
    hasBookDetail: Boolean(document.querySelector('.book-detail')),
    title: document.querySelector('h1')?.textContent?.trim() ?? '',
    hasPostLink: links.includes(storyUrl),
  }
}, rosettaStoryUrl)

await visit(new URL('/obsidian/', target).href)
const obsidianGuideChecks = await page.evaluate(() => ({
  title: document.title,
  hasInstall: document.body.textContent?.includes('Install Obsidian') ?? false,
  hasReader: document.body.textContent?.includes('The FirstPair Reader') ?? false,
  hasOmnighost: [...document.querySelectorAll('a')].some(
    (link) => link.getAttribute('href') === 'https://firstpair.org/read/omnighost/',
  ),
  hasLibrary: [...document.querySelectorAll('a')].some(
    (link) => link.getAttribute('href') === 'https://firstpair.org/',
  ),
}))

await browser.close()

async function checkUrl(path) {
  const url = new URL(path, target).href
  let response = await fetch(url, { method: 'HEAD', redirect: 'follow' })

  if (response.status === 405 || response.status === 501) {
    response = await fetch(url, { method: 'GET', redirect: 'follow' })
  }

  return {
    path,
    url,
    status: response.status,
    ok: response.ok,
    contentDisposition: response.headers.get('content-disposition'),
  }
}

async function checkReaderBody(book, path) {
  const url = new URL(path, target).href
  const response = await fetch(url, {
    headers: {
      range: 'bytes=0-16383',
    },
    redirect: 'follow',
  })
  const body = await response.text()

  return {
    path,
    url,
    status: response.status,
    ok: response.ok,
    contentDisposition: response.headers.get('content-disposition'),
    bodyLength: body.length,
    hasBookTitle: body.includes(book.title),
    hasAppShell: body.includes('<div id="app"></div>'),
    hasLibraryLink: body.includes('First Pair Library') && body.includes('firstpair-library-link'),
  }
}

const catalogResponse = await fetch(new URL('catalog.json', target), { redirect: 'follow' })

if (!catalogResponse.ok) {
  throw new Error(`Catalog unavailable: ${catalogResponse.status}`)
}

const catalog = await catalogResponse.json()
const isLocalTarget = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(target)
const paths = catalog.books.flatMap((book) => {
  const htmlPath = isLocalTarget ? book.htmlSource : book.html
  const chaptersPath = isLocalTarget ? book.htmlChaptersSource : book.htmlChapters
  const guidePath = isLocalTarget
    ? (book.vaultGuideSource ?? book.vaultGuide)
    : book.vaultGuide
  const emacsGuidePath = isLocalTarget
    ? (book.emacsGuideSource ?? book.emacsGuide)
    : book.emacsGuide
  const stableDeliverables = isLocalTarget
    ? []
    : [
        `/${book.slug}/pdf/`,
        `/${book.slug}/epub/`,
        book.vault ? `/${book.slug}/vault/` : null,
        book.mobileVault ? `/${book.slug}/mobile-vault/` : null,
        book.emacs ? `/${book.slug}/emacs/` : null,
        book.cover ? `/${book.slug}/cover/` : null,
      ].filter(Boolean)

  return [
    book.homepage,
    book.post,
    book.pdf,
    book.epub,
    htmlPath,
    chaptersPath,
    book.cover,
    book.headboard,
    book.vault,
    book.mobileVault,
    book.emacs,
    guidePath,
    emacsGuidePath,
    ...stableDeliverables,
  ].filter(Boolean)
})
const results = []

for (const path of paths) {
  results.push(await checkUrl(path))
}

const sampleReaderBook = catalog.books.find((book) => book.slug === 'lighthouse-republics') ?? catalog.books[0]
const sampleGuideBook = catalog.books.find((book) => book.vaultGuideSource)
const readerBodyChecks =
  isLocalTarget || !sampleReaderBook
    ? []
    : [
        await checkReaderBody(sampleReaderBook, sampleReaderBook.html),
        await checkReaderBody(sampleReaderBook, sampleReaderBook.htmlChapters),
        ...(sampleGuideBook
          ? [await checkReaderBody(sampleGuideBook, sampleGuideBook.vaultGuide)]
          : []),
      ]

const catalogChecks = {
  catalogCount: catalog.books.length,
  results,
  failed: results.filter((result) => !result.ok),
  downloadableReaders: isLocalTarget
    ? []
    : results.filter(
        (result) =>
          result.path.startsWith('/read/') &&
          /^attachment\b/i.test(result.contentDisposition ?? ''),
      ),
  readerBodyChecks,
  failedReaderBodies: readerBodyChecks.filter(
    (result) => !result.ok || !result.hasBookTitle || result.hasAppShell || !result.hasLibraryLink,
  ),
  hostedVaultGuideCount: catalog.books.filter((book) => book.vaultGuideSource).length,
}

if (checks.title !== 'First Pair') {
  throw new Error(`Unexpected title: ${checks.title}`)
}

if (checks.openShelves.length !== 1 || checks.openShelves[0] !== 'library-shelf-content-programming') {
  throw new Error(`Only Programming should open by default. Found ${checks.openShelves.join(', ')}`)
}

if (!checks.programmingHasFPILFP || checks.queryGraphFirst !== '/books/fpilfp/') {
  throw new Error('FPILFP should appear on Programming and lead QueryGraph')
}

if (!checks.hasPdfLink || !checks.hasEpubLink || !checks.hasHostedHtmlLink || !checks.hasHostedChaptersLink) {
  throw new Error(`Missing book artifact links: ${JSON.stringify(checks)}`)
}

if (!checks.hasStablePdfLink || !checks.hasStableEpubLink || !checks.hasBookPageLink) {
  throw new Error(`Missing stable library links: ${JSON.stringify(checks)}`)
}

if (checks.hasExternalHtmlDownloadLink || checks.hasExternalChapterDownloadLink) {
  throw new Error(`HTML reader links should stay on firstpair.org routes: ${JSON.stringify(checks)}`)
}

if (checks.hasExternalPdfDownloadLink || checks.hasExternalEpubDownloadLink) {
  throw new Error(`PDF/EPUB links should use stable FirstPair routes: ${JSON.stringify(checks)}`)
}

if (!checks.readerLinksOpenInNewTabs) {
  throw new Error(`HTML reader links should open in new tabs: ${JSON.stringify(checks)}`)
}

if (!checks.hasQueryGraphStoryCardLink) {
  throw new Error(`QueryGraph library card is missing its story link: ${JSON.stringify(checks)}`)
}

if (!checks.hasRosettaStoryCardLink) {
  throw new Error(`Rosetta library card is missing its story link: ${JSON.stringify(checks)}`)
}

if (
  obsidianGuideChecks.title !== 'The FirstPair Guide to Reading Books in Obsidian' ||
  !obsidianGuideChecks.hasInstall ||
  !obsidianGuideChecks.hasReader ||
  !obsidianGuideChecks.hasOmnighost ||
  !obsidianGuideChecks.hasLibrary
) {
  throw new Error(`Obsidian guide is incomplete: ${JSON.stringify(obsidianGuideChecks)}`)
}

if (
  !bookPageChecks.hasBookDetail ||
  bookPageChecks.title !== 'Sail Rust Book' ||
  !bookPageChecks.hasHeadboard ||
  !bookPageChecks.hasDescription ||
  !bookPageChecks.hasStablePdfLink ||
  !bookPageChecks.hasStableEpubLink ||
  !bookPageChecks.hasStableVaultLink ||
  !bookPageChecks.hasReaderLink ||
  !bookPageChecks.hasChapterLink ||
  !bookPageChecks.hasVaultGuideLink ||
  !bookPageChecks.hasPostLink
) {
  throw new Error(`Book detail page smoke failed: ${JSON.stringify(bookPageChecks)}`)
}

if (
  !queryGraphBookPageChecks.hasBookDetail ||
  queryGraphBookPageChecks.title !== 'The QueryGraph Stack' ||
  !queryGraphBookPageChecks.hasPostLink
) {
  throw new Error(
    `QueryGraph book detail page smoke failed: ${JSON.stringify(queryGraphBookPageChecks)}`,
  )
}

if (
  !rosettaBookPageChecks.hasBookDetail ||
  rosettaBookPageChecks.title !== 'Rosetta: Comparative Voice Engineering as Editorial Method' ||
  !rosettaBookPageChecks.hasPostLink
) {
  throw new Error(
    `Rosetta book detail page smoke failed: ${JSON.stringify(rosettaBookPageChecks)}`,
  )
}

if (catalogChecks.hostedVaultGuideCount > 0 && !checks.hasHostedVaultGuideLink) {
  throw new Error(`Missing hosted vault-guide link: ${JSON.stringify(checks)}`)
}

if (checks.cardCount < 6 || checks.stageWidth < 300 || checks.stageHeight < 400) {
  throw new Error(`Layout smoke failed: ${JSON.stringify(checks)}`)
}

if (catalogChecks.failed.length > 0) {
  throw new Error(`Catalog links failed: ${JSON.stringify(catalogChecks.failed)}`)
}

if (catalogChecks.downloadableReaders.length > 0) {
  throw new Error(
    `HTML readers should render inline: ${JSON.stringify(catalogChecks.downloadableReaders)}`,
  )
}

if (catalogChecks.failedReaderBodies.length > 0) {
  throw new Error(
    `HTML readers should return book content, not the app shell: ${JSON.stringify(
      catalogChecks.failedReaderBodies,
    )}`,
  )
}

console.log(
  JSON.stringify(
    {
      ...checks,
      bookPageChecks,
      queryGraphBookPageChecks,
      rosettaBookPageChecks,
      obsidianGuideChecks,
      ...catalogChecks,
    },
    null,
    2,
  ),
)
