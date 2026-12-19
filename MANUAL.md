# Publishing The Rattle Guide by hand

Use one Programming shelf card. The Original Edition owns the base routes.
The Dudley Edition is a named version under the same slug. Both are full
books. Obtain explicit full-release approval before publishing either.

## Prepare the workstation

Use the press Mac with GitHub push access to both repositories, the First Pair
Git integration for production deployments, Blob access, and writable
`~/icloud/books`. Keep credentials out of Git. Read First Pair's AGENTS.md
and the book's FIRSTPAIR.md. Clone missing repositories into ~/src with
`git clone https://github.com/firstpair/firstpair.git` and
`git clone https://github.com/firstpair/rattle-guide.git` respectively.

Run these blocks in the same shell. Stop on any failure. Check that each
branch tracks main and has no edits. Resolve any local changes with their
owner before pulling. The compiler checkout in ~/src/rattle is independent.

```sh
press="$HOME/src/firstpair"
book="$HOME/src/rattle-guide"
for repo in "$press" "$book"; do
  git -C "$repo" rev-parse --show-toplevel
  git -C "$repo" status -sb
  git -C "$repo" remote -v
done
git -C "$press" pull --ff-only
git -C "$book" pull --ff-only
cd "$press"
publishing/scripts/install-toolchain.sh
git status -sb
```

The installer upgrades system tools and can change the lockfile and npm
dependencies. Review, commit and push any intended updates before proceeding.
For a revision, edit book/original.md or the Dudley opening in book/dudley.md and its scenes in book/conversations.md,
retain attribution and license text, update the appropriate build configuration's
literal version, and commit and push the reviewed changes. Both builds use
the same Git revision. The loose Rattle-*.pdf and Rattle-*.epub drafts are
excluded from publication.

## Build and inspect

```sh
cd "$book"
"$press/publishing/scripts/build-library-book.sh" --repo-root "$book"
"$press/publishing/scripts/build-library-book.sh" --repo-root "$book" --config book.build.dudley.json
cp metadata.dudley.yaml dist-dudley/metadata.yaml
git rev-parse HEAD
for dir in dist dist-dudley; do
  head -10 "$dir/VERSION.md"
  stem=$(awk '/^title_stem:/ {print $2}' "$dir/VERSION.md")
  pdftotext -f 2 -l 2 "$dir/$stem.pdf" -
  unzip -tq "$dir/$stem.epub"
done
cd "$press"
npm run check:catalog
```

Require both build verifiers to pass. Open the PDF and EPUB in each directory.
Check the image cover first, then the correct title, firstpair.press, version
and full Git commit. Inspect the cover and headboard at full size, including
chiefscientist.org. Check the HTML and chapter indexes. The original starts
with “A guide to Rattle” and Dudley opens in a café.

## Publish one edition at a time

Run the dry run first. Check the shelf, source, full edition, dist directory,
artwork and versioned iCloud filenames. Run the second line only after review.

```sh
cd "$press"
npm run library:publish -- ~/src/rattle-guide --full --version-label "Original Edition" --dry-run
npm run library:publish -- ~/src/rattle-guide --full --version-label "Original Edition" --no-deploy
```

Verify the original using the checks below before continuing. On the first
release even the Dudley dry run needs the original's source map entry.
Keep both version flags on the Dudley command to protect the base routes.

```sh
npm run library:publish -- ~/src/rattle-guide/dist-dudley --full --slug rattle-guide --shelf programming --version dudley --version-label "Dudley Edition" --dry-run
npm run library:publish -- ~/src/rattle-guide/dist-dudley --full --slug rattle-guide --shelf programming --version dudley --version-label "Dudley Edition" --no-deploy
```

The Dudley build inserts the conversations throughout the complete original
and checks that all original paragraphs remain in order. Copying its metadata
into dist-dudley selects the correct art during publication. Confirm that the
dry runs select rattle-guide-cover-team.png for Original and rattle-cover.png
for Dudley.

The publisher checks both repositories against their upstreams, stages the
package, uploads changed objects, records and pushes the manifests, copies
versioned books to iCloud and runs site checks. The push to main triggers
production through Vercel’s Git integration. The flag `--no-deploy` skips
the separate CLI deployment and its live check. **The push still publishes
the book.** No local Vercel login is needed for this path. Wait for the
production catalog to match before checking downloads. From the press root,
repeat this check after each publish until it prints “Catalog matches”.
If it stays stale, inspect the deployment for the pushed commit.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const entry = catalog => catalog.books.find(b => b.slug === 'rattle-guide')
const local = entry(JSON.parse(readFileSync('public/catalog.json', 'utf8')))
const live = await fetch('https://firstpair.org/catalog.json?t=' + Date.now())
assert.ok(local && live.ok)
assert.deepEqual(entry(await live.json()), local)
console.log('Catalog matches')
JS
```

## Verify each release

```sh
verify_edition() {
  local dir="$1" suffix="$2" name ext route
  name=$(sed -n 's/^kindle_name: //p' "$dir/VERSION.md")
  for ext in pdf epub; do
    test -f "$HOME/icloud/books/$name.$ext" &&
    test ! -L "$HOME/icloud/books/$name.$ext" &&
    cmp "$dir/$name.$ext" "$HOME/icloud/books/$name.$ext" || return 1
    curl -fsSL "https://firstpair.org/rattle-guide$suffix/$ext/" |
      cmp "$dir/$name.$ext" - || return 1
  done
  for route in "" chapters/; do
    curl -fsSL "https://firstpair.org/read/rattle-guide$suffix/$route" -o /dev/null || return 1
  done
  git -C "$press" status -sb
  git -C "$book" status -sb
}
verify_edition "$book/dist" ""
# After the Dudley release also run
verify_edition "$book/dist-dudley" /dudley
```

Open [First Pair](https://firstpair.org/) and [the book page](https://firstpair.org/books/rattle-guide/) and select Programming. Check each
tab, its single-page reader, a chapter and the return link. Compare the
rattle-guide entry in the [live catalog](https://firstpair.org/catalog.json)
with public/catalog.json, including versions. Both Git trees should be clean
and synchronized.

If a push or deployment fails, inspect git status and git log first. Preserve
uploaded Blob references. Review the catalog, both route maps, book-uploads
manifests and public/rattle-guide before committing any missing metadata.
Push the scoped commit. If the metadata already reached main, check production
before retrying the Git deployment. With an authenticated CLI and a linked
production checkout, a manual fallback is
`vercel deploy --prod --yes`. Repeat verification before another upload.

## Dudley editions

Introduce Dudley at the start of the reading text, after the cover and
publication information. Use the original café portrait from
[FPILFP Edition 2D](https://github.com/firstpair/fpilfp/blob/734f0db7/book/art/dudley.png).
Keep it in the book’s source repository. The following commands assume
the source root and a new destination.

```sh
mkdir -p cover
curl -fsSL https://raw.githubusercontent.com/firstpair/fpilfp/734f0db7/book/art/dudley.png -o cover/dudley-cafe.png
test "$(git hash-object cover/dudley-cafe.png)" = 0fbcc3d064f41aedee632d0de32f16b09864e1ac
```

Include descriptive alt text, a brief paragraph about the café regular who
asks for the missing step, and a credit to the original edition. See the
[portrait and introduction in Rattle Eats Rust](https://github.com/firstpair/rattle-eats-rust/blob/main/book/portrait.md).
Use a path the manuscript renderer can resolve. A link-rewriting hook
must preserve local image references. Check the image in the PDF, EPUB,
single-page reader and the first chapter containing prose. Some books
give the cover its own chapter file. Follow the table of contents to find
the opening page and verify that its image URL returns the original PNG.

For [Rattle Eats Rust](https://firstpair.org/books/rattle-eats-rust/), use
[its release commands](https://github.com/firstpair/rattle-eats-rust/blob/main/FIRSTPAIR.md).
The interactive introduction goes with the First Edition. Check that
the staged HTML filenames differ even after case folding. Open both
[the complete book](https://firstpair.org/read/rattle-eats-rust/) and
[the interactive introduction](https://firstpair.org/learn/rattle-eats-rust/)
after releasing the Dudley Edition. Check that the former reaches the
acknowledgments and the latter responds to the dialect and build controls.
