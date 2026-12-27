import { access, readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const publicDir = join(root, 'public')
const catalogPath = join(publicDir, 'catalog.json')
const vercelPath = join(root, 'vercel.json')

const catalog = JSON.parse(await readFile(catalogPath, 'utf8'))
const vercel = JSON.parse(await readFile(vercelPath, 'utf8'))
const routeDestinations = new Map(
  (vercel.routes ?? []).filter((route) => route.src).map((route) => [route.src, route.dest]),
)
const hasReaderProxyRoute = routeDestinations.get('^/read(?:/(.*))?$') === '/api/reader?path=$1'
const hasTutorialProxyRoute =
  routeDestinations.get('^/learn(?:/(.*))?$') === '/api/reader?path=$1&area=tutorial'
const hasDeliverableProxyRoute =
  routeDestinations.get('^/([A-Za-z0-9-]+)/(pdf|epub|vault|mobile-vault|emacs|cover)/?$') ===
  '/api/deliverable?slug=$1&format=$2'
const hasObsidianHandbookRoute =
  routeDestinations.get('^/obsidian/?$') === '/obsidian/index.html'
const hasEmacsHandbookRoute = routeDestinations.get('^/emacs/?$') === '/emacs/index.html'
const hasVersionDeliverableRoute =
  routeDestinations.get('^/([A-Za-z0-9-]+)/([A-Za-z0-9-]+)/(pdf|epub|vault|mobile-vault|emacs|cover)/?$') ===
  '/api/deliverable?slug=$1&version=$2&format=$3'
const reservedVersionIds = new Set(['guide', 'emacs-guide', 'chapters', 'pdf', 'epub', 'vault', 'mobile-vault', 'emacs', 'cover'])
const invalidVersions = []
const hasFilesystemRoute = (vercel.routes ?? []).some((route) => route.handle === 'filesystem')
const hasAppFallbackRoute = routeDestinations.get('^/(.*)$') === '/index.html'
const { readerBooks } = await import('../reader-map.mjs')
const { deliverableBooks } = await import('../deliverable-map.mjs')
const readerMapEntries = new Map(readerBooks.map((book) => [book.slug, book]))
const deliverableMapEntries = new Map(deliverableBooks.map((book) => [book.slug, book]))
const catalogSlugs = new Set(catalog.books.map((book) => book.slug))
const publicEntries = await readdir(publicDir)
const publicBookSlugs = []

for (const entry of publicEntries) {
  const entryPath = join(publicDir, entry)

  const isSitePage = await access(join(entryPath, 'SITE-PAGE.json')).then(
    () => true,
    () => false,
  )
  if ((await stat(entryPath)).isDirectory() && !isSitePage) {
    publicBookSlugs.push(entry)
  }
}

publicBookSlugs.sort()

const missingFromCatalog = publicBookSlugs.filter((slug) => !catalogSlugs.has(slug))
const staleCatalogEntries = [...catalogSlugs].filter((slug) => !publicBookSlugs.includes(slug))
const requiredFields = ['pdf', 'epub', 'html', 'htmlChapters', 'htmlSource', 'htmlChaptersSource']
const missingFields = Object.fromEntries(
  requiredFields.map((field) => [
    field,
    catalog.books.filter((book) => !book[field]).map((book) => book.slug),
  ]),
)
const missingLocalPaths = []
const invalidReaderRoutes = []
const staleReaderMap = []
const invalidSourceUrls = []
const invalidTutorialRoutes = []
const invalidVaultGuideRoutes = []
const invalidEmacsGuideRoutes = []
const invalidPreviewSources = []
const invalidPostUrls = []
const invalidAuthors = []
// Story links may live on First Pair Press, QueryGraph, or a paper's own site.
const validPostOrigins = new Set([
  'https://firstpair.press',
  'https://querygraph.ai',
  'https://eigentimes.com',
  'https://firstpair.org',
])
const validShelves = new Set(['history', 'theology', 'literature', 'music', 'howto', 'business', 'unix',
  'photography',
  'publishing', 'programming', 'formal-verification', 'querygraph', 'eigentimes', 'math', 'other'])
const invalidShelves = []
const staleDeliverableMap = []

for (const book of catalog.books) {
  if (book.headboardLayout && (!book.headboard || !['banner', 'background'].includes(book.headboardLayout))) {
    throw new Error(`${book.slug}: headboardLayout needs a headboard and must be banner or background`)
  }
  if (book.notebooks) {
    for (const language of ['python', 'ocaml']) {
      const href = book.notebooks[language]
      if (typeof href !== 'string' || !URL.canParse(href) || new URL(href).protocol !== 'https:' || !new URL(href).pathname.endsWith('.ipynb')) {
        invalidSourceUrls.push({ slug: book.slug, field: `notebooks.${language}`, url: href })
      }
    }
  }
  if (book.author !== undefined && (typeof book.author !== 'string' || !book.author.trim())) {
    invalidAuthors.push({ slug: book.slug, author: book.author })
  }

  if (book.shelf && !validShelves.has(book.shelf)) {
    invalidShelves.push({ slug: book.slug, shelf: book.shelf })
  }

  // `shelves` lists every shelf of a book; its first is the book's `shelf`.
  if (book.shelves !== undefined) {
    const shelves = Array.isArray(book.shelves) ? book.shelves : []
    if (!shelves.length || shelves[0] !== book.shelf || new Set(shelves).size !== shelves.length ||
        shelves.some((shelf) => !validShelves.has(shelf))) {
      invalidShelves.push({ slug: book.slug, shelves: book.shelves })
    }
  }

  if ((book.homepage || book.tags?.includes('preview')) && book.source) {
    invalidPreviewSources.push({ slug: book.slug, source: book.source })
  }

  if (book.html !== `/read/${book.slug}/`) {
    invalidReaderRoutes.push({ slug: book.slug, field: 'html', path: book.html })
  }

  if (book.htmlChapters !== `/read/${book.slug}/chapters/`) {
    invalidReaderRoutes.push({ slug: book.slug, field: 'htmlChapters', path: book.htmlChapters })
  }

  // Tutorial is an optional deliverable. When present, the hosted route and its
  // backing Blob source must both be set and consistent.
  if (book.tutorial || book.tutorialSource) {
    if (book.tutorial !== `/learn/${book.slug}/`) {
      invalidTutorialRoutes.push({ slug: book.slug, field: 'tutorial', path: book.tutorial })
    }

    if (!book.tutorialSource?.startsWith('https://')) {
      invalidSourceUrls.push({ slug: book.slug, field: 'tutorialSource', url: book.tutorialSource })
    }
  }

  // New vault guides use the reader proxy just like book HTML. Legacy
  // Markdown Blob links remain valid during migration, but any entry with a
  // vaultGuideSource must expose the canonical hosted route.
  if (book.vaultGuide || book.vaultGuideSource) {
    if (book.vaultGuideSource) {
      if (book.vaultGuide !== `/read/${book.slug}/guide/`) {
        invalidVaultGuideRoutes.push({
          slug: book.slug,
          field: 'vaultGuide',
          path: book.vaultGuide,
        })
      }

      if (!book.vaultGuideSource.startsWith('https://')) {
        invalidSourceUrls.push({
          slug: book.slug,
          field: 'vaultGuideSource',
          url: book.vaultGuideSource,
        })
      } else if (
        !URL.canParse(book.vaultGuideSource) ||
        !new URL(book.vaultGuideSource).pathname.toLowerCase().endsWith('.html')
      ) {
        invalidVaultGuideRoutes.push({
          slug: book.slug,
          field: 'vaultGuideSource',
          path: book.vaultGuideSource,
        })
      }
    } else if (!book.vaultGuide?.startsWith('https://')) {
      invalidVaultGuideRoutes.push({
        slug: book.slug,
        field: 'vaultGuide',
        path: book.vaultGuide,
      })
    }
  }

  // The Emacs edition has its own hosted guide route and Blob-backed HTML.
  if (book.emacsGuide || book.emacsGuideSource) {
    if (book.emacsGuide !== `/read/${book.slug}/emacs-guide/`) {
      invalidEmacsGuideRoutes.push({ slug: book.slug, field: 'emacsGuide', path: book.emacsGuide })
    }

    if (!book.emacsGuideSource?.startsWith('https://')) {
      invalidSourceUrls.push({ slug: book.slug, field: 'emacsGuideSource', url: book.emacsGuideSource })
    } else if (
      !URL.canParse(book.emacsGuideSource) ||
      !new URL(book.emacsGuideSource).pathname.toLowerCase().endsWith('.html')
    ) {
      invalidEmacsGuideRoutes.push({
        slug: book.slug,
        field: 'emacsGuideSource',
        path: book.emacsGuideSource,
      })
    }
  }

  if (book.emacs && !book.emacs.startsWith('https://')) {
    invalidSourceUrls.push({ slug: book.slug, field: 'emacs', url: book.emacs })
  }

  if (book.vault && !book.vault.startsWith('https://')) {
    invalidSourceUrls.push({ slug: book.slug, field: 'vault', url: book.vault })
  }

  if (book.mobileVault && !book.mobileVault.startsWith('https://')) {
    invalidSourceUrls.push({ slug: book.slug, field: 'mobileVault', url: book.mobileVault })
  }

  if (book.headboard) {
    if (book.headboard.startsWith('/')) {
      const publicPath = join(publicDir, book.headboard.replace(/^\/+/, ''))

      try {
        await stat(publicPath)
      } catch {
        missingLocalPaths.push({ slug: book.slug, field: 'headboard', path: book.headboard })
      }
    } else if (!book.headboard.startsWith('https://')) {
      invalidSourceUrls.push({ slug: book.slug, field: 'headboard', url: book.headboard })
    }
  }

  // A web edition is a full static site for the book: an https URL, or a path
  // under public/ (see docs/PUBLIC-STATIC.md).
  if (book.website !== undefined) {
    if (typeof book.website === 'string' && book.website.startsWith('/')) {
      try {
        await stat(join(publicDir, book.website.replace(/^\/+/, ''), 'index.html'))
      } catch {
        missingLocalPaths.push({ slug: book.slug, field: 'website', path: book.website })
      }
    } else if (
      typeof book.website !== 'string' ||
      !URL.canParse(book.website) ||
      new URL(book.website).protocol !== 'https:'
    ) {
      invalidSourceUrls.push({ slug: book.slug, field: 'website', url: book.website })
    }
  }

  if (
    book.post &&
    (!URL.canParse(book.post) || !validPostOrigins.has(new URL(book.post).origin))
  ) {
    invalidPostUrls.push({ slug: book.slug, post: book.post })
  }

  // Versions of a title: each has its own routes one segment deeper and its
  // own Blob sources; ids must be slugs that cannot be mistaken for an area.
  // Languages: optional BCP 47 codes on the title and its versions; a title
  // may list each language once, so the library can show one tab per language.
  const langPattern = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/
  const seenLangs = new Set()
  for (const [where, lang] of [[book.slug, book.lang], ...(book.versions ?? []).map((item) => [`${book.slug}/${item.id}`, item.lang])]) {
    if (lang === undefined) continue
    if (!langPattern.test(lang)) invalidVersions.push({ slug: where, field: 'lang', value: lang })
    else if (seenLangs.has(lang)) invalidVersions.push({ slug: where, field: 'lang (duplicate)', value: lang })
    seenLangs.add(lang)
  }

  for (const version of book.versions ?? []) {
    const prefix = `${book.slug}/${version.id}`
    const problem = (field, value) => invalidVersions.push({ slug: prefix, field, value })
    if (!/^[a-z0-9-]+$/.test(version.id ?? '') || reservedVersionIds.has(version.id)) problem('id', version.id)
    if (!version.label) problem('label', version.label)
    for (const field of ['pdf', 'epub', 'htmlSource', 'htmlChaptersSource']) if (!version[field]?.startsWith('https://')) problem(field, version[field])
    if (version.html !== `/read/${prefix}/`) problem('html', version.html)
    if (version.htmlChapters !== `/read/${prefix}/chapters/`) problem('htmlChapters', version.htmlChapters)
    if (version.vaultGuide || version.vaultGuideSource) {
      if (version.vaultGuide !== `/read/${prefix}/guide/`) problem('vaultGuide', version.vaultGuide)
      if (!version.vaultGuideSource?.startsWith('https://')) problem('vaultGuideSource', version.vaultGuideSource)
    }
    if (version.emacsGuide || version.emacsGuideSource) {
      if (version.emacsGuide !== `/read/${prefix}/emacs-guide/`) problem('emacsGuide', version.emacsGuide)
      if (!version.emacsGuideSource?.startsWith('https://')) problem('emacsGuideSource', version.emacsGuideSource)
    }
    for (const field of ['vault', 'mobileVault', 'emacs', 'cover']) if (version[field] && !version[field].startsWith('https://')) problem(field, version[field])
    if (!hasVersionDeliverableRoute) problem('route', 'versioned deliverable route missing from vercel.json')
  }

  for (const field of ['htmlSource', 'htmlChaptersSource']) {
    if (!book[field]?.startsWith('https://')) {
      invalidSourceUrls.push({ slug: book.slug, field, url: book[field] })
    }
  }

  const expectedChaptersIndex = book.htmlChaptersSource
  const expectedChaptersBase = expectedChaptersIndex.replace(/\/index\.html$/, '')

  const readerMapEntry = readerMapEntries.get(book.slug)
  const expectedTutorialSource = book.tutorialSource ?? undefined
  const expectedVaultGuideSource = book.vaultGuideSource ?? undefined
  const expectedEmacsGuideSource = book.emacsGuideSource ?? undefined

  if (
    !readerMapEntry ||
    readerMapEntry.htmlSource !== book.htmlSource ||
    readerMapEntry.htmlChaptersSource !== expectedChaptersIndex ||
    readerMapEntry.htmlChaptersBase !== expectedChaptersBase ||
    (readerMapEntry.tutorialSource ?? undefined) !== expectedTutorialSource ||
    (readerMapEntry.vaultGuideSource ?? undefined) !== expectedVaultGuideSource ||
    (readerMapEntry.emacsGuideSource ?? undefined) !== expectedEmacsGuideSource ||
    (book.versions ?? []).some((version) =>
      readerMapEntry.versions?.[version.id]?.htmlSource !== version.htmlSource ||
      readerMapEntry.versions?.[version.id]?.htmlChaptersSource !== version.htmlChaptersSource ||
      (readerMapEntry.versions?.[version.id]?.vaultGuideSource ?? undefined) !== (version.vaultGuideSource ?? undefined) ||
      (readerMapEntry.versions?.[version.id]?.emacsGuideSource ?? undefined) !== (version.emacsGuideSource ?? undefined))
  ) {
    staleReaderMap.push({
      slug: book.slug,
      expected: {
        htmlSource: book.htmlSource,
        htmlChaptersSource: expectedChaptersIndex,
        htmlChaptersBase: expectedChaptersBase,
        tutorialSource: expectedTutorialSource,
        vaultGuideSource: expectedVaultGuideSource,
        emacsGuideSource: expectedEmacsGuideSource,
      },
      actual: readerMapEntry,
    })
  }

  const deliverableMapEntry = deliverableMapEntries.get(book.slug)
  const expectedDeliverables = {
    slug: book.slug,
    title: book.title,
    pdf: book.pdf,
    epub: book.epub,
    ...(book.vault ? { vault: book.vault } : {}),
    ...(book.mobileVault ? { mobileVault: book.mobileVault } : {}),
    ...(book.emacs ? { emacs: book.emacs } : {}),
    ...(book.cover ? { cover: book.cover } : {}),
    ...(book.versions?.length
      ? {
          versions: Object.fromEntries(book.versions.map((version) => {
            const item = { pdf: version.pdf, epub: version.epub }
            for (const field of ['vault', 'mobileVault', 'emacs', 'cover']) if (version[field]) item[field] = version[field]
            return [version.id, item]
          })),
        }
      : {}),
  }

  if (
    !deliverableMapEntry ||
    JSON.stringify(deliverableMapEntry) !== JSON.stringify(expectedDeliverables)
  ) {
    staleDeliverableMap.push({
      slug: book.slug,
      expected: expectedDeliverables,
      actual: deliverableMapEntry,
    })
  }

  for (const field of ['homepage', ...requiredFields]) {
    const value = book[field]

    if (!value || !value.startsWith('/')) {
      continue
    }

    if (value.startsWith('/read/') || value.startsWith('/learn/')) {
      continue
    }

    const publicPath = join(publicDir, value.replace(/^\/+/, ''))

    try {
      await stat(publicPath)
    } catch {
      missingLocalPaths.push({ slug: book.slug, field, path: value })
    }
  }
}

const hasMissingFields = Object.values(missingFields).some((slugs) => slugs.length > 0)

if (
  missingFromCatalog.length ||
  staleCatalogEntries.length ||
  hasMissingFields ||
  missingLocalPaths.length ||
  invalidReaderRoutes.length ||
  invalidTutorialRoutes.length ||
  invalidVaultGuideRoutes.length ||
  invalidEmacsGuideRoutes.length ||
  invalidPreviewSources.length ||
  invalidPostUrls.length ||
  invalidAuthors.length ||
  invalidShelves.length ||
  invalidVersions.length ||
  staleReaderMap.length ||
  staleDeliverableMap.length ||
  invalidSourceUrls.length ||
  !hasReaderProxyRoute ||
  !hasTutorialProxyRoute ||
  !hasDeliverableProxyRoute ||
  !hasObsidianHandbookRoute ||
  !hasEmacsHandbookRoute ||
  !hasFilesystemRoute ||
  !hasAppFallbackRoute
) {
  console.error(
    JSON.stringify(
      {
        missingFromCatalog,
        staleCatalogEntries,
        missingFields,
        missingLocalPaths,
        invalidReaderRoutes,
        invalidTutorialRoutes,
        invalidVaultGuideRoutes,
        invalidEmacsGuideRoutes,
        invalidPreviewSources,
        invalidPostUrls,
        invalidAuthors,
        invalidShelves,
        invalidVersions,
        hasVersionDeliverableRoute,
        staleReaderMap,
        staleDeliverableMap,
        invalidSourceUrls,
        hasReaderProxyRoute,
        hasTutorialProxyRoute,
        hasDeliverableProxyRoute,
        hasObsidianHandbookRoute,
        hasEmacsHandbookRoute,
        hasFilesystemRoute,
        hasAppFallbackRoute,
      },
      null,
      2,
    ),
  )
  process.exit(1)
}

console.log(
  JSON.stringify(
    {
      publicBooks: publicBookSlugs,
      catalogBooks: catalog.books.map((book) => book.slug),
      count: catalog.books.length,
    },
    null,
    2,
  ),
)
