# Publication schedule

What is prepared and not yet live, as of 2026-12-02. Remove a line when its post
or book is live and verified.

## Where a post goes

| Subject | Blog |
| --- | --- |
| Unix tools | [querygraph.ai](https://querygraph.ai) |
| Photo tools | [firstpair.press](https://firstpair.press) |
| Everything | also [chief.sc](https://chief.sc) |

A textpack names one blog in `omnighost.blog`. The second blog and chief.sc are
separate imports of the same pack.

"Update" below means the post is already live under the same slug, so the
textpack replaces its text at the same URL (omnighost's update). "Publish" means
the post is new on that blog.

Textpacks are in `~/icloud/blogs`, and each is also committed in its source
repository under `docs/blog/<slug>/dist/`. "Live" below was checked against each
blog's `sitemap-posts.xml` on 2026-12-02, and for the Unix and Photo posts
against the text of the live post as well.

## Books

Every Unix and Photo manual on [firstpair.org](https://firstpair.org) matches
its source. Published on 2026-12-02:

- The diskproxy Manual 1.1.0-3151268f
- Semantic Unison 1.5.0-9b540183, which adds the SQLite guard

Still open:

- [ ] **The FirstPair Photo Stack** (1.2.0-b3ab986c) was built before Semantic
  Unison's SQLite guard. Decide whether the stack book should mention it, and
  rebuild if so.
- [ ] Add the catalog `post` link to each book below once its post is live.

## Unix tools

| Post | Textpack | querygraph.ai | chief.sc | To do |
| --- | --- | --- | --- | --- |
| semantic-unison | `semantic-unison (1.5.0-18a3ce)` | not live | not live | Publish on both |
| packdir | `packdir (1.0.0-9fa030)` | not live | not live | Publish on both |
| diskproxy | `diskproxy (0.3.0-c37552)` | live, older text | live, older text | Update on both; also live on firstpair.press, see below |
| tursolite | `tursolite (0.2.0-2de0ce)` | not live | not live | Publish on both |

diskproxy is shelved under both Unix and Photography, and its textpack names
firstpair.press, where it was first published. Its live text on all three blogs
predates every delivered textpack.

## Photo tools

| Post | Textpack | firstpair.press | chief.sc | To do |
| --- | --- | --- | --- | --- |
| phindex | `phindex (0.7.0-aa7905)` | not live | not live | Publish on both |
| tiffgraph | `tiffgraph (0.1.0-842cda)` | not live | not live | Publish on both |
| dng-compare | `dng-compare (2.1.0-4fed9d)` | live at 1.0.0 | not live | Update on firstpair.press; publish as new on chief.sc |
| phidentify | `phidentify (0.3.0-d5323a)` | live at 0.2.0 | live at 0.2.0 | Update on both |
| lightroom-repair | `lightroom-repair (1.1.0-4a59cd)` | live at 1.0.0 | live at 1.0.0 | Update on both |
| diskproxy | `diskproxy (0.3.0-c37552)` | live, older text | live, older text | Update on both |
| photostack | `photostack (1.2.0-4c82f1)` | not live | not live | Publish on both, after the posts it links to |
| fotovox | `fotovox (1.1.0-694a70)` | not live | not live | Publish on both |
| fotovox-manual | `fotovox-manual (1.6.1-40c884)` | live, older text (published 2026-12-09; App Store support URL) | not live | Update on firstpair.press; publish as new on chief.sc. Also a book at firstpair.org/fotovox/ since 2026-12-12, at 1.6.0; rebuild it at 1.6.1 |
| fotovox-code | `fotovox-code (1.1.0-7b96df)` | not live | not live | Publish on both; announces the book at firstpair.org/fotovox-code/ |

## Suggested order

1. Update the four live posts whose text is behind: diskproxy,
   lightroom-repair, phidentify, dng-compare.
2. Publish tiffgraph, then phindex, which builds on tiffgraph and phidentify.
3. Publish packdir, then semantic-unison, which uses packdir.
4. Publish tursolite, then photostack last, since it is the overview of the whole shelf.
5. Add the `post` links to the catalog.

## Other delivered textpacks that are not live

These were checked by slug only, against firstpair.press, querygraph.ai and
chief.sc. A post published under another slug would not be found, and some of
the older ones may have been left out on purpose.

| Textpack | Names | Live on |
| --- | --- | --- |
| `rosetta-october-2026 (0.0.0-d791fb)` | firstpair.press | none |
| `eigen-times-v2 (0.2.0-78dbc2)` | firstpair.press | none |
| `suffix-sorts-the-work (0.1.0-836484)` | firstpair.org | none |
| `graph-stores-under-strain (0.1.0-162b7e)` | querygraph.ai | none |
| `announcing-sail-iggy (0.6.4-507886)` | querygraph.ai | none |
| `announcing-typesec (0.12.0-4a9b5f)` | querygraph.ai | none |
| `modcon-2026-mojo-open-source` | devreal.ai | none |
| `03-before-apache-spark-matei-zaharia` | none named | none |
| `grust-crab`, `grust-lobster` (0.12.0) | querygraph.ai | none |
| `grust-prawn` (0.13.0), `grust-crayfish` (0.13.1) | querygraph.ai | none |
| `grust-acorn` (0.14.0), `grust-gooseneck` (0.15.0), `grust-copepod` (0.15.1) | querygraph.ai | none |
| `grust-amphipod` (0.16.0), `grust-isopod` (0.17.0), `grust-ostracod` (0.18.0), `grust-mantis` (0.19.0) | querygraph.ai | none |
| `grust-tadpole` (0.21.0), `grust-tanaid` (0.24.0) | querygraph.ai | none |
| `agentgym-volcano (0.3.0-a378f7)` | querygraph.ai | querygraph.ai; not on chief.sc |
| `announcing-pinax (0.2.0-1bc880)` | querygraph.ai | querygraph.ai; not on chief.sc |

The devreal.ai and adversari.al sitemaps could not be read, so posts that name
those blogs were checked on the other three only.
