# D-PLACE Archival Preservation & Provenance Record

This directory preserves an archival snapshot of the **D-PLACE** (*Database of Places, Language, Culture and Environment*, <https://d-place.org/>) Ethnographic Atlas release alongside the companion **Giuliano & Nunn (2018)** country-level ancestral crosswalks.

## Archival Recognition
D-PLACE is an open, FAIR cross-cultural research infrastructure created by Kathryn R. Kirby, Russell D. Gray, Simon J. Greenhill, Fiona M. Jordan, Sam Passmore, and collaborators (Kirby et al., 2016, *PLOS ONE* 11(7):e0158391; DOI: `10.1371/journal.pone.0158391`). By harmonizing George Peter Murdock's *Ethnographic Atlas* (1967, 1999), the *Standard Cross-Cultural Sample* (Murdock & White, 1969), and Lewis Binford's hunter-gatherer database (2001) in Cross-Linguistic Data Format (CLDF) linked to Glottolog phylogenies and environmental layers, D-PLACE provides an enduring public scientific foundation for quantitative anthropology, comparative economics, and cultural evolution.

## Archived Files & Provenance

| File(s) | Upstream Source | Version / DOI | License |
|---|---|---|---|
| `ea_societies.csv`, `ea_variables.csv`, `ea_codes.csv`, `ea_data.csv` | D-PLACE Ethnographic Atlas (`D-PLACE/dplace-dataset-ea`, <https://d-place.org/contributions/EA>) | CLDF Release `v3.3` (2025-12-19); DOI `10.5281/zenodo.17984267`; accessed 2026-12-01 | CC BY-NC 4.0 |
| `gn2018_baseline*.{zip,dta,json}`, `gn2018_ee_sib*.{zip,dta,json}`, `gn2018_ee_sib_wes*.{zip,dta,json}` | Giuliano & Nunn (2018), *Economic History of Developing Regions* 33(1):1–17 (incorporating Bondarenko et al., 2005, *Ethnology* 44(4):261–289) | Version `1.1` (Baseline, EE+Siberia, EE+Siberia+WES); downloaded 2026-12-01 | Open academic research data |

## How D-PLACE Is Incorporated in This Study
1. **Primary Facet 14 (`ea_mar`):** *Ancestral Marriage & Residence* (`EA006`, `EA011`, `EA012`), strictly disjoint from the five EA variables already embedded in Schulz et al. (2019) `KII19` (`EA008`, `EA009`, `EA015`, `EA025`, `EA043`), achieving $51/53$ coverage ($96.2\%$) and $\rho_{\mathrm{SB}} = 0.731$.
2. **Exhaustive 101-Variable / 14-Domain Audit (`09_screen_all_dplace.mjs`):** All remaining EA variables and D-PLACE contributions (`SCCS`, `Binford`) were screened against pre-registered reliability ($\rho_{\mathrm{SB}} \ge 0.70$), balanced coverage ($\ge 80\%$), focal-year validity, and codebook integrity; near-miss constructs (*Ancestral Subsistence* `M3b/M3c/M4a` and *Property Inheritance* `EA074/076` `M4b`) are reported transparently in Table 6 of the manuscript.
