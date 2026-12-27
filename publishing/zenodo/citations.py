"""Export a bibliography and comma-separated edition list for local use."""

import csv
import re

from deposit import CACHE, HERE, INDEX, creators_for, read, require, terms_for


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
            require(
                all(entry[k] == row[k] for k in ("version", "pdf", "epub")), "Mismatched edition"
            )
            names = [c["person_or_org"] for c in creators_for(row)]
            authors = " and ".join(
                "{" + n["name"] + "}"
                if n["type"] == "organizational"
                else n["family_name"] + ", " + n["given_name"]
                for n in names
            )
            display = " and ".join(
                n["name"]
                if n["type"] == "organizational"
                else n["given_name"] + " " + n["family_name"]
                for n in names
            )
            doi = entry["doi"]
            url = "https://doi.org/" + doi
            title = row["title"]
            version = row["version"]
            edition = f"Edition {version}"
            if row["epubVersion"] != version:
                edition = f"PDF {version}, EPUB {row['epubVersion']}"
            if row.get("correction"):
                edition += " with authorship correction"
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
            bib.write(
                ",\n".join(f"  {key} = {{{escape_tex(value)}}}" for key, value in fields.items())
            )
            bib.write("\n}\n\n")
            terms = terms_for(row)
            writer.writerow(
                [
                    title,
                    display,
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
