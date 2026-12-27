"""Local tests only. No production API calls."""

import hashlib
from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch

import deposit as z


class DepositTests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review = z.read(z.HERE / "review.json")
        cls.books = {b["slug"]: b for b in z.read(z.ROOT / "public/catalog.json")["books"]}
        cls.rows = cls.review["editions"]

    def test_review_is_explicit(self):
        self.assertFalse(self.rows.keys() & self.review["held"].keys())
        for slug, entry in z.read(z.INDEX).items():
            row = self.rows[slug]
            self.assertEqual(entry["doi"], "10.5281/zenodo." + entry["record"])
            for key in ("pdf", "epub", "version"):
                self.assertEqual(entry[key], row[key])

    def test_site_cannot_receive_token(self):
        with self.assertRaisesRegex(ValueError, "Unexpected Zenodo host"):
            z.http("https://zenodo.org.example/api/records", auth=True)
        self.assertIsNone(z.Direct().redirect_request(None))

    def test_rights_byline_and_release_dates(self):
        plan = z.metadata(self.books["querygraph"], self.rows["querygraph"])
        self.assertEqual(plan["metadata"]["rights"], [{"id": "mit"}])
        self.assertEqual(
            [c["person_or_org"]["family_name"] for c in plan["metadata"]["creators"]],
            ["Khrabrov", "Tykhonov"],
        )
        changed = deepcopy(plan)
        changed["metadata"]["creators"].pop()
        with self.assertRaisesRegex(ValueError, "creators"):
            z.verify_meta(changed, plan)
        key = "continuous-proving"
        plan = z.metadata(self.books[key], self.rows[key])
        self.assertIn("all rights reserved", plan["metadata"]["rights"][0]["title"]["en"])
        self.assertEqual(plan["access"], {"files": "public", "record": "public"})
        changed = deepcopy(plan)
        changed["metadata"]["rights"] = [{"id": "cc-by-4.0"}]
        with self.assertRaisesRegex(ValueError, "License changed"):
            z.verify_meta(changed, plan)
        for key, row in self.rows.items():
            if row["version"] != row["epubVersion"]:
                desc = z.metadata(self.books[key], row)["metadata"]["description"]
                self.assertIn(row["version"], desc)
                self.assertIn(row["epubVersion"], desc)

    def test_replacement_stops_before_any_upload(self):
        slug = "continuous-proving"
        row = {**self.rows[slug], "epub": "0" * 64}
        with patch.object(z, "api") as api, self.assertRaisesRegex(ValueError, "version"):
            z.archive(self.books[slug], row, {}, "publish")
        api.assert_not_called()

    def test_duplicate_exception_is_specific(self):
        row = self.rows["pinax"]
        match = {
            "id": "20198322",
            "metadata": {
                "title": "Pinax",
                "resource_type": {"id": "dataset"},
                "creators": [{"person_or_org": {"name": "Scan-the-World"}}],
            },
        }
        with patch.object(z, "api", return_value={"hits": {"total": 1, "hits": [match]}}):
            z.check_duplicate(row)
            match["id"] = "1234567"
            with self.assertRaisesRegex(ValueError, "Existing Zenodo title"):
                z.check_duplicate(row)

    def test_checksum_and_public_visibility(self):
        local = {"b": b"ab"}
        remote = {
            "b": {
                "size": 2,
                "checksum": "md5:" + hashlib.md5(b"ab").hexdigest(),
                "access": {"hidden": False},
            }
        }
        z.verify_bytes(remote, local, public=True)
        with self.assertRaises(ValueError):
            z.verify_bytes(remote, {"b": b"ba"}, public=True)
        remote["b"]["access"]["hidden"] = True
        with self.assertRaises(ValueError):
            z.verify_bytes(remote, local, public=True)

    @patch("deposit.time.sleep")
    def test_timeout_does_not_duplicate_completed_upload(self, _):
        completed = {
            "key": "f",
            "status": "completed",
            "size": 2,
            "checksum": "md5:" + hashlib.md5(b"ab").hexdigest(),
        }
        with patch.object(z, "api", side_effect=[TimeoutError(), {"entries": [completed]}]) as api:
            z.transfer("/records/1/draft/files", "f", b"ab")
        self.assertEqual(api.call_count, 2)
        self.assertEqual(api.call_args.args, ("/records/1/draft/files",))

    @patch("deposit.time.sleep")
    def test_only_reset_empty_interrupted_transfer(self, _):
        partial = {"key": "f", "status": "pending", "size": 1}
        with (
            patch.object(z, "api", side_effect=[TimeoutError(), {"entries": [partial]}]) as api,
            self.assertRaisesRegex(ValueError, "partial upload"),
        ):
            z.transfer("/records/1/draft/files", "f", b"ab")
        self.assertEqual(api.call_count, 2)
        partial["size"] = None
        with patch.object(
            z, "api", side_effect=[TimeoutError(), {"entries": [partial]}, {}, {}, {}, {}]
        ) as api:
            z.transfer("/records/1/draft/files", "f", b"ab")
        self.assertEqual(
            [c.args[1] if len(c.args) > 1 else "GET" for c in api.call_args_list],
            ["PUT", "GET", "DELETE", "POST", "PUT", "POST"],
        )

    @patch("deposit.time.sleep")
    def test_check_commit_after_gateway_timeout(self, _):
        completed = {
            "key": "f",
            "status": "completed",
            "size": 2,
            "checksum": "md5:" + hashlib.md5(b"ab").hexdigest(),
        }
        outcomes = [{}, RuntimeError("POST returned 504: timeout"), {"entries": [completed]}]
        with patch.object(z, "api", side_effect=outcomes) as api:
            z.transfer("/records/1/draft/files", "f", b"ab")
        self.assertEqual(api.call_count, 3)
        self.assertEqual(api.call_args.args, ("/records/1/draft/files",))
