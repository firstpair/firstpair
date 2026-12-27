"""Check registered edition identifiers against DataCite and doi.org without a token."""

import sys
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import Request, build_opener

from deposit import AGENT, HERE, INDEX, Direct, http, read, require


def check(slug, entry, row):
    doi = entry["doi"]
    record = entry["record"]
    require(doi == "10.5281/zenodo." + record and record.isdecimal(), "Invalid DOI")
    urls = {f"https://zenodo.org/records/{record}", f"https://zenodo.org/doi/{doi}"}
    for attempt in range(3):
        try:
            meta = http("https://api.datacite.org/dois/" + doi)["data"]["attributes"]
            require(meta["doi"] == doi and meta["state"] == "findable", "Check registration")
            require(meta["titles"][0]["title"] == row["title"], "Check registered title")
            require(meta["version"] == entry["version"], "Check registered version")
            require(meta["url"] in urls, "Check registered URL")
            req = Request("https://doi.org/" + doi, headers={"User-Agent": AGENT})
            try:
                with build_opener(Direct()).open(req, timeout=30):
                    raise ValueError("Expected DOI redirect")
            except HTTPError as e:
                if e.code not in (301, 302, 303, 307, 308):
                    raise
                require(e.headers["Location"] in urls, "Wrong DOI destination")
            return f"{slug} {doi} confirmed"
        except (OSError, RuntimeError, ValueError) as e:
            if attempt == 2:
                return f"{slug} {doi} ERROR {e}"
            time.sleep(4 * (attempt + 1))


def main():
    ledger = read(INDEX)
    rows = read(HERE / "review.json")["editions"]
    keys = sys.argv[1:] or list(ledger)
    require(
        len({record["doi"] for record in ledger.values()}) == len(ledger), "Duplicate DOI in ledger"
    )
    with ThreadPoolExecutor(max_workers=2) as pool:
        failed = 0
        for result in pool.map(lambda s: check(s, ledger[s], rows[s]), keys):
            print(result, flush=True)
            failed += " ERROR " in result
    if failed:
        raise SystemExit(f"{failed} identifiers need review")
    print(f"Confirmed {len(keys)} DOI registrations and redirects")


if __name__ == "__main__":
    main()
