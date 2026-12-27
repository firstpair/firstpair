"""Archive reviewed, immutable First Pair editions. No writes to Zenodo unless requested."""

import argparse
import fcntl
import hashlib
import io
import json
import re
import subprocess
import time
import zipfile
from datetime import date
from html import escape
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / ".tools/zenodo"
INDEX = ROOT / "src/generated/zenodo.json"
BASE = "https://zenodo.org/api"
AGENT = "FirstPairPress/1.0 (https://firstpair.org/)"
FORMATS = ("pdf", "epub")


def read(path):
    return json.loads(path.read_text())


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n")
    tmp.replace(path)


def require(condition, message):
    if not condition:
        raise ValueError(message)


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def http(url, method="GET", payload=None, auth=False, binary=False):
    headers = {"User-Agent": AGENT, "Accept": "*/*" if binary else "application/json"}
    if url.startswith(BASE + "/records") and "/files" not in url:
        headers["Accept"] = "application/vnd.inveniordm.v1+json"
    if auth:
        require(url.startswith(BASE + "/"), "Unexpected Zenodo host")
        token = Path.home() / ".zenodo"
        require(
            token.is_file() and not token.stat().st_mode & 0o077,
            "Use a private ~/.zenodo file (mode 600)",
        )
        value = token.read_text().strip()
        require(value.isascii() and value.isalnum(), "Check token file format")
        headers["Authorization"] = "Bearer " + value
    if payload is not None:
        if isinstance(payload, bytes):
            headers["Content-Type"] = "application/octet-stream"
        else:
            headers["Content-Type"] = "application/json"
            payload = json.dumps(payload).encode()
    for attempt in range(4):
        req = Request(url, data=payload, headers=headers, method=method)
        try:
            with build_opener(Direct()).open(
                req, timeout=600 if method == "PUT" else 100
            ) as response:
                data = response.read()
            return data if binary else json.loads(data) if data else {}
        except HTTPError as e:
            if method == "GET" and attempt < 3 and e.code in (429, 500, 502, 503, 504):
                time.sleep(min(90, max(3, int(e.headers.get("Retry-After", 5)))))
                continue
            reason = e.read(1800).decode(errors="replace")
            if auth:
                reason = reason.replace(value, "[redacted]")
            raise RuntimeError(f"{method} {url} returned {e.code}: {reason[:550]}") from None


def api(route, method="GET", data=None):
    return http(BASE + route, method, data, auth=True)


def creators_for(row):
    creators = row.get("creators")
    if creators is None:
        creators = [["Alexy", "Khrabrov"]]
        if row.get("coauthor"):
            creators.append(row["coauthor"])
    require(creators, "Missing responsible creator")
    result = []
    for creator in creators:
        if isinstance(creator, str):
            identity = {"type": "organizational", "name": creator}
        else:
            given, family = creator
            identity = {"type": "personal", "given_name": given, "family_name": family}
        result.append({"person_or_org": identity})
    if row.get("affiliation"):
        result[0]["affiliations"] = [{"name": row["affiliation"]}]
    return result


def terms_for(row):
    if row.get("rightsStatement"):
        return row["license"]
    return {"copyright": "All rights reserved", "dual": "MIT or Apache 2.0"}.get(
        row["license"], row["license"].upper()
    )


def metadata(book, row):
    creators = creators_for(row)
    if "creators" in row:
        require(
            "catalogAuthor" in row and row["catalogAuthor"] == book.get("author"),
            "Review the changed catalog byline",
        )
    else:
        label = " and ".join(
            c["person_or_org"]["given_name"] + " " + c["person_or_org"]["family_name"]
            for c in creators
        )
        require(
            not book.get("author") or book["author"] == label, "Review the changed catalog byline"
        )
    if row.get("correction"):
        require(
            row["creators"] == [["Alexy", "Khrabrov"]]
            and row.get("disclosure")
            and row.get("assistance"),
            "Check approved authorship correction and tool disclosure",
        )
    require(re.fullmatch(r"[a-z0-9][a-z0-9-]*", book["slug"]), "Check catalog slug")
    for stamp in ("version", "epubVersion"):
        require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]+", row[stamp]), "Check edition stamp")
    if row.get("rightsStatement"):
        rights = [{"title": {"en": row["license"]}, "description": {"en": row["rightsStatement"]}}]
    elif row["license"] == "copyright":
        rights = [
            {
                "title": {"en": "In copyright — all rights reserved"},
                "description": {
                    "en": "The files are publicly available for reading and download. Other uses require permission unless allowed by law or a separate license. Third-party materials and separately licensed code retain their respective terms."
                },
            }
        ]
    elif row["license"] == "dual":
        rights = [
            {
                "title": {"en": "MIT OR Apache-2.0"},
                "description": {
                    "en": "Available under either the MIT License or the Apache License, Version 2.0, at your option."
                },
            }
        ]
    else:
        rights = [{"id": row["license"]}]
    slug = book["slug"]
    desc = row.get("description") or book["description"]
    if row.get("correction"):
        desc += " " + row["correction"]
    if row.get("disclosure"):
        desc += " " + row["disclosure"]
    if row["version"] != row["epubVersion"]:
        desc += f" PDF edition {row['version']}. EPUB edition {row['epubVersion']}."
    return {
        "access": {"record": "public", "files": "public"},
        "files": {"enabled": True},
        "metadata": {
            "title": row["title"],
            "publication_date": row["date"],
            "creators": creators,
            "publisher": "First Pair Press",
            "resource_type": {
                "id": "lesson" if row["type"] == "lesson" else "publication-" + row["type"]
            },
            "version": row["version"],
            "description": "<p>" + escape(desc, quote=False) + "</p>",
            "languages": [{"id": code} for code in row.get("languages", ["eng"])],
            "rights": rights,
            "subjects": [
                {"subject": t}
                for t in book["tags"]
                if t.lower() not in ("finished", "scholarly-article", "tutorial", "books", "full")
            ][:10],
            "related_identifiers": [
                {
                    "identifier": f"https://firstpair.org/books/{slug}/",
                    "scheme": "url",
                    "relation_type": {"id": "isdocumentedby"},
                },
                *(
                    [
                        {
                            "identifier": row["supplements"],
                            "scheme": "doi",
                            "relation_type": {"id": "issupplementto"},
                        }
                    ]
                    if row.get("supplements")
                    else []
                ),
            ],
        },
    }


def files(book, row, manifest):
    slug = book["slug"]
    require(
        slug in manifest and not manifest[slug]["dryRun"], "Only public releases can be archived"
    )
    require(
        not any("preview" in book[fmt].rsplit("/", 1)[-1].lower() for fmt in FORMATS),
        "A preview cannot be archived as a full edition",
    )
    require(
        book["title"] == row["title"] and date.fromisoformat(row["date"]) <= date.today(),
        "Check title/date",
    )
    for fmt in FORMATS:
        unit = manifest[slug]["units"][fmt]
        require(
            unit["sha256"] == row[fmt] and unit["url"] == book[fmt],
            f"{slug}: edition changed. Review a new version.",
        )
        require(
            re.fullmatch(
                r"https://[a-z0-9]+\.public\.blob\.vercel-storage\.com/books/[\w./-]+", unit["url"]
            ),
            "Unexpected asset URL",
        )
        p = CACHE / (slug + "." + fmt)
        if not p.exists():
            require(not p.is_symlink(), "Missing local release")
            data = http(unit["url"], binary=True)
            require(hashlib.sha256(data).hexdigest() == row[fmt], "Wrong download")
            p.write_bytes(data)
        data = p.read_bytes()
        require(
            len(data) == unit["size"] and hashlib.sha256(data).hexdigest() == row[fmt],
            f"{slug}: corrupt {fmt}",
        )
        if fmt == "pdf":
            require(data.startswith(b"%PDF-") and b"%%EOF" in data[-2048:], "Invalid PDF")
            check = subprocess.run(
                ["pdftotext", "-raw", "-", "/dev/null"],
                input=data,
                capture_output=True,
                check=False,
            )
            require(check.returncode == 0 and b"Syntax Error" not in check.stderr, "Unreadable PDF")
        else:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                require(
                    z.read("mimetype") == b"application/epub+zip" and z.testzip() is None,
                    "Invalid EPUB",
                )
        yield f"{slug}-{row['version' if fmt == 'pdf' else 'epubVersion']}.{fmt}", data

    if row.get("correction"):
        yield f"{slug}-authorship-correction.txt", correction(slug, row)


def correction(slug, row):
    lines = [
        "First Pair Press",
        row["title"],
        "Edition " + row["version"],
        "",
        "Authorship correction",
        "",
        "Author  Alexy Khrabrov",
        "",
        row["correction"],
        "",
        "Acknowledgments",
        "",
        row["disclosure"],
        "",
        "Source edition  https://firstpair.org/books/" + slug + "/",
        "PDF SHA-256  " + row["pdf"],
        "EPUB SHA-256  " + row["epub"],
        "",
    ]
    return "\n".join(lines).encode("utf-8")


def verify_meta(record, plan):
    require(not record.get("errors"), str(record.get("errors")))
    m, target = record["metadata"], plan["metadata"]
    for k in ("title", "publisher", "version", "publication_date"):
        require(m.get(k) == target[k], f"Mismatch for {k}")
    # Zenodo converts curly apostrophes to ASCII in descriptions.
    require(
        m.get("description", "").replace("’", "'") == target["description"].replace("’", "'"),
        "Check description, attribution and disclosures",
    )

    def related(md):
        return {
            (r["scheme"], r["identifier"], r["relation_type"]["id"])
            for r in md.get("related_identifiers", [])
        }

    require(related(m) == related(target), "Related publications changed")
    for k in ("files", "record"):
        require(record["access"][k] == "public", "Unexpected access")
    require(m["resource_type"]["id"] == target["resource_type"]["id"], "Wrong resource type")
    require(len(m["creators"]) == len(target["creators"]), "Unexpected creators")
    for c, t in zip(m["creators"], target["creators"]):
        require(
            all(c["person_or_org"].get(k) == v for k, v in t["person_or_org"].items()),
            "Creator changed",
        )
        if t.get("affiliations"):
            require(
                [a["name"] for a in c.get("affiliations", [])]
                == [a["name"] for a in t["affiliations"]],
                "Affiliation changed",
            )
    require(
        {a["id"] for a in m.get("languages", [])} == {a["id"] for a in target["languages"]},
        "Languages changed",
    )
    require(len(m["rights"]) == 1, "Unexpected rights")
    for k, v in target["rights"][0].items():
        require(m["rights"][0].get(k) == v, f"License changed: {k}")


def verify_bytes(remote, local, public=False):
    require(set(remote) == set(local), "Files differ from the reviewed edition")
    for name, data in local.items():
        f = remote[name]
        require(
            f["size"] == len(data)
            and f["checksum"] == "md5:" + hashlib.md5(data).hexdigest()
            and (
                f.get("access", {}).get("hidden") is False if public else f["status"] == "completed"
            ),
            "Zenodo file check failed: " + name,
        )


def transfer(path, name, data):
    # Only retry the byte transfer. Creating and publishing records are never retried here.
    for attempt in range(3):
        try:
            api(f"{path}/{name}/content", "PUT", data)
        except (TimeoutError, RuntimeError) as error:
            if attempt == 2 or (
                isinstance(error, RuntimeError)
                and not re.search("returned (502|503|504):", str(error))
            ):
                raise
            print(name, "upload timed out, checking draft before retry", flush=True)
            time.sleep(15 * (attempt + 1))
            remote = {e["key"]: e for e in api(path)["entries"]}.get(name)
            if remote and remote["status"] == "completed":
                verify_bytes({name: remote}, {name: data})
                return
            if remote:
                # Release only the empty slot for this failed PUT in our own draft.
                require(
                    remote["status"] == "pending"
                    and not remote.get("size")
                    and not remote.get("checksum"),
                    "Review partial upload",
                )
                api(f"{path}/{name}", "DELETE")
            api(path, "POST", [{"key": name}])
            continue
        try:
            api(f"{path}/{name}/commit", "POST")
        except (TimeoutError, RuntimeError) as error:
            if isinstance(error, RuntimeError) and not re.search(
                "returned (500|502|503|504):", str(error)
            ):
                raise
            # Zenodo can finish a commit even though the gateway stopped waiting.
            # Inspect the result without issuing another commit or transfer.
            time.sleep(10)
            remote = {e["key"]: e for e in api(path)["entries"]}.get(name)
            require(remote and remote["status"] == "completed", "Check interrupted file commit")
            verify_bytes({name: remote}, {name: data})
        return


def upload(slug, recid, local):
    path = f"/records/{recid}/draft/files"
    current = {e["key"]: e for e in api(path)["entries"]}
    require(set(current).issubset(local), "Unexpected file in draft")
    missing = [{"key": name} for name in local if name not in current]
    if missing:
        api(path, "POST", missing)
    for name, data in local.items():
        if current.get(name, {}).get("status") == "completed":
            verify_bytes({name: current[name]}, {name: data})
            continue
        require(
            current.get(name, {}).get("status", "pending") == "pending", "Review partial upload"
        )
        print(slug, "uploading", name, flush=True)
        transfer(path, name, data)
    verify_bytes({e["key"]: e for e in api(path)["entries"]}, local)
    print(slug, len(local), "uploaded files verified", flush=True)


def normalized(s):
    return "".join(c for c in s.casefold() if c.isalnum())


def check_duplicate(row):
    title = row["title"]
    q = 'metadata.title:"' + title.replace('"', "") + '"'
    results = api("/records?" + urlencode({"q": q, "size": 100}))["hits"]
    require(results["total"] <= len(results["hits"]), "Narrow duplicate search")
    for r in results["hits"]:
        if normalized(r["metadata"]["title"]) == normalized(title):
            # Some titles also name unrelated museum objects. Require a specific
            # reviewed record, type and creator to exclude one from the check.
            creator = row.get("unrelatedRecords", {}).get(str(r["id"]))
            if (
                creator
                and r["metadata"]["resource_type"]["id"] == "dataset"
                and [c["person_or_org"].get("name") for c in r["metadata"]["creators"]] == [creator]
            ):
                continue
            raise ValueError(f"Existing Zenodo title. Review record {r['id']}")


def archive(book, row, manifest, mode):
    slug = book["slug"]
    ledger = read(INDEX) if INDEX.exists() else {}
    if slug in ledger:
        require(
            all(row[k] == ledger[slug][k] for k in FORMATS),
            "New release needs a version, not another work DOI",
        )
        if mode in ("draft", "publish"):
            print(slug, "already archived", ledger[slug]["doi"], flush=True)
            return
    plan = metadata(book, row)
    local = dict(files(book, row, manifest))
    save(CACHE / (slug + ".metadata.json"), plan)
    if mode == "plan":
        print(slug, row["version"], row["license"], "checked", flush=True)
        return
    state = CACHE / (slug + ".state.json")
    if slug in ledger:
        rid = ledger[slug]["record"]
    elif state.exists():
        rid = read(state)["id"]
    else:
        require(mode != "verify", "No record for " + slug)
        check_duplicate(row)
        drafts = api(
            "/deposit/depositions?" + urlencode({"q": 'title:"' + row["title"] + '"', "size": 100})
        )
        require(
            not any(normalized(d.get("title", "")) == normalized(row["title"]) for d in drafts),
            "Existing deposit. Reconcile before retry.",
        )
        record = api("/records", "POST", plan)
        rid = str(record["id"])
        save(state, {"id": rid})
        print(slug, "draft", rid, flush=True)
    require(re.fullmatch(r"[1-9][0-9]+", str(rid)), "Invalid record ID")
    if slug not in ledger and mode != "verify" and not read(state).get("published"):
        path = f"/records/{rid}/draft"
        draft = api(path)
        verify_meta(draft, plan)
        upload(slug, rid, local)
        verify_meta(api(path), plan)
        if mode == "draft":
            return
        require(mode == "publish", "Use publish to publish")
        res = api(path + "/actions/publish", "POST")
        require(str(res["id"]) == str(rid), "Record ID changed")
        save(state, {"id": rid, "published": True})
        print(slug, "published", rid, flush=True)
    public = http(f"{BASE}/records/{rid}")
    require(
        public.get("is_published") and str(public["id"]) == str(rid), "Publication not confirmed"
    )
    verify_meta(public, plan)
    verify_bytes(public["files"]["entries"], local, public=True)
    doi = public["pids"]["doi"]["identifier"]
    require(doi == f"10.5281/zenodo.{rid}", "Unexpected identifier")
    ledger[slug] = {
        "doi": doi,
        "record": str(rid),
        **({"assistance": row["assistance"]} if row.get("correction") else {}),
        "version": row["version"],
        **({"epubVersion": row["epubVersion"]} if row["epubVersion"] != row["version"] else {}),
        "pdf": row["pdf"],
        "epub": row["epub"],
    }
    save(INDEX, ledger)
    print(slug, "verified", doi, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["plan", "draft", "publish", "verify"])
    parser.add_argument(
        "slugs", nargs="+", help="Explicit slugs, or reviewed for all reviewed titles"
    )
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    with (CACHE / "lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        rows = read(HERE / "review.json")["editions"]
        bs = {b["slug"]: b for b in read(ROOT / "public/catalog.json")["books"]}
        manifest = read(ROOT / "book-uploads/blob-manifest.json")["books"]
        keys = list(rows) if args.slugs == ["reviewed"] else args.slugs
        require(all(s in rows for s in keys), "Unreviewed work")
        for slug in keys:
            archive(bs[slug], rows[slug], manifest, args.mode)


if __name__ == "__main__":
    main()
