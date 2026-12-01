# arXiv v1 Submission Sheet (Copy-Paste Ready)

Upload **`paper/arxiv_submission.zip`** directly at <https://arxiv.org/submit>.  
The archive has been dry-run compiled in an isolated directory (without `.bib`) with **TeX Live 2026 (`pdfTeX`)** yielding **zero errors and zero warnings**.

---

## Exact arXiv Metadata Fields

* **Title:**
  `Genetic, Geographic, and Cultural Differentiation Across European and European-Derived Populations: A Meta-Analysis`

* **Authors:**
  `Bryce Waddell` (ORCID: `0009-0009-4355-7056`; Email: `brycewaddell@gmail.com`)

* **Primary Category:**
  `econ.GN` (Economics — General Economics)

* **Cross-List Categories:**
  `stat.AP` (Statistics — Applications), `q-bio.PE` (Quantitative Biology — Populations and Evolution)

* **JEL Classes:**
  `Z10, Z12, N30, C38`

* **Abstract** *(146 words / 1,218 characters — safely within arXiv's 1,920-character limit and the 150-word guideline; plain LaTeX math compatible with arXiv MathJax)*:
  ```text
  Do European and European-derived populations form statistically distinguishable groupings across inherited and learned traits, and which dimensions drive them? We analyze 53 units (1,378 pairs) spanning Europe, the overseas Anglosphere, Israel, and the Ashkenazi diaspora, plus five circum-Mediterranean outer-rim neighbours. Each unit is scored on 14 facets combining autosomal F_ST (AADR v66.p1), biogeography, 11 institutional and cultural facets, and pre-industrial ancestral marriage and residence norms from the D-PLACE Ethnographic Atlas. Redundancy-discounted Gower distances and 300-draw bootstrap consensus clustering recover a significant (p=0.001 vs. 1,000-draw permutation null) Latin/Roman West (n=38) versus Byzantine East (n=13) split, with Israel and the Ashkenazi diaspora as outliers (average silhouette = 0.300, cophenetic r=0.848, zero unresolved units). Removing four church-linked facets collapses the split (ARI=0.457). Within homeland Europe, controlling for log geographic distance eliminates genetic-cultural correlation (partial Mantel r=0.094, p=0.136; dyadic p=0.411). The modest silhouette reflects substantial clinal overlap alongside durable institutional boundaries.
  ```

* **Comments:**
  `41 pages, 7 figures, 7 main tables + Appendix Table A1. Standalone zero-dependency replication package, D-PLACE Ethnographic Atlas v3.3 archive, and Udvardy/WWF ecoregion audit available at https://github.com/Bryce-Waddell/European-Atlas (release v5.0.0-paper) and https://europeanatlas.net.`

* **License Selection on arXiv:**
  Select **arXiv.org perpetual, non-exclusive license to distribute** (compatible with the CC BY-NC 4.0 license of the bundled D-PLACE EA v3.3 tables in the companion repository).

---

## Step-by-Step Upload & Zenodo DOI Workflow

1. **Upload to arXiv:** Sign in at <https://arxiv.org/submit>, select `econ.GN` (cross-list `stat.AP`, `q-bio.PE`), upload `paper/arxiv_submission.zip`, click **Process Files**, confirm the rendered PDF matches `paper/manuscript/main.pdf`, paste the metadata above, and submit.
2. **Optional — Mint a Permanent Zenodo DOI (for arXiv v2):**
   * Visit <https://zenodo.org/> $\to$ connect your GitHub account $\to$ enable `Bryce-Waddell/European-Atlas`.
   * Publish a GitHub Release on tag **`v5.0.0-paper`** (already tagged and pushed!). Zenodo automatically archives the release and mints a permanent DOI (`10.5281/zenodo.XXXXXXX`), which you can add to the arXiv metadata or v2 footnote.
