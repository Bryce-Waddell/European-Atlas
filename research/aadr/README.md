# AADR v66.p1 Autosomal $F_{\mathrm{ST}}$ Pipeline

This folder contains the reproducible offline pipeline and computed distance matrix for the **Genetic descent** facet (`v3.0.0`) of the *Atlas of European Collectives*.

## Files

- `compute_fst.mjs` — Streams the transposed packed EIGENSTRAT (`TGENO`) genotype file directly in Node.js (no external dependencies), applies sample QC, and computes the full 54 × 54 pairwise Hudson $F_{\mathrm{ST}}$ matrix, 22-chromosome weighted delete-1 jackknife standard errors, and odd-vs.-even autosome split-half reliability.
- `fst_54x54.json` — Computed 54 × 54 upper-triangular $F_{\mathrm{ST}}$ and jackknife SE dataset (`scale = 1e5`), pool sample sizes, reliability metrics, and per-region provenance notes embedded into `index.html`.

## Source Data (not committed to GitHub)

Download the four `v66.p1_compatibility_HO` files (~1.94 GB total) from the Harvard Dataverse Allen Ancient DNA Resource (Mallick et al. 2024; Fournier et al. 2025, `doi:10.7910/DVN/FFIDCW`) into `../AADR/`:

- `v66.p1_compatibility_HO.aadr.patch.PUB.geno` (MD5 `880194e511ec97848d72c4778c307d9f`)
- `v66.p1_compatibility_HO.aadr.patch.PUB.ind` (MD5 `a14985ffae6dd33a00f4fd5bfefe58c5`)
- `v66.p1_compatibility_HO.aadr.patch.PUB.snp` (MD5 `900b317b81b249593b20b2fe15dcbf70`)
- `v66.p1_compatibility_HO.aadr.PUB.anno` (MD5 `548b011b4adbcd46f0ff66b957c59c3f`)

## Reproducing

From the parent workspace directory (`European Collective Atlas`):

```powershell
node atlas-taxonomy/research/aadr/compute_fst.mjs
```

## Summary Metrics

- **Autosomal SNPs:** 276,725 (chromosomes 1–22, no A/T or C/G sites)
- **Unique unrelated diploid present-day individuals:** 2,263 across 48 AADR reference pools (`.HO` and `.DG` only; pseudo-haploid `.SG`/aDNA excluded, deduplicated by `Individual ID`, first-degree relatives `IBS0 < 0.012` removed)
- **Coverage:** 26 direct AADR regions ($n = 5$–$185$) + 28 stated mixtures (sub-national European regions, unsampled European states, and 7 living settler societies)
- **Split-half chromosome reliability (odd vs. even autosomes):** $r = 0.993$ (Spearman–Brown $0.996$ on $F_{\mathrm{ST}}$, $0.994$ on $\sqrt{F_{\mathrm{ST}}}$)
- **Median 22-chromosome jackknife SE:** $0.00020$
