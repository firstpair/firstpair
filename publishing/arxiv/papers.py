# /// script
# requires-python = ">=3.11"
# dependencies = ["pypdf==7.4.2"]
# ///
"""Produce local review copies of the non-TeX papers. Keep the public originals intact."""

import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".tools/arxiv"
# Number of pages in the public PDF and number of publisher cover sheets to remove.
PAPERS = {
    "anthropology": (19, 0),
    "eigentimes": (25, 1),
    "lakecat-engine-truth": (33, 1),
    "personalized-computational-pedagogy": (27, 0),
}


def capture(*args):
    return subprocess.check_output(args)


def check_pages(path, start=1):
    text = capture("pdftotext", "-layout", "-f", str(start), path, "-")
    if b"Alexy Khrabrov" not in text.split(b"\f")[0] or b"Abstract" not in text:
        raise ValueError("Check title page and abstract")
    # Render all content pages and compare their decoded pixels against the release.
    return text, hashlib.sha256(
        capture("pdftoppm", "-scale-to", "640", "-f", str(start), path)
    ).digest()


def stage(slug, pages, covers, pin):
    src = ROOT / f".tools/zenodo/{slug}.pdf"
    if hashlib.sha256(src.read_bytes()).hexdigest() != pin:
        raise ValueError("Source PDF differs from the reviewed edition")
    original = PdfReader(src)
    if len(original.pages) != pages:
        raise ValueError("Check page count")
    with tempfile.TemporaryDirectory() as temp:
        dest = Path(temp) / (slug + ".pdf")
        if covers:
            if original.pages[0].extract_text().strip():
                raise ValueError("Check cover before removing it")
            # These two cover builds retained the original manuscript page tree
            # as the target of their contents links. Restore it only after matching
            # every content stream against the corresponding visible page.
            dest_page = next(iter(original.named_destinations.values()))["/Page"]
            body = dest_page["/Parent"]
            visible = original.pages[covers:]
            if len(body["/Kids"]) != len(visible) or any(
                a.get_object()["/Contents"].get_data() != b["/Contents"].get_data()
                for a, b in zip(body["/Kids"], visible)
            ):
                raise ValueError("Check manuscript page tree")
            original.root_object[NameObject("/Pages")] = body.indirect_reference
            writer = PdfWriter(clone_from=original)
            writer.write(dest)
        else:
            dest.write_bytes(src.read_bytes())
        if check_pages(src, covers + 1) != check_pages(dest):
            raise ValueError("Text or rendering changed")
        report = capture("pdfinfo", dest).decode()
        for name in ["JavaScript", "Encrypted"]:
            if not re.search(rf"^{name}:\s+no\s*$", report, re.MULTILINE):
                raise ValueError(f"Check {name}")
        fonts = capture("pdffonts", dest).decode().splitlines()[2:]
        if not fonts or any("Type 3" in f or f.split()[-5] != "yes" for f in fonts):
            raise ValueError("Check embedded fonts")
        checked = PdfReader(dest)
        if len(checked.pages) != pages - covers:
            raise ValueError("Check manuscript page count")
        for name, destination in checked.named_destinations.items():
            if checked.get_destination_page_number(destination) not in range(pages - covers):
                raise ValueError(f"Check named destination {name}")
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / dest.name).write_bytes(dest.read_bytes())
        print(slug, pages - covers, "pages with matching text and rendering", flush=True)


if __name__ == "__main__":
    rows = json.loads((ROOT / "publishing/zenodo/review.json").read_text())["editions"]
    for slug, (pages, covers) in PAPERS.items():
        stage(slug, pages, covers, rows[slug]["pdf"])
