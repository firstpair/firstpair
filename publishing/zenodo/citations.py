"""Export a bibliography and comma-separated edition list for local use."""

import csv
import re

from deposit import CACHE, HERE, INDEX, read, require


def escape_tex(value):
    return re.sub(r"([%#&_$])", r"\\\1", value)


def citations():
    ledger = read(INDEX)
    rows = read(HERE / "review.json")["editions"]
    CACHE.mkdir(parents=True, exist_ok=True)
    with (
        (CACHE / "FirstPair.bib").open("w") as bib,
        (CACHE / "FirstPair.csv").open("w", newline="") as out,
    ):
        writer = csv.writer(out)
        writer.writerow(
            [
                "Title",
                "Authors",
                "Publication date",
                "Type",
                "PDF edition",
                "EPUB edition",
                "Terms",
                "DOI",
                "Resolver",
                "First Pair",
            ]
        )
        for slug in sorted(ledger):
            entry, row = ledger[slug], rows[slug]
            require(all(entry[k] == row[k] for k in ("version", "pdf", "epub")), "Mismatched edition")
            names = [("Alexy", "Khrabrov")]
            if row.get("coauthor"):
                names.append(row["coauthor"])
            authors = " and ".join(f"{family}, {given}" for given, family in names)
            doi = entry["doi"]
            url = "https://doi.org/" + doi
            title = row["title"]
            version = row["version"]
            edition = f"Edition {version}"
            if row["epubVersion"] != version:
                edition = f"PDF {version}, EPUB {row['epubVersion']}"
            kind = "book" if row["type"] == "book" else "misc"
            imprint = "publisher" if kind == "book" else "howpublished"
            fields = {
                "author": authors,
                "title": "{" + title + "}",
                imprint: "First Pair Press",
                "year": row["date"][:4],
                "note": edition,
                "doi": doi,
                "url": url,
            }
            bib.write("@" + kind + "{firstpair-" + slug + ",\n")
            bib.write(",\n".join(f"  {key} = {{{escape_tex(value)}}}" for key, value in fields.items()))
            bib.write("\n}\n\n")
            terms = {"copyright": "All rights reserved", "dual": "MIT or Apache 2.0"}.get(
                row["license"], row["license"].upper()
            )
            writer.writerow(
                [
                    title,
                    " and ".join(" ".join(n) for n in names),
                    row["date"],
                    row["type"],
                    version,
                    row["epubVersion"],
                    terms,
                    doi,
                    url,
                    f"https://firstpair.org/books/{slug}/",
                ]
            )


if __name__ == "__main__":
    citations()
