"""Regression tests for source renderers that already write the final metadata."""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from pypdf import PdfReader, PdfWriter
from pypdf.annotations import Link

SCRIPT = Path(__file__).resolve().parents[1] / "python/set_pdf_metadata.py"


class SetPdfMetadata(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "reference.pdf"
        writer = PdfWriter()
        writer.add_blank_page(width=256, height=256)
        writer.add_outline_item("Opening", 0)
        writer.add_annotation(0, Link(rect=(5, 10, 95, 20), url="https://firstpair.press/"))
        writer.add_metadata({"/Title": "Index", "/Author": "Compiler", "/Subject": "Names"})
        writer.write(self.path)
        # Rewriting the file would lose this legal trailing comment.
        with self.path.open("ab") as handle:
            handle.write(b"\n% source-renderer\n")

    def apply(self, *options):
        subprocess.run([sys.executable, str(SCRIPT), str(self.path), *options], check=True)

    def test_matching_metadata_is_byte_stable(self):
        before = self.path.read_bytes()
        self.apply("--title", "Index", "--author", "Compiler")
        self.assertEqual(before, self.path.read_bytes())
        self.apply("--title", "Index")
        self.assertEqual(before, self.path.read_bytes())

    def test_update_preserves_other_fields_and_links(self):
        self.apply("--title", "Concordance")
        pdf = PdfReader(self.path)
        self.assertEqual(pdf.metadata.title, "Concordance")
        self.assertEqual(pdf.metadata.author, "Compiler")
        self.apply("--title", "Concordance", "--author", "Editor")
        pdf = PdfReader(self.path)
        self.assertEqual(pdf.metadata.author, "Editor")
        self.assertEqual(pdf.metadata.subject, "Names")
        self.assertEqual(pdf.outline[0].title, "Opening")
        self.assertEqual(pdf.pages[0].annotations[0].get_object()["/A"]["/URI"], "https://firstpair.press/")


if __name__ == "__main__":
    unittest.main()
