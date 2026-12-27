"""Compare the QuranEnc release and export with the archived English Quran."""

import hashlib
import re
from urllib.request import Request, urlopen

from deposit import AGENT, HERE, INDEX, read, require

PAGE = "https://quranenc.com/en/browse/english_rwwad"
EXPORT = "https://quranenc.com/en/home/d/csv/english_rwwad"


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=60) as response:
        return response.read()


def check(row, page, data):
    source = row["rowwad"]
    require(source["version"] in row["description"], "Check the archived version credit")
    match = re.search(rb'data-ref="hero-ver"[^>]*>\s*V([0-9.]+)\s*<', page)
    require(match, "QuranEnc version unavailable. Check the source page.")
    version = match[1].decode("ascii")
    digest = hashlib.sha256(data).hexdigest()
    require(
        version == source["version"], f"QuranEnc issued version {version}. Review a new edition."
    )
    require(
        digest == source["sha256"],
        f"QuranEnc export changed at version {version}. Compare the source.",
    )
    return version


if __name__ == "__main__":
    row = read(HERE / "review.json")["editions"]["quran-town"]
    entry = read(INDEX).get("quran-town")
    if entry:
        require(
            all(row[key] == entry[key] for key in ("pdf", "epub", "version")), "Check archived pair"
        )
    version = check(row, fetch(PAGE), fetch(EXPORT))
    print(f"Rowwad English {version} and the full CSV match the reviewed edition.")
