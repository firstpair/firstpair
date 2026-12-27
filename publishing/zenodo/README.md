# First Pair on Zenodo

[See the shelf register](STATUS.md) and the [31 individual decisions and four release checklists](REVIEW-31.md). Each entry represents one released PDF and EPUB pair. Its DOI belongs to those exact files. The source repository owns the manuscript. First Pair records the public delivery metadata and links to the archived edition.

## Select releases

1. Compare the title page, copyright page, EPUB metadata and acknowledgments with the owning repository and the public catalog. Check that the work reports or documents identifiable research. Apply the [Zenodo scope guidance](https://support.zenodo.org/help/en-gb/2-safelisting-spam/141-what-content-do-you-consider-spam) and [repository policies](https://about.zenodo.org/policies/). Keep previews, incomplete releases, unresolved attributions and unclear redistribution rights in the held list.
2. Check for an existing work by title and creator on Zenodo, DataCite and Crossref. Reuse an existing identifier where appropriate. The script also checks the public Zenodo title index and account deposits. Two museum datasets called *Pinax* were reviewed separately. The exceptions in the review file apply only to their specific record IDs, resource type and creator.
3. Enter the exact shelf edition in [review.json](review.json). Pin the catalog title, date, both SHA-256 hashes, format stamps, languages, author order, abstract, type, sources and terms. Review language variants separately. The release pins come from the public blob manifest.
4. For an individual creator, use the given and family names. An organization takes a single string. An explicit `creators` array also needs the verbatim catalog byline in `catalogAuthor`, including null when absent. `affiliation` qualifies the first creator. Document original authors, compilers, translators and adaptations in the description. The publisher field alone gives no authorship credit.
5. Record AI assistance in `disclosure` following [Zenodo’s guidance](https://support.zenodo.org/help/en-gb/13/227). For the eight confirmed corrections, the author approved an accompanying statement. Each statement names the author, acknowledges the tools, and identifies the original PDF and EPUB by their full hashes. The two published files stay byte-for-byte intact. The shelf uses `assistance` for the short credit on the matching edition and links the statement. A new byline or new files require a new review.
6. Keep existing licenses. The approved [custom terms](https://help.zenodo.org/docs/deposit/describe-records/licenses/) for original copyright-only works retain all rights and allow public reading and download. Use `rightsStatement` when terms vary by component. Separately licensed code, source texts, translations and data retain their own terms. Include all required credits, modifications and notices. Record the language codes for bilingual files and a related DOI for a supplement.

## Run from the First Pair root

Use Python 3.11 or newer on macOS or Linux and Poppler’s `pdftotext`. The plan has no remote writes and does not need a token. It reads the public release if the file is absent from the ignored `.tools/zenodo/` cache, checks both hashes, sizes, PDF readability and EPUB ZIP integrity, and writes the proposed metadata to that cache.

```sh
python3 publishing/zenodo/deposit.py plan reviewed
python3 -m unittest discover -s publishing/zenodo
```

For authenticated operations, keep a personal [Zenodo token](https://zenodo.org/account/settings/applications/tokens/new/) with `deposit:write` and `deposit:actions` in `~/.zenodo` with mode 600. Only the token text belongs in that file. The uploader sends a bearer header to the production Zenodo API and refuses redirects. No token belongs in the repository, arguments, logs or Vercel.

Set `slug` to a reviewed catalog slug. The first command creates or resumes a private working draft. Review its metadata and file list on Zenodo. **The second command makes the files public and registers an edition DOI.** It can also start from a reviewed row without a preexisting draft. Multiple slugs are accepted. The literal `reviewed` selects all reviewed rows, skipping already archived pairs during draft and publish.

```sh
python3 publishing/zenodo/deposit.py draft "$slug"
python3 publishing/zenodo/deposit.py publish "$slug"
```

The uploader checks the author list, affiliation, publisher, date, title, version, resource type, languages, description, related identifiers, access, license, file inventory, sizes and checksums before publishing. The local SHA-256 release pins are independent of the MD5 checksums Zenodo reports for transferred files. The script repeats the checks against the public record without authentication. Only verified records enter [the shelf index](../../src/generated/zenodo.json).

## Verify and deploy

```sh
python3 publishing/zenodo/deposit.py verify "$slug"
python3 publishing/zenodo/registry.py
python3 publishing/zenodo/report.py
python3 publishing/zenodo/citations.py
npm run check:catalog
npm run prod:build
npm run preview
# In another terminal
node tests/edition-doi.mjs
```

The local citation export writes `FirstPair.bib` and `FirstPair.csv` in `.tools/zenodo/`. Use specific slugs with `registry.py` to check a subset. It verifies DataCite registration, title, version and the doi.org destination. Regenerate the Markdown report, review the index, run the site checks and commit the review, report and index together. Push to main, wait for deployment and repeat with `FIRSTPAIR_SITE_URL=https://firstpair.org node tests/edition-doi.mjs`. The Vue component matches the content hashes in both release paths. Switching to a different edition hides the DOI until that pair has its own record.

## Recover an interruption

Keep the ignored `<slug>.state.json` file until verification succeeds. It records the draft ID immediately after creation. On a transfer timeout the uploader checks the same draft, verifies completed files and can reset an empty pending slot after a failed transfer. A conflicting checksum or extra file stops publication. Re-run the same slug when the service recovers.

For an ambiguous publish response run `verify` first. If creation failed before saving an ID, inspect My uploads and reconcile the draft and both files before any further creation. Keep a single publishing process per checkout. Do not commit drafts or credentials. A later manuscript revision needs [a new version of the same Zenodo work](https://help.zenodo.org/docs/deposit/manage-versions/). The script deliberately stops if an indexed pair is replaced in the review file. Preserve the earlier DOI and verify the newer version before changing the shelf mapping.

## Maintain the Rowwad translation

Run the read-only source comparison daily and again before each release.

```sh
python3 publishing/zenodo/check_rowwad.py
```

The check reads the [QuranEnc version](https://quranenc.com/en/browse/english_rwwad) and hashes the complete English CSV. The two pins in the reviewed edition come from the source manifest. A changed export, changed version or missing version must be investigated. Changing the pins alone does not update the book.

1. Compare the new publisher file and terms against the owning repository’s manifest. Preserve the unmodified translation, every note, version, date and source credit. Keep the earlier version available for provenance.
2. Follow the owning project’s First Pair instructions for rebuilding data, testing, generating the book and running `scripts/check_book.py book/dist-full`. Inspect the rendering of right-to-left text and notes. Check the 6,236 verses and the 1,891 Muwatta reports against their respective sources. Keep the whole work free.
3. Validate and release the revised shelf files. Start a **new version** from the existing Zenodo record and replace the prior files in the draft. Check the version, notices and hashes before publishing. The batch uploader protects existing editions from accidental creation of a second work.
4. Verify the public version and DataCite registration. Update the shelf mapping, review and source pins together, retaining the previous edition in the version history. Run the comparison again and confirm both public downloads and the new DOI.
