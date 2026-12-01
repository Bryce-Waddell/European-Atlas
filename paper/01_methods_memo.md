# Phase 1–2 Methods Memo (Updated for 53-Unit Scope & D-PLACE EA Audit)

**Source codebase audited:** `index.html` at commit `ddd969e` (read-only; no direct website edits made).  
**Standalone extraction:** `paper/replication/01_extract_atlas_53.mjs` -> `paper/replication/data/atlas_53.json`.  
**D-PLACE & Ancestral Characteristics datasets audited:**  
- D-PLACE Ethnographic Atlas CLDF `v3.3` (`D-PLACE/dplace-dataset-ea`, DOI `10.5281/zenodo.17984267`, CC BY-NC 4.0; derived from Murdock et al. 1999, *World Cultures* 10:24–136; Kirby et al. 2016, *PLOS ONE*).
- Giuliano & Nunn (2018), *Ancestral Characteristics of Modern Populations*, *Economic History of Developing Regions* 33(1): 1–17, version 1.1 (`Baseline`, `Extended Eastern Europe and Siberia`, and `Extended Eastern Europe, Siberia, and WES` Stata 118 `.dta` files).

---

## 1. Study Frame (53 Core Units + 5 Outer-Rim Neighbours)
- **Ibero-America removed (`CON`, `BRA`, `AND`):** Core sample comprises **53 units** ($53 \times 52 / 2 = 1,378$ unique pairs): 46 European national and sub-national units, 5 European-derived Anglosphere/Francophone settler units (`USA`, `CAN`, `QUE`, `AUS`, `NZL`), `ISR` (Israel), and `ASH` (Ashkenazi diaspora).
- **Outer-rim robustness frame:** Adding 5 circum-Mediterranean/Caucasus neighbours (`TUR`, `GEO`, `ARM`, `LBN`, `MAR`) yields **58 units** ($1,653$ pairs).

## 2. Exact Facet Distance Formulas (13 Core Facets)
1. **Genetic descent (`gen`, Nature):** Pairwise Hudson $F_{\mathrm{ST}}$ across 276,725 autosomal SNPs from AADR v66.p1 (`2,352` present-day individuals; 26 direct pools + 27 stated mixtures among the 53 core units), converted to Euclidean metric $d_{\text{gen}}(i,j) = \sqrt{\max(0, F_{\mathrm{ST}}(i,j))} / \max_{a,b}\sqrt{F_{\mathrm{ST}}(a,b)}$.
2. **Geographic descent (`gd`, Nature):** Categorical biome + biogeographic realm distance: $0.75\,d_{\text{biome}} + 0.25\,\mathbf{1}[\text{realm}_i \neq \text{realm}_j]$, where $d_{\text{biome}} \in \{0, 0.5, 1\}$ uses biome-family grouping (`BFAM`). Dual-checked against z-scored 4-variable Copernicus ERA5 (1991–2020) climate normals ($r_{12} = 0.548$, Spearman–Brown $\rho = 0.708$).
3. **Tree Earth Mover's Distance (`con`, `lang`, `scr`, `leg`):** $d_t(p,q) = \tfrac{1}{2}\sum_{v \in T} e_v |P_v - Q_v|$, where $P_v, Q_v$ are cumulative shares propagated to root on ultrametric classification trees (`TREES`) with edge lengths $e_v = h(\text{parent}(v)) - h(v)$ (for `con`, Greek Catholic shares split 50/50 between `cath` and `orth`).
4. **Architecture (`art`):** Pairwise symmetric lookup matrix `ARTD` over 5 historical stylistic strata (`both`, `gothic`, `baroque`, `revival`, `neither`), dual-checked against Hellinger distance on Wikidata `P149` monumental style profiles ($r_{12} = 0.719$, $\rho = 0.836$).
5. **Foodways (`food`):** Mean of 4 Hellinger distances (percentages divided by 100) across alcoholic drink shares, cooking fat shares, starch staple shares, and FAO 2022 protein shares (dairy/meat/fish/plant).
6. **Festive calendar (`cal`):** $\tfrac{1}{2}\,\text{Ruzicka}(\text{HOL}_i, \text{HOL}_j) + \tfrac{1}{4}\,\text{ovl}(\text{gift}_i, \text{gift}_j) + \tfrac{1}{4}\,\text{ovl}(\text{xmas}_i, \text{xmas}_j)$, where `HOL` encodes 25 statutory religious/seasonal holidays (including fractional federal shares in $(0,1)$, making the metric Ruzicka rather than strictly binary Jaccard).
7. **Multi-indicator continuous facets (`fam`, `learn`, `civ`, `ind`):** Mean across jointly observed indicators of $|x_{ik} - x_{jk}| / (\max_u x_{uk} - \min_u x_{uk})$, with min–max ranges recomputed strictly on the 53-unit core sample.

## 3. Weighting, Combination, Outliers, Bootstrap & Consensus
- **Redundancy-discounted voices (`RED`):** $w_f^{\text{RED}} \propto \big(1 + \sum_{g \neq f}\max(0, r_{fg})\big)^{-1}$, where $r_{fg}$ is the pairwise Pearson correlation across all jointly observed region pairs.
- **Spread-normalized applied coefficients (`OM`):** $\omega_f \propto w_f^{\text{RED}} / \sigma_f$, normalized to $\sum_f \omega_f = 1$.
- **Missing-data handling (Gower 1971):** Pairwise deletion with denominator rescaling: $D(i,j) = \frac{\sum_{f \in \mathcal{O}_{ij}} \omega_f d_f(i,j)}{\sum_{f \in \mathcal{O}_{ij}} \omega_f}$.
- **Effective influence (`INF`):** Exact variance decomposition $\text{INF}_f = \text{Cov}(p_f, D) / \text{Var}(D)$, where $p_f(i,j) = (\omega_f / \sum_{g \in \mathcal{O}_{ij}} \omega_g)\,d_f(i,j)$ when observed and $0$ otherwise; $\sum_f \text{INF}_f = 1$.
- **Outliers (`OUT0`):** Robust modified $z$-score of each unit's mean distance $\bar{d}_i = \frac{1}{N-1}\sum_{j \neq i} M_0(i,j)$: $z_i = 0.6745\,(\bar{d}_i - \text{med}(\bar{d}))/\text{MAD}(\bar{d})$, flagged at $z_i > 3.5$.
- **Bootstrap consensus tree (`BOOT`):** $B = 300$ draws (Park–Miller LCG seed 31) resampling facets with replacement; recomputing redundancy voices within each draw (duplicates correlate at $r=1$); UPGMA clustering; averaging pairwise merge heights into matrix $H$ (Lapointe & Cucumel 1997 average consensus); clustering $H$ by UPGMA.
- **Macro-cluster cut rule (`cwPart`):** Exclude outliers, cut at smallest $k \ge 2$ yielding at least two non-outlier clusters of size $\ge 4$, orient labels by anchors (`FRA/ENG/BAV` = Latin/Roman West; `RUS/SRB/BUL` = Byzantine East).

## 4. Documented Discrepancies & Sensitivity Checks Built into Paper
1. **Spearman–Brown ($k=2$) on dual-checked single-source facets:** Both raw $r_{12}$ and Spearman–Brown $\rho_f$ are reported; Rule 6 attenuation ($r_{fg}/\sqrt{\rho_f\rho_g}$) is evaluated under both definitions (`ARI = 1.000` in both; exact bootstrap agreement rises from `121/300` to `129–131/300`).
2. **Nurture-only weighting:** Website `LA.TR` uses equal $1/11$ voices (`ARI = 0.962`, `BOS`/`ALB` shift), whereas `RED`-renormalized Nurture gives `ARI = 1.000` (`0` shifts). Both are reported.
3. **Fixed vs. per-draw outliers in `BOOT`:** Website holds `OUT0` fixed across all 300 draws (`121/300` exact); recomputing outliers inside each draw yields `101/300` exact and identical consensus partition.
4. **Ashkenazi civic-trust proxies (`TRUSTOV.ASH = 51`, `CPIOV.ASH = 64`):** Dropping `ASH` civic-trust proxies leaves partition completely unchanged (`ARI = 1.000`, `ASH` $z = 7.90 \to 9.53$).

## 5. D-PLACE Ethnographic Atlas (`v3.3`) & Giuliano–Nunn (2018) Audit Findings
Our empirical audit of raw D-PLACE EA `v3.3` and Giuliano & Nunn (2018) v1.1 (`Baseline`, `EE+Sib`, `EE+Sib+WES`) uncovered **four critical ethnographic data-quality findings** across Europe:
1. **Language-proxy collapse in baseline EA / `EE+Sib`:** Because Murdock's EA lacks separate Germanic societies for Germany, England, Sweden, Norway, and Denmark, Ethnologue language matching maps all of `NOR, SWE, DNK, IRL, GBR, NLD, DEU, AUT, LUX` onto a single society (`Cg1` Dutch, 1950); `FRA` maps to `Cf5` (French Canadians, 1930); `POL/CZE/SVK` map to `Ch3` (Czechs, 1940); `SVN/HRV/BIH/YUG` map to `Ch1` (Serbs, 1950). The `WES` extension adds distinct English, German, Scandinavian, and Finnish societies, at the cost of lower variable coverage on `EA050–EA081`.
2. **Focal-year anachronisms:** `ISR` maps heavily to `Cj3` (Ancient Hebrews, focal year **800 BCE**), `ISL` maps to `Cg2` (Viking-Age Icelanders, **1100 CE**), and `NZL` maps to **1820 CE Maori** rather than European-derived New Zealanders. Cleaning `NZL` (European-derived settler match) and treating `ISR` as missing on ancient `Cj3` (with raw unmodified GN2018 reported alongside in robustness) prevents spurious distortion.
3. **Strict non-overlap with `KII19`:** Schulz et al.'s (2019) Kinship Intensity Index (`KII19`, already in `Family & kinship`) aggregates `EA008` (domestic organization), `EA009` (polygyny), `EA015` (community marriage organization), `EA025` (cousin marriage), and `EA043` (descent). All candidate D-PLACE additions strictly exclude those 5 variables to avoid double-counting.
4. **Empirical admission screening across 4 non-overlapping EA domains (`clean NZL/ISR` / `raw`):**
   - **PASS (`>= 0.70`):** `Ancestral Marriage & Residence` (`EA006` marriage transactions, `EA011–EA012` marital residence): coverage `51/53`, $\rho = 0.73$ (`raw 0.70`), max $r$ with existing facets `0.46` (`lang`) / `0.39` (`fam`), `14/14` exact LOFO, `ARI = 1.000`, `0` unresolved.
   - **PASS as enrichment / MIXED as standalone:** `Ancestral Subsistence Composition` (`EA001–EA005`, Hellinger): coverage `51/53`, correlates modestly with `gd` (`0.33`) and `food` (`0.27`); standalone lifts cophenetic correlation to `0.883` (`ARI = 1.000`), while adding `EA028+EA042` (`rho = 0.76`) makes medieval-coded `ISL` (1100 CE) an outlier (`ARI = 0.943`).
   - **BORDERLINE (`< 0.70` clean):** `Pre-Industrial Sociopolitical Complexity` (`EA030–EA033, EA066, EA070`): $\rho = 0.64$ clean (`0.71` raw), pushes Gheg-coded `ALB` to outlier (`ARI = 0.979`).
   - **FAIL (`< 0.50`):** `Pre-Industrial Gendered Division of Labour` (`EA050–EA054`): $\rho = 0.49$ clean (`0.16` WES) — rejected on Rule 4 reliability grounds.
