# Hosting a book's static site on firstpair.org

A book may have a full web edition: a multi-page static site with its own
layout, such as the Verso-style site of *Functional Programming in Lean for
Functional Programmers* (`fpilfp`). This note records where such a site can
live and what each choice costs. Written 2026-12-13.

## Current state

`fpilfp`'s web edition is hosted on GitHub Pages at
<https://firstpair.github.io/fpilfp/>, served from the `gh-pages` branch of
`firstpair/fpilfp`. Its library card links to it through the catalog field
`website`, shown as "Web edition".

## The `website` catalog field

`website` is optional on a book in `public/catalog.json`. The card and the
detail view show it as a "Web edition" link beside "Source".
`scripts/check-public-catalog.mjs` accepts either:

- an `https://` URL, for a site hosted elsewhere, or
- a path starting with `/`, for a site under `public/`; the check requires
  `public/<path>/index.html` to exist.

The publisher does not set this field. It merges a republished entry over the
existing record, so a `website` added by hand survives republishing.

Do not use the other link fields for this. `post` ("Story") is for
announcements and accepts a fixed list of origins. `homepage` ("Preview page")
is for First Pair's own preview pages and cannot be combined with `source`.

## Hosting the site on firstpair.org instead

Nothing technical prevents it. The publisher (`library:publish`) has no step
for a custom site, but the app serves any static files in `public/`.

How it would work:

- Copy the built site into `public/<slug>/web/`. It is then served at
  `https://firstpair.org/<slug>/web/`. Preview pages are already hosted this
  way, for example `/lighthouse-republics/preview/`.
- The site must use relative links only, and its internal links must end in
  `/` so that relative paths resolve. `fpilfp`'s site meets both.
- No existing route collides. `vercel.json` sends `/read/…` and `/learn/…` to
  the reader, and `/<slug>/(pdf|epub|vault|mobile-vault|emacs|cover)/` (also
  with a version segment) to the deliverable handler; everything else falls
  through to the filesystem. Avoid those format names as folder names.
- The reader's Content-Security-Policy is not an obstacle. The no-script
  policy is set by `api/reader.mjs` and applies only to `/read/…`. Files in
  `public/` are served directly, so a site's own scripts run.
- Set `website` to `/<slug>/web/`.

What it costs:

- The site is committed to this repository, where other books keep their
  payloads in Blob storage. `fpilfp`'s site is about 6.5 MB without its
  downloads folder, mostly fonts, against 7.5 MB for all of `public/` at the
  time of writing.
- Leave the downloads folder out and point the site's download links at the
  library's own `/<slug>/pdf/`, `/<slug>/epub/` and `/<slug>/vault/`.
- Updating is manual: after each book rebuild, copy the site, commit, and
  deploy. The publisher will not do it. A script in the book's repository
  should own the copy.

## Decision

Keep GitHub Pages for now (decided 2026-12-13). Hosting on firstpair.org
would keep readers on one site and remains open.
