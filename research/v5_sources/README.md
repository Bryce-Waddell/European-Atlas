# European Collective Atlas — v5.0.0 Reproducibility Archive

This directory contains the reproducible offline computation, payload emission, and live browser verification scripts for **v5.0.0 (56 core units, 1,540 pairs + 5 outer-rim neighbours)**. Raw third-party datasets (AADR v66.p1 `.geno/.snp/.ind/.anno`, ESS microdata, ERA5 grids, ASJP v20 dump, etc.) are intentionally excluded to respect size and redistribution limits.

## Scripts

- `build_all_v5_data.py` — Master orchestrator assembling v5 indicator tables, dual-source reliability dictionaries (`DUAL`), `LEGC` 4-branch Civil taxonomy, `GEN` (`56×56`), `OUTER5`, and `EUROIBD` payloads.
- `compute_fst_v5.mjs` — Computes pairwise unbiased Hudson $F_{\mathrm{ST}}$ and 22-chromosome delete-1 jackknife standard errors from AADR v66.p1 (`compatibility_HO`, 276,725 SNPs, 2,352 unique diploid individuals) for the 56 core units (`26` direct + `30` mixtures) plus `OUTER5`.
- `compute_asjp_lang.py` — Builds independent Swadesh-40 lexical distances from **ASJP v20** for `lang` dual-source verification (`r = 0.83`).
- `compute_ibd_validation.py` — Extracts **Ralph & Coop (2013)** EuroIBD country-level IBD sharing matrices across 31 overlapping units for Plate IV validation (`r = 0.43`, 30-unit `ARI = 1.00`).
- `compute_upgrade2_subnational.py` — Computes NUTS-1 sub-national series (`TRUSTOV`, `CPIOV`, `IDVOV`, `IDVMKOV`, `COUSOV`) for `Germany`, `Italy`, `Britain`, and `Ukraine` from **ESS Rounds 1–11**, **QoG EQI 2024**, and **Cavalli-Sforza et al. (*ItalyData.dta*)**.
- `compute_upgrade3_learn_food.py` — Computes **UNESCO/WDI** `SE.TER.ENRR` (`WDI_GERT`) and **FAOSTAT 2024** protein supply shares (`PROTEIN24`) for Learning and Foodways.
- `fetch_era5.py` — Computes **ERA5 1991–2020** continuous climate-normal distances (temperature, precipitation, seasonality) for `gd` dual-source verification (`r = 0.72`).
- `fetch_wikidata.py` — Queries **Wikidata `P149`** architectural style counts (separating Brick Gothic `Q1125300`) for `art` verification (`r = 0.82`) and audits `P495` folk-instrument sparsity (`mus` stays Reference at `0.68 / 0.65`).
- `emit_index_v5_payload.py` / `sim_v5_master.mjs` — Pre-release payload emitter and Node clustering simulator used to lock Model A (`cwPart >= 4`, `k = 4` for `cwPart61`).
- `verify_v5_live.mjs` — Executes the complete `<script>` block inside `index.html` using a headless DOM/Canvas shim, drains all `requestAnimationFrame` / `setTimeout` ticks (`TASKS` + `BATCHED`), asserts zero runtime/DOM errors, zero leftover `IBA` identifiers, zero `NaN`/`undefined`/`untested` cells, and prints live metrics (`FREL`, `INF`, `GEN_info`, `SILK`, `BOOT`, `ROB`, `OUTER`).

## Verification Command

```sh
node "atlas-taxonomy/research/v5_sources/verify_v5_live.mjs" "atlas-taxonomy/index.html"
```
