"""Render a shelf audit from reviewed releases, holds and the publication ledger."""

from collections import Counter

from deposit import HERE, INDEX, ROOT, read, require, terms_for


def link(slug, title):
    return f"[{title.replace('|', '&#124;')}](https://firstpair.org/books/{slug}/)"


def report():
    books = {b["slug"]: b for b in read(ROOT / "public/catalog.json")["books"]}
    manifest = read(ROOT / "book-uploads/blob-manifest.json")["books"]
    review = read(HERE / "review.json")
    rows, held = review["editions"], review["held"]
    ledger = read(INDEX)
    require(not (rows.keys() & held.keys()), "A reviewed work is also on hold")
    require(ledger.keys() <= rows.keys(), "Review missing for an archived edition")
    require(len({e["doi"] for e in ledger.values()}) == len(ledger), "Duplicate identifier")
    numbered, waiting, changed = [], [], []
    for slug, row in rows.items():
        name = link(slug, row["title"])
        if slug not in ledger:
            waiting.append(name + " | Awaiting a verified public record")
            continue
        entry = ledger[slug]
        require(all(entry[k] == row[k] for k in ("version", "pdf", "epub")), "Edition mismatch")
        doi = entry["doi"]
        require(doi == "10.5281/zenodo." + entry["record"], "Record ID mismatch")
        if (
            slug not in books
            or slug not in manifest
            or any(
                entry[f] != manifest[slug]["units"][f]["sha256"]
                or books[slug][f] != manifest[slug]["units"][f]["url"]
                for f in ("pdf", "epub")
            )
        ):
            changed.append(name)
        terms = terms_for(row)
        versions = row["version"]
        if versions != row["epubVersion"]:
            versions += " / " + row["epubVersion"]
        numbered.append(f"{name} | [{doi}](https://doi.org/{doi}) | {versions} | {terms}")
    for slug, b in books.items():
        if slug not in rows:
            waiting.append(link(slug, b["title"]) + " | " + held.get(slug, "Awaiting review"))
    kinds = Counter(rows[s]["type"] for s in ledger)
    categories = {
        "book": "book",
        "preprint": "preprint",
        "workingpaper": "working paper",
        "report": "technical report",
        "lesson": "lesson",
    }
    totals = [
        f"{kinds[k]} {label}{'s' if kinds[k] != 1 else ''}"
        for k, label in categories.items()
        if kinds[k]
    ]
    require(kinds.keys() <= categories.keys(), "Unlisted resource type")
    corrected = sum(bool(rows[s].get("correction")) for s in ledger)
    if len(totals) > 1:
        totals[-1] = "and " + totals[-1]
    waiting_label = (
        "Public previews"
        if waiting
        and set(books) - ledger.keys() == held.keys()
        and all("preview" in books[slug]["pdf"] for slug in held)
        else "Awaiting publication or review"
    )
    lines = [
        "# First Pair archive",
        "",
        f"{len(ledger)} editions have a verified public Zenodo record. The current library has {len(books)} titles.",
        "The archive includes " + ", ".join(totals) + ".",
        "",
        (
            "Each DOI identifies one PDF and EPUB pair. If the versions differ, the PDF comes first. "
            f"Authorship corrections accompany {corrected} records. Other language variants and "
            "alternate editions are outside this count."
        ),
        "",
        "[Read the decisions on 31 titles and the four preview release checklists](REVIEW-31.md).",
        "",
        "## Published editions",
        "",
        "Title | DOI | Edition | Terms",
        "--- | --- | --- | ---",
        *sorted(numbered),
        "",
    ]
    if changed:
        lines += ["## Earlier editions", "", "These records differ from the current shelf.", ""]
        lines += ["- " + n for n in sorted(changed)] + [""]
    lines += [
        f"## {waiting_label} ({len(waiting)})",
        "",
        "Title | Next check",
        "--- | ---",
        *sorted(waiting),
        "",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    (HERE / "STATUS.md").write_text(report())
