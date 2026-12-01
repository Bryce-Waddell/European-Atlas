import fs from "fs";

const R = JSON.parse(fs.readFileSync("paper/replication/results_all.json", "utf8"));
const OUT_DIR = "paper/manuscript/tables";

const texEsc = s => String(s)
  .replace(/\\/g, "\\textbackslash{}")
  .replace(/&/g, "\\&")
  .replace(/%/g, "\\%")
  .replace(/_/g, "\\_")
  .replace(/#/g, "\\#")
  .replace(/é/g, "\\'{e}")
  .replace(/–/g, "--")
  .replace(/—/g, "---");

const FAC_META = {
  gen:    { name: "Genetic descent",          dom: "Nature",  src: "AADR v66.p1 (276,725 SNPs)",          type: "Allele freq.",  dist: "Norm. $\\sqrt{F_{\\mathrm{ST}}}$" },
  gd:     { name: "Geographic descent",       dom: "Nature",  src: "Udvardy/WWF; ERA5 dual",              type: "Categorical",   dist: "Biome + realm" },
  lang:   { name: "Language",                 dom: "Nurture", src: "CIA/Censuses; ASJP v20 dual",         type: "Tree shares",   dist: "Tree EMD" },
  scr:    { name: "Script",                   dom: "Nurture", src: "Daniels \\& Bright; CLDR dual",       type: "Tree shares",   dist: "Tree EMD" },
  con:    { name: "Confession",               dom: "Nurture", src: "Pew/Censuses; COW WRP dual",          type: "Tree shares",   dist: "Tree EMD" },
  leg:    { name: "Legal family",             dom: "Nurture", src: "Comparative law; LLSV dual",          type: "Tree shares",   dist: "Tree EMD" },
  art:    { name: "Architecture",             dom: "Nurture", src: "Canon strata; Wikidata P149 dual",    type: "Ordinal/Cat.",  dist: "Stratum matrix" },
  cal:    { name: "Festive calendar",         dom: "Nurture", src: "2026 statutes; Bowler (2000)",        type: "Set + shares",  dist: "Ruzicka + ovl." },
  fam:    { name: "Family \\& kinship",       dom: "Nurture", src: "Schulz KII; Hajnal; cousin \\%",      type: "3 continuous",  dist: "Min--max $L_1$" },
  learn:  { name: "Learning",                 dom: "Nurture", src: "Univ. age; books; 1910; WDI",         type: "4 continuous",  dist: "Min--max $L_1$" },
  civ:    { name: "Civic trust",              dom: "Nurture", src: "WVS/EVS/ESS; TI CPI 2024",            type: "2 continuous",  dist: "Min--max $L_1$" },
  ind:    { name: "Individualism",            dom: "Nurture", src: "Hofstede; Minkov--Kaasa; Schwartz",   type: "3 continuous",  dist: "Min--max $L_1$" },
  food:   { name: "Foodways",                 dom: "Nurture", src: "WHO; FAO 2013/2022 protein",          type: "4 compositions",dist: "Mean Hellinger" },
  ea_mar: { name: "Ancestral marriage \\& res.", dom: "Nurture", src: "D-PLACE EA / GN2018 (EA006/11/12)",type: "3 ethno. dist.",dist: "Mean TVD" },
};

// =========================================================================
// TABLE 1: Facet Specification, Coverage, Reliability, Weights & Influence
// =========================================================================
{
  const order = [...R.meta.facList].sort((a, b) => R.M3a.INF[b] - R.M3a.INF[a]);
  const rows = order.map(f => {
    const m = FAC_META[f];
    const cov = `${R.M3a.facCov[f]}/53`;
    const rr = R.M3a.relRaw[f].toFixed(2);
    const rs = R.M3a.relSB[f].toFixed(2);
    const red = (100 * R.M3a.RED[f]).toFixed(1);
    const om = (100 * R.M3a.OM[f]).toFixed(1);
    const inf = (100 * R.M3a.INF[f]).toFixed(1);
    return `${m.name} & ${m.dom} & ${m.src} & ${m.dist} & ${cov} & ${rr} & ${rs} & ${red}\\% & ${om}\\% & ${inf}\\% \\\\`;
  }).join("\n");

  const ch4Inf = (100 * ["con", "scr", "art", "cal"].reduce((s, f) => s + R.M3a.INF[f], 0)).toFixed(1);
  const natInf = (100 * (R.M3a.INF.gen + R.M3a.INF.gd)).toFixed(1);
  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{Scored Facets in the Primary 14-Facet Model (M3a): Sources, Coverage, Reliability, Weights, and Effective Influence}
\\label{tab:facets}
\\scriptsize
\\setlength{\\tabcolsep}{2.6pt}
\\begin{tabular}{@{}p{2.35cm}lp{3.35cm}p{1.65cm}cccccc@{}}
\\toprule
Facet & Dom. & Primary Source (and Dual Check) & Distance & Cov. & $r_{\\text{raw}}$ & $\\rho_{\\text{SB}}$ & RED & $\\omega_f$ & INF \\\\
\\midrule
${rows}
\\midrule
\\multicolumn{7}{@{}l}{\\textit{Summary: Nature (2) = ${natInf}\\% INF; Church-4 (\\texttt{con,scr,art,cal}) = ${ch4Inf}\\% INF; $N_{\\text{eff}} = ${R.M3a.effN.toFixed(2)}$.}} & 100.0\\% & 100.0\\% & 100.0\\% \\\\
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} Facets sorted by realized variance share (INF) in the 53-unit ($1,378$-pair) primary specification (M3a). Cov. reports units with at least one non-missing pairwise distance. $r_{\\text{raw}}$ is the mean pairwise inter-component correlation (for multi-part facets) or dual-source correlation $r_{12}$ (for single-source dual-checked facets: \\texttt{gd}, \\texttt{lang}, \\texttt{scr}, \\texttt{con}, \\texttt{leg}, \\texttt{art}; for \\texttt{gen}, odd- vs.\\ even-autosome $\\sqrt{F_{\\mathrm{ST}}}$ correlation). $\\rho_{\\text{SB}}$ applies the Spearman--Brown prophecy formula $k\\bar{r}/(1+(k-1)\\bar{r})$. RED is the redundancy-discounted target voice; $\\omega_f$ is the spread-normalized applied coefficient; INF is each facet's exact Gower-rescaled share of $\\mathrm{Var}(D)$.
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tab1_facets.tex`, tex);
}

// =========================================================================
// TABLE 2: D-PLACE Ethnographic Atlas Integration & Model Comparison
// =========================================================================
{
  const rows = R.modelTable.map(m => {
    const bold = m.id === "M3a";
    const wrap = s => bold ? `\\textbf{${s}}` : s;
    const mv = m.movedVsM1.length ? m.movedVsM1.join(", ") : "None";
    return `${wrap(m.id)} & ${wrap(texEsc(m.desc))} & ${wrap(String(m.kFac))} & ${wrap(m.ariVsM1.toFixed(3))} & ${wrap(m.sil.toFixed(4))} & ${wrap(m.coph.toFixed(4))} & ${wrap(`${m.exact}/300`)} & ${wrap(`${Math.round(100*m.minSupp)}\\%`)} & ${wrap(m.lofo)} & ${wrap(mv)} \\\\`;
  }).join("\n");

  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{D-PLACE Ethnographic Atlas Integration and Specification Comparison (53 Units)}
\\label{tab:dplace_models}
\\scriptsize
\\setlength{\\tabcolsep}{2.8pt}
\\begin{tabular}{@{}lp{4.3cm}cccccccc@{}}
\\toprule
Mod. & Specification Description & Fac. & ARI & Sil. & Coph. & Boot & Min. & LOFO & Moved \\\\
\\midrule
${rows}
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} All D-PLACE additions draw from Giuliano \\& Nunn (2018) v1.1 (Extended Eastern Europe and Siberia, incorporating Bondarenko et al.\\ 2005) and D-PLACE Ethnographic Atlas v3.3, strictly excluding the five EA variables already embedded in Schulz et al.\\ (2019) KII (\\texttt{EA008, EA009, EA015, EA025, EA043}). Artifact-cleaned coding assigns European-derived \\texttt{NZL} to settler norms (rather than 1820 Maori) and treats \\texttt{ISR} as missing on Iron Age \\texttt{Cj3} (800 BCE Hebrews); Table~\\ref{tab:robustness} confirms identical macro-clusters under unmodified raw GN2018 ($\\text{ARI}=1.000$) and the WES extension ($\\text{ARI}=1.000$). Two additional non-overlapping EA candidates failed admission screening: Pre-Industrial Sociopolitical Complexity (\\texttt{EA030--033, EA066, EA070}; $\\rho_{\\text{SB}}=${R.dplaceScreening.clean.rel.socPol.rho.toFixed(2)}$, below 0.70 clean) and Gendered Division of Labour (\\texttt{EA050--054}; $\\rho_{\\text{SB}}=${R.dplaceScreening.clean.rel.gender.rho.toFixed(2)}$ clean, ${R.dplaceScreening.wes.rel.gender.rho.toFixed(2)} WES). M3a (bold) is adopted as the primary specification.
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tab2_dplace_models.tex`, tex);
}

// =========================================================================
// TABLE 3: Facet Separation Contributions & Single-Facet ARI (M3a)
// =========================================================================
{
  const order = [...R.meta.facList].sort((a, b) => R.M3a.singleFacetStats[b].weGap - R.M3a.singleFacetStats[a].weGap);
  const rows = order.map(f => {
    const s = R.M3a.singleFacetStats[f];
    const m = FAC_META[f];
    const outStr = s.meanOutVsEuro !== null && Number.isFinite(s.meanOutVsEuro) ? s.meanOutVsEuro.toFixed(3) : "---";
    return `${m.name} & ${m.dom} & ${s.meanW.toFixed(3)} & ${s.meanE.toFixed(3)} & ${s.meanBetweenWE.toFixed(3)} & ${s.weGap >= 0 ? "+" : ""}${s.weGap.toFixed(3)} & ${outStr} & ${s.aloneARI.toFixed(3)} & ${(100 * R.M3a.INF[f]).toFixed(1)}\\% \\\\`;
  }).join("\n");

  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{Per-Facet Cluster Separation Between Latin/Roman West ($n=38$), Byzantine East ($n=13$), and Hebraic Outliers ($n=2$)}
\\label{tab:separation}
\\scriptsize
\\setlength{\\tabcolsep}{3.2pt}
\\begin{tabular}{@{}p{2.9cm}lccccccc@{}}
\\toprule
Facet & Dom. & In W & In E & W--E & Gap ($\\Delta$) & Out. & Alone ARI & INF \\\\
\\midrule
${rows}
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} Facets sorted by the West--East separation gap $\\Delta = \\bar{d}_{\\text{between W--E}} - \\bar{d}_{\\text{within W,E}}$ on each facet's native $[0,1]$ distance scale. \`\`Outliers vs.\\ Core'' is the mean distance from \\texttt{ISR} and \\texttt{ASH} to the 51 non-outlier units (--- where both are uncoded). \`\`Alone ARI'' is the Adjusted Rand Index comparing a UPGMA macro-partition built from that single facet alone against the 14-facet M3a headline partition. Legal family holds the largest total variance share (14.4\\% INF) due to internal Western differentiation (Common vs.\\ Romanistic vs.\\ Germanic vs.\\ Nordic law) despite near-zero West--East separation ($\\Delta = -0.019$, Alone ARI $= 0.065$).
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tab3_clusters_sep.tex`, tex);
}

// =========================================================================
// TABLE 4: Mantel and Partial Mantel Correlations (1,000 Permutations)
// =========================================================================
{
  const mA = R.mantelResults.all53, mH = R.mantelResults.home46;
  const fmtP = p => p <= 0.001 ? "$\\le 0.001$" : p.toFixed(3);
  const row = (lbl, a, h) => `${lbl} & ${a.r.toFixed(3)} & ${fmtP(a.p_r)} & ${a.pr !== null ? a.pr.toFixed(3) : "---"} & ${a.p_pr !== null ? fmtP(a.p_pr) : "---"} & ${h.r.toFixed(3)} & ${fmtP(h.p_r)} & ${h.pr !== null ? h.pr.toFixed(3) : "---"} & ${h.p_pr !== null ? fmtP(h.p_pr) : "---"} \\\\`;

  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{Mantel and Partial Mantel Matrix Correlations Controlling for Log Great-Circle Distance (1,000 Permutations)}
\\label{tab:mantel}
\\scriptsize
\\setlength{\\tabcolsep}{3.2pt}
\\begin{tabular}{@{}p{3.9cm}cccccccc@{}}
\\toprule
 & \\multicolumn{4}{c}{All 53 Core Units (1,378 pairs)} & \\multicolumn{4}{c}{46 Homeland Europe (1,035 pairs)} \\\\
\\cmidrule(lr){2-5} \\cmidrule(lr){6-9}
Distance Matrix Pair & $r$ & $p$ & $r\\mid\\ln\\text{km}$ & $p$ & $r$ & $p$ & $r\\mid\\ln\\text{km}$ & $p$ \\\\
\\midrule
${row("Nature (2) vs.\\ Nurture (12, RED)", mA.nat_nurRed, mH.nat_nurRed)}
${row("Nature (2) vs.\\ Nurture (12, Equal)", mA.nat_nurEq, mH.nat_nurEq)}
${row("Genetics ($\\sqrt{F_{\\mathrm{ST}}}$) vs.\\ Nurture (12, RED)", mA.gen_nurRed, mH.gen_nurRed)}
${row("Genetics ($\\sqrt{F_{\\mathrm{ST}}}$) vs.\\ Geographic desc.", mA.gen_gd, mH.gen_gd)}
${row("Genetics ($\\sqrt{F_{\\mathrm{ST}}}$) vs.\\ $\\ln(1+\\text{km})$", mA.gen_lnKm, mH.gen_lnKm)}
${row("Nurture (12, RED) vs.\\ $\\ln(1+\\text{km})$", mA.nurRed_lnKm, mH.nurRed_lnKm)}
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} One-tailed permutation $p$-values from 1,000 simultaneous row/column permutations (Smouse, Long \\& Sokal 1986). Homeland European units ($n=46$) exclude overseas settler societies (\\texttt{USA, CAN, QUE, AUS, NZL}) and Hebraic populations (\\texttt{ISR, ASH}). Within Europe proper, controlling for log great-circle distance eliminates the statistical significance of both Nature--Nurture ($r = 0.046$, $p = 0.274$) and Genetics--Nurture ($r = 0.094$, $p = 0.136$) correspondence. Across all 53 units, partial correlations remain strong ($r = 0.438$, $p \\le 0.001$) because overseas settler and diaspora populations jointly transported ancestry and institutions across oceans.
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tab4_mantel.tex`, tex);
}

// =========================================================================
// TABLE 5: Comprehensive Robustness & Counterfactual Tests (M3a Primary)
// =========================================================================
{
  const nullRow = `Null permutation model (1,000 draws) & --- & ${R.nullSummary.sil.mean.toFixed(4)} & ${R.nullSummary.coph.mean.toFixed(4)} & --- & Obs.\\ beats null ($p=${R.nullSummary.sil.p.toFixed(3)}$; 95th pct=${R.nullSummary.sil.p95.toFixed(3)}) \\\\`;
  const rows = R.robustness.map(r => {
    let note = r.note || (r.nMoved === 0 ? "Exact match" : (r.moved.length <= 4 ? `Moved: ${r.moved.join(", ")}` : `${r.nMoved} units shifted`));
    if (r.label.startsWith("Leave-one-facet-out")) note = "12/14 exact; dropping art or cal shifts Central/Baltic rim";
    if (r.label.startsWith("Drop 4 church")) note = "9 Central/Baltic units shift to East";
    if (r.label.startsWith("Outer-rim")) note = "At $k=3$, splits Christendom (52) vs.\\ Rim (4); ISR $z: 4.35 \\to 2.73$";
    return `${texEsc(r.label)} & ${r.ari.toFixed(3)} & ${r.sil.toFixed(4)} & ${r.coph.toFixed(4)} & ${r.nMoved} & ${note} \\\\`;
  }).join("\n");

  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{Robustness, Counterfactual, and Validity Tests on the Primary 14-Facet Model (M3a)}
\\label{tab:robustness}
\\scriptsize
\\setlength{\\tabcolsep}{2.8pt}
\\begin{tabular}{@{}p{4.6cm}ccccp{4.7cm}@{}}
\\toprule
Perturbation / Specification Test & ARI & Sil. & Coph. & Mv. & Substantive Outcome \\\\
\\midrule
Primary M3a headline (14 facets, UPGMA, RED) & 1.000 & ${R.M3a.sil.toFixed(4)} & ${R.M3a.coph.toFixed(4)} & 0 & 38 West, 13 East, 2 Outliers (0 unresolved) \\\\
${nullRow}
\\midrule
${rows}
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} ARI is the Adjusted Rand Index (Hubert \\& Arabie 1985) relative to the M3a headline partition. In the 58-unit outer-rim boundary test, the top macro-cut ($k=3$) separates all 52 Christian-heritage units (including Georgia and Armenia) from the 4-unit Levantine--Anatolian--Balkan non-Christian rim (\\texttt{TUR, LBN, ISR, ALB}) plus outliers (\\texttt{ASH, MAR}); within the 52-unit Christian-heritage branch, the Latin West ($n=38$) vs.\\ Byzantine East split remains completely intact (and in 13-facet M1 at $k=3$, all 51 non-outlier core units match at $\\text{ARI}=1.000$). Recomputing MAD outliers inside each of the 300 bootstrap draws yields ${R.M3a.exactFreeOut}/300 exact draws (vs.\\ ${R.M3a.exact}/300 with fixed outliers) and an identical consensus partition.
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tab5_robustness.tex`, tex);
}

// =========================================================================
// TABLE 6: Outer-Rim (58-Unit) Nearest-Neighbour Distances & Outlier Z-Scores
// =========================================================================
{
  const clName = { 0: "Christendom (W/E)", 1: "Rim (TUR/LBN/ISR/ALB)", 2: "Outlier" };
  const rows = R.outerTable.map(x => {
    const z53 = x.z53 !== null ? x.z53.toFixed(2) : "---";
    const nns = x.nn.map(y => `\\texttt{${y.code}} (${y.d.toFixed(3)})`).join(", ");
    return `\\texttt{${x.code}} & ${z53} & ${x.z58.toFixed(2)} & ${clName[x.cluster58]} & ${nns} \\\\`;
  }).join("\n");

  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{Outer-Rim Boundary Test (58 Units, 14 Facets): Outlier $z$-Scores and Nearest Neighbours}
\\label{tab:outer}
\\scriptsize
\\setlength{\\tabcolsep}{3.5pt}
\\begin{tabular}{@{}lcclp{6.8cm}@{}}
\\toprule
Unit & $z_{53}$ & $z_{58}$ & 58-Unit Branch ($k=3$) & Four Nearest Neighbours (Gower Distance) \\\\
\\midrule
${rows}
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} $z_{53}$ and $z_{58}$ denote robust MAD-standardized mean-distance outlier scores in the 53-unit core frame and 58-unit expanded frame (flagged as outliers at $z > 3.5$). Including circum-Mediterranean and Caucasus neighbours drops Israel's outlier score from $4.35$ to $2.73$ (pairing closest to Lebanon at $0.283$), links Georgia and Armenia directly to Orthodox Eastern Europe, and leaves the Ashkenazi diaspora as an extreme statistical outlier ($z = 6.87$).
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tab6_outer_rim.tex`, tex);
}

// =========================================================================
// APPENDIX TABLE A1: All 53 Core Units — Cluster, Support, Silhouette, z
// =========================================================================
{
  const cwLbl = { 0: "West", 1: "East", 2: "Hebraic" };
  const sub9Map = {};
  R.M3a.sub9.forEach(g => g.codes.forEach(c => { sub9Map[c] = g.id; }));
  const sortedU = [...R.M3a.units].sort((a, b) => a.cw - b.cw || b.supp - a.supp);
  // Two-column compact layout (27 left + 26 right) so it fits cleanly on 1 single appendix page!
  const half = Math.ceil(sortedU.length / 2);
  const rows = [];
  for (let i = 0; i < half; i++) {
    const L = sortedU[i], Rt = sortedU[i + half];
    const fmt = u => u ? `\\texttt{${u.code}} & ${texEsc(u.name)} & ${cwLbl[u.cw]} & ${Math.round(100 * u.supp)}\\% & ${u.sil.toFixed(2)} & ${u.z.toFixed(2)}` : " & & & & & ";
    rows.push(`${fmt(L)} & ${fmt(Rt)} \\\\`);
  }
  const tex = `\\begin{table}[!htbp]
\\centering
\\begin{threeparttable}
\\caption{Complete 53-Unit Directory: Macro-Cluster Assignment, Bootstrap Support, Silhouette Width, and Outlier $z$-Score (M3a)}
\\label{tab:units_all}
\\tiny
\\setlength{\\tabcolsep}{2.4pt}
\\begin{tabular}{@{}llcccc|llcccc@{}}
\\toprule
Code & Region & Cluster & Supp. & Sil. & $z$ & Code & Region & Cluster & Supp. & Sil. & $z$ \\\\
\\midrule
${rows.join("\n")}
\\bottomrule
\\end{tabular}
\\begin{tablenotes}[flushleft]
\\footnotesize
\\item \\textit{Notes:} Supp.\\ is the share of 300 facet-resampling bootstrap draws placing the unit in its headline macro-cluster (outliers \\texttt{ISR} and \\texttt{ASH} are set aside at $z > 3.5$). Minimum non-outlier bootstrap support is 53\\% (Croatia); zero units are unresolved ($<50\\%$).
\\end{tablenotes}
\\end{threeparttable}
\\end{table}
`;
  fs.writeFileSync(`${OUT_DIR}/tabA1_units.tex`, tex);
}

console.log("Generated all 7 LaTeX tables cleanly in paper/manuscript/tables/!");
