# Open Issues & Pre-Submission Checklist (`\todo{verify}` Tracker)

All empirical statistics, distance formulas, robustness tests, Tier-1 bullet-proofing checks, D-PLACE EA and WWF ecoregion audits, JEL codes, and 46 bibliographic references in `paper/manuscript/main.tex` and `paper/manuscript/references.bib` have been programmatically verified. Only **one author-supplied administrative placeholder** remains flagged with `\todo{verify}` in `main.tex`:

| # | Location in `main.tex` | Flagged Item | Action Required Before arXiv Upload |
|---|---|---|---|
| 1 | Title footnote (`\thanks`) | `\todo{verify: Zenodo archival DOI upon deposit}` | Deposit `paper/replication/` on Zenodo (or link a tagged GitHub release via Zenodo) and replace with the minted DOI (e.g., `https://doi.org/10.5281/zenodo.XXXXXXX`), or use the GitHub URL for arXiv v1. |

*(Resolved: Author email `brycewaddell@gmail.com` and ORCID `0009-0009-4355-7056` are inserted and linked in `main.tex`.)*

## Optional Post-Submission Polish Notes
* **Website sync (`index.html`):** Per instructions, `index.html` was left untouched during manuscript development. Once the arXiv preprint is locked, `index.html` can optionally be updated to remove Ibero-America (`CON, BRA, AND`) and add the `ea_mar` D-PLACE facet so the live web atlas mirrors `M3a` identically.
* **Licensing note for Zenodo/arXiv:** D-PLACE Ethnographic Atlas (`D-PLACE/dplace-dataset-ea v3.3`, DOI `10.5281/zenodo.17984267`) is distributed under **CC BY-NC 4.0**. arXiv non-exclusive distribution license is fully compatible; for Zenodo replication archives, either keep CC BY-NC 4.0 for the bundled D-PLACE CSVs or have users fetch `ea_*.csv` from the Zenodo DOI.
* **arXiv submission metadata:**
  * Primary category: `econ.GN` (General Economics)
  * Cross-list: `stat.AP` (Statistics – Applications), `q-bio.PE` (Populations and Evolution)
  * Abstract length: `144` words / `1,195` characters (safely within arXiv's `1,920`-character limit and the `150`-word guideline).
  * Source bundle: `paper/arxiv_submission.zip` (contains flat relative paths: `main.tex`, `main.bbl`, `tables/*.tex`, `figures/*.pdf`).
