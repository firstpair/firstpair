"""Stage and test the TeX upload from its published source commit. Never submits."""

import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT.parent / "arnold"
COMMIT = "f86aaa8eff24593025ba8e08f94a12205b430781"
OUT = ROOT / ".tools/arxiv"
NAME = "arnold-meanders"
PUBLISHED = ROOT / (".tools/zenodo/" + NAME + ".pdf")


def run(*args, cwd=None):
    return subprocess.check_output(args, cwd=cwd)


def text(path):
    return run("pdftotext", "-layout", path, "-").split()


def prepare():
    archive = run(
        "git", "-C", SRC, "archive", "--format=tar.gz", COMMIT + ":paper", "meanders.tex", "figs/*.tex"
    )
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        subprocess.run(["tar", "xzf", "-"], input=archive, cwd=tmp, check=True)
        items = [p for p in tmp.rglob("*") if p.is_file()]
        if len(items) != 13 or any(p.suffix != ".tex" or p.is_symlink() for p in items):
            raise ValueError("Review the source set")
        doc = (tmp / "meanders.tex").read_text()
        for _ in range(2):
            run(
                "pdflatex",
                "-no-shell-escape",
                "-interaction=nonstopmode",
                "-halt-on-error",
                "meanders.tex",
                cwd=tmp,
            )
        log = (tmp / "meanders.log").read_text(errors="replace")
        if re.search(
            "undefined references|undefined citations|Missing character:|Rerun to get",
            log,
            re.IGNORECASE,
        ):
            raise ValueError("Check the TeX compilation")
        if text(tmp / "meanders.pdf") != text(PUBLISHED):
            raise ValueError("Text differs from the First Pair edition")
        abstract = doc.split(r"\begin{abstract}")[1].split(r"\end{abstract}")[0]
        abstract = re.sub(r"\\(?:emph|url)\{([^}]+)\}", r"\1", abstract)
        abstract = " ".join(abstract.replace("~", " ").replace("{,}", ",").split())
        title = doc.split(r"\title{")[1].split("}")[0]
        author = doc.split(r"\author{")[1].split("}")[0]
        if len(abstract) > 1920:
            raise ValueError("Check abstract length")
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / (NAME + ".tar.gz")).write_bytes(archive)
        (OUT / (NAME + ".txt")).write_text(
            f"{title}\n{author}\n\n{abstract}\n\nSuggested primary category  math.CO\n"
            "Comments  14 pages. Related First Pair edition https://doi.org/10.5281/zenodo.25697821\n"
        )
        print(
            f"{len(items)} sources, {len(abstract)} abstract characters, two passes, PDF text matches"
        )


if __name__ == "__main__":
    prepare()
