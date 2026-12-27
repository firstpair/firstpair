# First Pair papers for arXiv

This is a local preparation workflow. Nothing here submits, posts, or grants a license. The books live on the First Pair shelf and the archived editions have [Zenodo identifiers](../zenodo/STATUS.md). A manuscript deposited on arXiv would have a separate identifier.

## Suggested order for author review

| Paper | Proposed primary field | File to review | Question for the author |
| --- | --- | --- | --- |
| [Counting Arnold’s Meanders with Verified Algorithms](https://firstpair.org/books/arnold-meanders/) | math.CO | `arnold-meanders.tar.gz` | Check the novelty claim against the current sequence and papers. Preserve the distinction between kernel checks and the larger native runs. |
| [The Dual Geometry of People and News](https://firstpair.org/books/anthropology/) | cs.SI | `anthropology.pdf`, 19 pages | Check the snapshot dates, data provenance and the limits of the identity matches. |
| [Eigen Times](https://firstpair.org/books/eigentimes/) | cs.IR | `eigentimes.pdf`, 24 pages | Confirm that the corpus, temporal split and evaluation can be reproduced. |
| [Getting Out of the Way](https://firstpair.org/books/lakecat-engine-truth/) | cs.DB | `lakecat-engine-truth.pdf`, 32 pages | Check the engine versions, benchmark scope and limits of the governance claims. |
| [Personalized Learning from Working Systems](https://firstpair.org/books/personalized-computational-pedagogy/) | Decide after scope review | `personalized-computational-pedagogy.pdf`, 27 pages | Is the research contribution a computing method? The retrospective case alone cannot establish learning outcomes. The file follows the PDF edition. |

The first four fields are suggestions from the [category taxonomy](https://arxiv.org/category_taxonomy). Start with the combinatorics paper. Its mathematical question, algorithms, evidence and references stand on their own. Keep *Continuous Proving* on the white paper track until there is a self-contained study with methods, results and limitations. Resolve attribution for *Rosetta* and *Verification over Ontology* in the source editions before considering them.

## Reproduce the local packages

Run from the First Pair repository. The scripts need Poppler, Python, uv, Git, tar, a TeX installation with amsart and TikZ, and the adjacent `../arnold` clone. The first command verifies the released bytes and fills the local cache. No account token is required.

```sh
python3 publishing/zenodo/deposit.py plan arnold-meanders anthropology eigentimes lakecat-engine-truth personalized-computational-pedagogy
python3 publishing/arxiv/meanders.py
uv run --python 3.12 publishing/arxiv/papers.py
```

Find the results in `.tools/arxiv/`. The [TeX package](https://info.arxiv.org/help/submit_tex.html) contains the main file, its inline bibliography and twelve TikZ inputs at the archived source revision. The check extracts into a clean directory, runs pdfLaTeX twice with shell escape disabled and compares extracted text with First Pair. The adjacent text file contains form metadata and stays outside the upload.

The four [non-TeX PDF](https://info.arxiv.org/help/submit_pdf.html) candidates were built with Typst. The two illustrated cover editions retain a second copy of the manuscript page tree, which their internal navigation uses. The staging script verifies every stream against the visible body and restores that tree for the local copy. It checks all four manuscripts for matching page text and rendering, embedded outline fonts, working named destinations, encryption and JavaScript. Any change belongs in the owning source repository.

## Submission by the author

1. Check for a prior arXiv identifier, obtain all authors’ consent and review the content against [arXiv’s scope](https://info.arxiv.org/help/policies/content-types.html). Confirm authorship, references, permissions, tool disclosures and any journal terms. The preparation checks cover file integrity only.
2. Sign in at [arXiv](https://arxiv.org/submit), associate the institutional address, choose the primary subject and follow the [endorsement instructions](https://info.arxiv.org/help/endorsement.html) if prompted.
3. Review [arXiv’s license choices](https://info.arxiv.org/help/license/index.html) separately for each work. For a copyright-only original, consider arXiv’s perpetual non-exclusive distribution license. For Eigen Times and Personalized Learning, check the existing CC BY 4.0 grant. The author makes the license choice.
4. Follow the [submission guide](https://info.arxiv.org/help/submit/index.html). Upload one source archive for the TeX paper or one manuscript PDF for a non-TeX paper. Enter title, authors and abstract from the manuscript. If useful, identify the related Zenodo edition in Comments. Leave any journal reference empty unless a journal publication exists.
5. Read the generated preview, including equations, figures, references and links. Complete the author declarations and submit only after review. After announcement, add the assigned arXiv URL to the paper page, CR4 bibliography and Zenodo related identifiers. Use the existing arXiv entry for later revisions.
