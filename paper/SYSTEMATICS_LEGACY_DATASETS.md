# Systematics of Bullet-Proofing Legacy Comparative Datasets

**Companion Methodological Reference to:** *Genetic, Geographic, and Cultural Differentiation Across European and European-Derived Populations: A Meta-Analysis*  
**Author:** Bryce Waddell (`brycewaddell@gmail.com`, ORCID: `0009-0009-4355-7056`)

---

## Purpose

Comparative economics, historical sociology, biogeography, and cultural evolution rely heavily on **legacy comparative datasets**—foundational archives compiled decades ago under heterogeneous ethnographic, cartographic, or archival conventions and subsequently digitized into modern FAIR platforms. Notable exemplars include **D-PLACE** (*Database of Places, Language, Culture and Environment*; <https://d-place.org/>; Kirby et al., 2016), which preserves and harmonizes Murdock's *Ethnographic Atlas* (1967, 1999), the *Standard Cross-Cultural Sample* (Murdock & White, 1969), and Binford's hunter-gatherer archive (2001); **Giuliano & Nunn's (2018)** Ethnologue-mapped ancestral database; **Udvardy's (1975) / WWF's (Olson et al., 2001)** terrestrial ecoregions; and compiled ancient/modern genomic compendia such as **AADR** (Mallick et al., 2024).

These archives are irreplaceable contributions to human knowledge. Yet ingesting them "out of the box" into multivariate clustering or cross-country regressions routinely introduces silent measurement artifacts. Below is the **eight-point systematic protocol** developed and empirically validated in this study to bullet-proof legacy comparative datasets without discarding their historical signal.

---

## Eight-Point Systematics for Legacy Comparative Datasets

### 1. Proxy-Collapse & Many-to-One Matching Audit
* **Failure Mode:** When sparse historical archives are mapped onto modern political units via phylogenetic or linguistic nearest-neighbour trees (e.g., Ethnologue matching in Giuliano & Nunn, 2018), multiple distinct countries silently inherit the exact same historical society.
* **Empirical Diagnosis in This Study:** In both the Baseline and EE+Siberia releases of Giuliano & Nunn (2018), **nine Northwestern European states** (`NOR, SWE, DNK, IRL, GBR, NLD, DEU, AUT, LUX`) collapse identically onto a single society—`Cg1` (Dutch, 1950)—while `FRA` maps to `Cf5` (1930 French Canadians), `POL/CZE/SVK` collapse onto `Ch3` (Czechs, 1940), and `SVN/HRV/BIH/YUG` collapse onto `Ch1` (Serbs, 1950).
* **Cure:** Always parse raw society-level tables alongside country-level crosswalks, count unique source societies per cluster, and verify partition invariance across extended releases (`WES` extension: $\text{ARI} = 1.000$).

### 2. Focal-Year Anachronism & Population-Identity Drift Audit
* **Failure Mode:** Legacy ethnographic archives span millennia of observation dates and match on modern language names rather than contemporary demographic composition.
* **Empirical Diagnosis in This Study:** Modern Israel (`ISR`) inherits an average focal year of **248 CE** because Modern Hebrew links to `Cj3` (Iron Age Ancient Hebrews, 800 BCE) blended with 1950 Levantine Arab societies; Iceland (`ISL`) maps to Viking-Age Icelanders (`Cg2`, 1100 CE); and European-derived New Zealand (`NZL`) maps to indigenous Maori (1820 CE). Including subsistence variables sensitive to 1100 CE pastoralism (`EA028/042`) turns Iceland into a spurious outlier (`M3c`, $\text{ARI}=0.943$).
* **Cure:** Inspect the focal-year distribution (`v102`) and ethnonym coordinates (`v104/v106`) of every mapped unit; build both an **artifact-cleaned** coding and an **unmodified raw** sensitivity run, requiring headline stability across both ($\text{ARI} = 1.000$).

### 3. Upstream Overlap & Double-Counting Firewall
* **Failure Mode:** Derived indices published in prior papers frequently embed raw variables from the same legacy archive. Adding raw archive variables back into a multi-facet model without checking upstream ingredients silently double-counts the same data.
* **Empirical Diagnosis in This Study:** Schulz et al.'s (2019) Kinship Intensity Index (`KII19`, inside our `fam` facet) already embeds five Ethnographic Atlas variables (`EA008, EA009, EA015, EA025, EA043`).
* **Cure:** Maintain an explicit variable-lineage ledger excluding all upstream embedded variables before screening new candidates; apply formal redundancy discounting ($w_f^{\text{RED}} \propto [1 + \sum_{g \neq f}\max(0, r_{fg})]^{-1}$) and report exact variance-share decompositions ($\text{INF}_f$).

### 4. Pre-Registered Psychometric Reliability, Spatial Balance, & Codebook-Caveat Gating
* **Failure Mode:** Cherry-picking individual legacy variables with post-hoc significance inflates false positives, while ignoring non-random missingness along cluster boundaries or original author codebook warnings distorts pairwise Gower distances.
* **Empirical Diagnosis in This Study:** Exhaustive screening of all **101 D-PLACE EA variables** across **14 non-overlapping candidate domains** (`paper/replication/09_screen_all_dplace.mjs`) admitted exactly one standalone facet—**Ancestral Marriage & Residence** (`ea_mar`: `EA006/011/012`; coverage $51/53 = 96.2\%$, $\rho_{\mathrm{SB}} = 0.731$). The sole other domain clearing $\rho_{\mathrm{SB}} \ge 0.70$—**Real & Movable Property Inheritance** (`EA074/076`, $\rho_{\mathrm{SB}} = 0.806$)—failed the $\ge 80\%$ coverage gate (`40–42/53`), exhibited non-random missingness across the exact Balkan/Central borderland (`FIN, HUN, ROM, POR, SLO, CRO, BOS, SRB, MNE` plus `RUS, FRA` on `EA076`), correlated at $r = 0.659$ with `ea_mar`, and carried Murdock's (1963a) own explicit codebook caveat preserved in D-PLACE CLDF metadata (*"proved inadequate and in serious need of revision"*). It is therefore excluded from the primary model and reported transparently as sensitivity model `M4b`.
* **Cure:** Lock admission rules ex ante (non-overlap, coverage $\ge 80\%$, spatially balanced missingness, $\rho_{\mathrm{SB}} \ge 0.70$, codebook validity) and test near-miss candidates in sensitivity tables rather than silently dropping or adding them.

### 5. Scale-Induced Ceiling Saturation & Geographic-Area Presence Bias
* **Failure Mode:** Presence/absence tables of fine-grained ecological, archaeological, or cultural traits systematically conflate *geographic area* with *cultural/ecological distance* and saturate flat set metrics at $d = 1$.
* **Empirical Diagnosis in This Study:** Auditing the 1,674-row global Udvardy/WWF terrestrial ecoregion presence table (`paper/replication/08_audit_wwf_gd.mjs`) revealed that flat Jaccard distance saturates **80.4%** of pairs at $d = 1.000$ ($r_{\text{ERA5}} = 0.290$, $\rho_{\mathrm{SB}} = 0.450$). Nesting ecoregions in an unweighted hierarchical Tree EMD eliminates saturation ($17.8\%$ at $d=1$) but injects strong **country-size bias** ($r_{\text{size}} = 0.632$: `USA` lists 92 ecoregions and `RUS` 50 vs. 1 for `NLD/LUX/EST/LAT/HUN/SAR`), degrading climate fidelity relative to population-dominant biome+realm coding ($r_{\text{ERA5}} = 0.548$, $\rho_{\mathrm{SB}} = 0.708$, $r_{\text{size}} = 0.100$).
* **Cure:** Always test new categorical/set codings for ceiling saturation ($\%\,d=1$), area/size correlation ($r_{\text{size}}$), and external continuous validation (ERA5 normals), and verify full cluster invariance across alternative operationalizations ($\text{ARI} = 1.000$).

### 6. Unit Granularity, Imputed-Mixture Circularity, & Threshold Invariance
* **Failure Mode:** Combining sub-national regions with sovereign states weights subdivided countries more heavily; substituting linear mixtures for unsampled populations risks circularity with spatial distance; fixed outlier thresholds ($z > 3.5$) risk threshold-fishing.
* **Cure & Verification in This Study:**
  1. **Sovereign-State Collapse:** Collapse all sub-national regions into single sovereign states ($N = 44$, pure sovereign $N = 43$, Anglosphere-collapsed $N = 40$) and re-estimate the entire pipeline from scratch (all $\text{ARI} = 1.000$, zero units moved).
  2. **Direct-Sample-Only Subsample & Independent Proxy Swap:** Re-run Mantel/partial Mantel strictly on the **25–26 directly sampled AADR populations** (zero mixtures; homeland Europe partial $r = 0.006$, $p = 0.455$) and swap deep $F_{\mathrm{ST}}$ for recent 1,000–3,000 yr **Ralph & Coop (2013) EuroIBD** across 30 overlapping European countries ($\text{ARI} = 1.000$).
  3. **Outlier Cutoff Sweep:** Sweep $z \in \{2.5, 3.0, 3.5, 4.0, \infty\}$; verify that even disabling MAD outlier removal completely ($z = \infty$) reproduces the exact headline partition ($\text{ARI} = 1.000$).

### 7. Spatial Autocorrelation, Dyadic Dependence, Non-Hierarchical Geometry, & Chance Nulls
* **Failure Mode:** Agglomerative clustering always produces trees even on pure noise; pairwise distance matrices violate i.i.d. OLS assumptions; and partial Mantel tests can show anticonservative $p$-values under strong spatial autocorrelation (Guillot & Rousset, 2013).
* **Cure & Verification in This Study:**
  1. **1,000-Draw Independent-Facet Permutation Null:** Test observed silhouette ($0.3004$ vs. null mean $0.1037$, $p=0.001$) and cophenetic correlation ($0.8481$ vs. $0.6412$, $p=0.001$).
  2. **Two-Way Unit-Clustered Dyadic OLS** (Cameron, Gelbach & Miller, 2011; Aronow, Samii & Assenova, 2015) paired with **non-overlapping LHS/RHS specifications** (predicting the 8 strictly non-church Nurture facets from Church-4 distance, Genetics, and $\ln(1+\text{km})$) and **Anderson (2001) PERMANOVA** ($R^2 = 38.1\%$, $F=15.38$, $p \le 0.001$).
  3. **Non-Hierarchical & Metric-Space Cross-Checks:** **PAM $k$-medoids** ($\text{ARI} = 0.841$, medoids `NGR` and `SRB`, differing only on the two lowest-support borderlands `SLO, CRO`) and **Classical PCoA** (top-3 axes = $60.9\%$ variance, $|r(\text{PC1, West/East})| = 0.858$).

### 8. Open FAIR Archival Stewardship & Zero-Dependency Reproducibility
* **Principle:** Legacy databases survive and compound scientific value only when downstream studies archive exact versioned snapshots, preserve original provenance/DOIs/licenses (e.g., D-PLACE EA v3.3 CLDF, DOI `10.5281/zenodo.17984267`, CC BY-NC 4.0), and ship deterministic, zero-dependency replication code that regenerates every statistic, table, and figure from raw inputs.

---

## Summary Table of Archival Contributions Screened on D-PLACE (<https://d-place.org/>)

| D-PLACE Contribution | Scope | European Coverage | Role in This Study |
|---|---|---|---|
| **Ethnographic Atlas (`EA` v3.3)** + Bondarenko et al. (2005) + Giuliano & Nunn (2018) v1.1 | 1,291 global societies, 94 CLDF variables (101 mapped in GN2018) | 51/53 core units (96.2%) | **Archived & Integrated:** `ea_mar` (`EA006/011/012`) admitted as Facet 14 in primary model `M3a`; all 14 non-overlapping domains exhaustively screened (`M2`, `M3b`, `M3c`, `M4a`, `M4b`). |
| **Standard Cross-Cultural Sample (`SCCS`)** (Murdock & White, 1969) | 186 global societies, >2,000 variables | ~10 European societies (~19%) | **Screened & Documented:** Too sparse for 53-unit European coverage; preserved as cross-cultural benchmark in D-PLACE citation record. |
| **Binford Hunter-Gatherer Dataset** (Binford, 2001) | 339 foraging societies | 0 modern European states | **Screened & Documented:** Restricted to foraging societies; outside scope of European agricultural/industrial populations. |
