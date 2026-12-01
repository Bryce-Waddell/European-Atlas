# Replication Package: Genetic, Geographic, and Cultural Differentiation Across European and European-Derived Populations: A Meta-Analysis

**Author:** Bryce Waddell (Independent Researcher; `brycewaddell@gmail.com`; ORCID: `0009-0009-4355-7056`)  
**Companion Interactive Project:** <https://europeanatlas.net>  
**Replication Archive Format:** AEA Data and Code Availability Template

---

## 1. Overview

This replication package regenerates every empirical statistic, test, table (Tables 1–7 and Appendix Table A1), and vector PDF figure (Figures 1–7) reported in *Genetic, Geographic, and Cultural Differentiation Across European and European-Derived Populations: A Meta-Analysis* using zero-dependency Node.js (`v24.19.0`, standard built-in `fs`/`vm`/`zlib` modules only) and compiles the full PDF manuscript via `pdflatex` + `bibtex`.

---

## 2. Data Availability and Provenance Statements

All data files required for exact replication are bundled directly in `paper/replication/data/` (except raw genomic microdata from AADR, from which pairwise Hudson $F_{\mathrm{ST}}$ was pre-computed and stored in `atlas_53.json` via `research/v5_sources/compute_fst_v5.mjs`).

| Dataset | Source / Citation | Version & Access Date | License / Terms | Local File(s) |
|---|---|---|---|---|
| **Core 53-Unit + 5 Outer-Rim Atlas** | Extracted from `index.html` (`commit ddd969e`), integrating AADR v66.p1 (Mallick et al. 2024), Udvardy/WWF (Olson et al. 2001), ERA5 1991–2020, ASJP v20, Unicode CLDR, COW WRP v1.1, La Porta et al. (2008), Wikidata P149, Schulz et al. (2019), Hajnal (1965), Buringh & van Zanden (2009), Lee & Lee (2016), World Bank WDI, WVS/EVS/ESS, TI CPI 2024, Hofstede (2001), Minkov–Kaasa, Schwartz, WHO, FAO (2013/2022), 2026 holiday statutes | Repo commit `ddd969e`; accessed 2026-12-01 | Open public research data (CC BY / public domain components) | `data/atlas_53.json`, `data/geo_paths.json` |
| **D-PLACE Ethnographic Atlas** | Murdock et al. (1999); Kirby et al. (2016), *PLOS ONE* 11(7):e0158391; D-PLACE GitHub `D-PLACE/dplace-dataset-ea` | Release `v3.3` (2025-12-19), DOI `10.5281/zenodo.17984267`; accessed 2026-12-01 | CC BY-NC 4.0 | `data/ea_societies.csv`, `data/ea_variables.csv`, `data/ea_codes.csv`, `data/ea_data.csv` |
| **Ancestral Characteristics of Modern Populations** | Giuliano & Nunn (2018), *Economic History of Developing Regions* 33(1):1–17 (incorporating Bondarenko et al. 2005 Easternmost Europe extension) | Version `1.1` (Baseline, EE+Siberia, and EE+Siberia+WES Stata `.dta` files); downloaded from UBC repository 2026-12-01 | Open academic research data | `data/gn2018_baseline.json`, `data/gn2018_ee_sib.json`, `data/gn2018_ee_sib_wes.json` |
| **Udvardy / WWF Terrestrial Ecoregions** | Udvardy (1975) IUCN Occasional Paper 18; Olson et al. (2001), *BioScience* 51(11):933–938 | Global 1,674-row `(Realm, Biome, Ecoregion, Country/Territory)` workbook; audited 2026-12-01 | Open biogeographic taxonomy | `data/Udvardy (WWF) Biome Classifications.xlsx` |

---

## 3. Computational Requirements and Software Versions

* **Runtime:** Node.js `v24.19.0` (tested on Windows 11 x64; any Node.js `>= 18` works with **zero `npm` packages required**).
* **LaTeX Compiler:** TinyTeX `v2026.12` (`pdfTeX` + `BibTeX`, standard packages: `geometry`, `setspace`, `lmodern`, `amsmath`, `amssymb`, `booktabs`, `threeparttable`, `graphicx`, `natbib`, `xcolor`, `enumitem`, `hyperref`).
* **Approximate Runtime:** Full replication pipeline (including 300-draw bootstrap consensus across all candidate models, 1,000-draw null permutation test, and 1,000-permutation Mantel/partial Mantel tests) finishes in **~15–20 seconds** on a single CPU core.

---

## 4. Exact Execution Order (End-to-End Replication)

Run all commands from the repository root:

```bash
# Step 1 (Optional — raw files already included in paper/replication/data/):
# Extract 53-unit + 5 outer-rim dataset from index.html and parse Stata/CLDF files
node paper/replication/01_extract_atlas_53.mjs
node paper/replication/02_parse_dplace_gn.mjs

# Step 2: Run full M3a (14-facet) analysis, M1-M4a comparison, 1,000-draw null model,
# 1,000-permutation Mantel & partial Mantel tests, and 58-unit outer-rim test
node paper/replication/run_all.mjs

# Step 2b: Run WWF ecoregion audit & Tier-1 bullet-proofing suite
# (Sovereign-state collapse, Direct-AADR & EuroIBD, two-way clustered dyadic OLS,
# PERMANOVA, PAM k-medoids, Classical PCoA, outlier threshold sweep, WWF/ERA5 gd)
node paper/replication/08_audit_wwf_gd.mjs
node paper/replication/run_bulletproof.mjs

# Step 3: Regenerate all 8 LaTeX tables (Tables 1-7 + Appendix Table A1)
node paper/replication/make_tables.mjs

# Step 4: Regenerate all 6 grayscale-readable vector PDF figures (Figures 1-6)
node paper/replication/make_figures.mjs

# Step 5: Compile LaTeX manuscript and generate .bbl for arXiv
cd paper/manuscript
pdflatex -interaction=nonstopmode main.tex
bibtex main
pdflatex -interaction=nonstopmode main.tex
pdflatex -interaction=nonstopmode main.tex
```

---

## 5. Mapping of Outputs to Manuscript Elements

| Script | Generated File(s) | Manuscript Element |
|---|---|---|
| `run_all.mjs` | `paper/replication/results_all.json` | All reported statistics in Sections 1, 3, 5, 6, Appendix B |
| `make_tables.mjs` | `paper/manuscript/tables/tab1_facets.tex` | Table 1 (14 facets, coverage, reliability, weights, INF) |
| `make_tables.mjs` | `paper/manuscript/tables/tab2_dplace_models.tex` | Table 2 (D-PLACE integration & M1–M4a comparison) |
| `make_tables.mjs` | `paper/manuscript/tables/tab3_clusters_sep.tex` | Table 3 (Per-facet West–East separation & Alone ARI) |
| `make_tables.mjs` | `paper/manuscript/tables/tab4_mantel.tex` | Table 4 (Mantel & Partial Mantel controlling for $\ln(1+\text{km})$) |
| `make_tables.mjs` | `paper/manuscript/tables/tab5_robustness.tex` | Table 5 (Null test, LOFO, church ablation, linkages, attenuation, outer rim) |
| `make_tables.mjs` | `paper/manuscript/tables/tab6_outer_rim.tex` | Table 6 (58-unit outer-rim outlier $z$-scores & nearest neighbours) |
| `make_tables.mjs` | `paper/manuscript/tables/tabA1_units.tex` | Appendix Table A1 (53-unit directory, support, silhouette, $z$) |
| `make_figures.mjs` | `paper/manuscript/figures/fig1_dendrogram.pdf` | Figure 1 (Consensus UPGMA dendrogram with bootstrap support) |
| `make_figures.mjs` | `paper/manuscript/figures/fig2_cluster_map.pdf` | Figure 2 (53-unit choropleth cluster map with insets) |
| `make_figures.mjs` | `paper/manuscript/figures/fig3_influence_corr.pdf` | Figure 3 (INF vs RED bar chart + 14x14 Mantel correlation heatmap) |
| `make_figures.mjs` | `paper/manuscript/figures/fig4_null_silhouette.pdf` | Figure 4 (1,000-draw null permutation histogram & silhouette profile) |
| `make_figures.mjs` | `paper/manuscript/figures/fig5_ibd_vs_culture.pdf` | Figure 5 (Autosomal $\sqrt{F_{\mathrm{ST}}}$ vs Nurture scatter plot) |

---

## 6. Archival Deposit Instructions (Zenodo)

Before submitting to arXiv or a journal:
1. Create a tagged GitHub release (e.g., `v1.0-arxiv`) or upload a `.zip` of `paper/replication/` directly to [Zenodo](https://zenodo.org).
2. Mint a persistent Zenodo DOI (`10.5281/zenodo.XXXXXXX`) and replace `\todo{verify: Zenodo archival DOI upon deposit}` in `paper/manuscript/main.tex` with the live DOI.
3. Note that D-PLACE Ethnographic Atlas CLDF files carry a **CC BY-NC 4.0** license; ensure your Zenodo deposit reflects non-commercial attribution compatibility or links directly to `10.5281/zenodo.17984267`.
