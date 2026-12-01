import fs from "fs";

const atlas = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const gnBase = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_baseline.json", "utf8"));
const gnByIso = new Map(gnEE.rows.map(r => [r.isocode, r]));

// Check all European-looking ISO codes in GN2018 (especially Balkans / microstates)
const allIsos = gnEE.rows.map(r => r.isocode).sort();
console.log("GN2018 Balkans/Europe check:", ["SRB","MNE","SCG","YUG","MKD","BIH","HRV","SVN","ALB","BGR","ROU","MDA","LUX","MLT","CYP","ISL","ISR","UKR","BLR","RUS","EST","LVA","LTU"].filter(c => gnByIso.has(c)).join(", "));
console.log("Missing from that check:", ["SRB","MNE","SCG","YUG","MKD","BIH","HRV","SVN","ALB","BGR","ROU","MDA","LUX","MLT","CYP","ISL","ISR","UKR","BLR","RUS","EST","LVA","LTU"].filter(c => !gnByIso.has(c)).join(", "));

const ISO3_MAP = {
  ISL:"ISL", NOR:"NOR", SWE:"SWE", FIN:"FIN", DEN:"DNK",
  EST:"EST", LAT:"LVA", LIT:"LTU",
  RUS:"RUS", BLR:"BLR", POL:"POL",
  IRL:"IRL", ULS:"GBR", SCO:"GBR", ENG:"GBR",
  NLD:"NLD", BEL:"BEL", LUX:"LUX",
  NGR:"DEU", RHI:"DEU", SWA:"DEU", BAV:"DEU",
  BOH:"CZE", SLK:"SVK", GAL:"UKR", UKR:"UKR",
  FRA:"FRA", SUI:"CHE", AUT:"AUT", HUN:"HUN",
  ROM:"ROU", MOL:"MDA",
  POR:"PRT", ESP:"ESP", NIT:"ITA", MEZ:"ITA", SAR:"ITA",
  SLO:"SVN", CRO:"HRV", BOS:"BIH",
  SRB: gnByIso.has("SRB") ? "SRB" : (gnByIso.has("SCG") ? "SCG" : "YUG"),
  MNE: gnByIso.has("MNE") ? "MNE" : (gnByIso.has("SCG") ? "SCG" : "YUG"),
  MAC:"MKD", ALB:"ALB", BUL:"BGR", GRE:"GRC",
  USA:"USA", CAN:"CAN", QUE:"CAN", AUS:"AUS", NZL:"NZL",
  ISR:"ISR", ASH: null,
  TUR:"TUR", GEO:"GEO", ARM:"ARM", LBN:"LBN", MAR:"MAR",
};

const coreUnits = atlas.R.map(d => d[0]);
const outerUnits = atlas.OUTER5.R.map(d => d[0]);
const uniqueCoreIsos = [...new Set(coreUnits.map(u => ISO3_MAP[u]).filter(c => c && gnByIso.has(c)))];
console.log(`\nMapped ${coreUnits.filter(u => ISO3_MAP[u] && gnByIso.has(ISO3_MAP[u])).length}/53 core units (${uniqueCoreIsos.length} unique sovereign ISO3s); missing: ${coreUnits.filter(u => !ISO3_MAP[u] || !gnByIso.has(ISO3_MAP[u])).join(", ")}`);
console.log(`Mapped ${outerUnits.filter(u => ISO3_MAP[u] && gnByIso.has(ISO3_MAP[u])).length}/5 outer units`);

// Check specific high-interest EA variables across ALL 53 core units
const varCols = new Map();
gnEE.vnames.forEach((vn, i) => {
  const m = vn.match(/^(v\d+)_grp(\d+)$/);
  if (m) {
    if (!varCols.has(m[1])) varCols.set(m[1], []);
    varCols.get(m[1]).push({ col: vn, grp: Number(m[2]), label: gnEE.vlabels[i] });
  }
});

// Check v1..v5, v6, v8, v9, v11, v12, v15, v21, v25, v27, v28, v30, v31, v32, v33, v34, v39, v40, v42, v43, v50..v54, v66, v70, v74, v75, v76, v77, v78, v79, v80, v81
const checkVars = ["v1","v2","v3","v4","v5","v6","v8","v9","v11","v12","v15","v21","v25","v27","v28","v30","v31","v32","v33","v34","v39","v40","v42","v43","v50","v51","v52","v53","v54","v66","v67","v70","v74","v75","v76","v77","v78","v79","v80","v81"];
console.log("\nVar  | Cov(/41 iso) | Cov(/53 units) | MeanValid | MeanTVD | Missing ISOs");
for (const vid of checkVars) {
  const cols = varCols.get(vid);
  if (!cols) { console.log(`${vid.padEnd(4)} | NOT IN GN2018`); continue; }
  const missCol = cols.find(c => /missing|insufficient|no data|not coded/i.test(c.label));
  const validCols = cols.filter(c => c !== missCol);
  let covIso = 0, sumValid = 0;
  const dists = [], missIsos = [];
  for (const iso of uniqueCoreIsos) {
    const row = gnByIso.get(iso);
    let vs = 0; const vec = [];
    for (const c of validCols) { const v = row[c.col] ?? 0; vec.push(v); vs += v; }
    if (vs >= 0.5) { covIso++; sumValid += vs; dists.push(vec.map(x => x / vs)); }
    else missIsos.push(iso);
  }
  let covU = 0;
  for (const u of coreUnits) {
    const iso = ISO3_MAP[u]; if (!iso || !gnByIso.has(iso)) continue;
    const row = gnByIso.get(iso);
    let vs = 0; for (const c of validCols) vs += (row[c.col] ?? 0);
    if (vs >= 0.5) covU++;
  }
  let sTvd = 0, nP = 0;
  for (let a = 0; a < dists.length; a++) for (let b = a + 1; b < dists.length; b++) {
    let l1 = 0; for (let k = 0; k < dists[a].length; k++) l1 += Math.abs(dists[a][k] - dists[b][k]);
    sTvd += 0.5 * l1; nP++;
  }
  console.log(`${vid.padEnd(4)} | ${String(covIso).padStart(2)}/${uniqueCoreIsos.length}        | ${String(covU).padStart(2)}/53          | ${(100*(covIso?sumValid/covIso:0)).toFixed(0).padStart(8)}% | ${(nP?sTvd/nP:0).toFixed(3).padStart(7)} | ${missIsos.join(",")}`);
}

// Inspect sample values for FRA, DEU, GBR, ITA, RUS, SRB/SCG, GRC, SWE, ISL, POL, ISR, USA, TUR on key variables!
console.log("\n=== Sample Country Values in GN2018 EE+Sib (Subsistence v1-v5 means & v6, v12, v30, v33, v66, v74, v75) ===");
const MID = [0.025, 0.105, 0.205, 0.305, 0.405, 0.505, 0.605, 0.705, 0.805, 0.93];
function subMean(row, vid) {
  const cols = varCols.get(vid);
  let s = 0, w = 0;
  cols.forEach((c, idx) => { const v = row[c.col] ?? 0; s += v * MID[idx]; w += v; });
  return w > 0 ? s / w : NaN;
}
function topCat(row, vid) {
  const cols = varCols.get(vid);
  const missCol = cols.find(c => /missing|insufficient|no data|not coded/i.test(c.label));
  const validCols = cols.filter(c => c !== missCol);
  let best = null, bv = -1, vs = 0;
  for (const c of validCols) { const v = row[c.col] ?? 0; vs += v; if (v > bv) { bv = v; best = c.label.replace(/^v\d+==/, ""); } }
  return vs >= 0.5 ? `${best.slice(0,22)}(${Math.round(100*bv/vs)}%)` : "MISS";
}
for (const iso of ["ISL","NOR","SWE","GBR","FRA","DEU","ITA","ESP","POL","CZE","HUN","ROU","RUS","UKR","GRC","ALB","SCG","BGR","USA","ISR","TUR","GEO","ARM"]) {
  const r = gnByIso.get(iso);
  if (!r) { console.log(iso, "NOT FOUND"); continue; }
  const s1=subMean(r,"v1"), s2=subMean(r,"v2"), s3=subMean(r,"v3"), s4=subMean(r,"v4"), s5=subMean(r,"v5");
  console.log(
    `${iso} | sub[G/H/F/A/Ag]=${(100*s1).toFixed(0)}/${(100*s2).toFixed(0)}/${(100*s3).toFixed(0)}/${(100*s4).toFixed(0)}/${(100*s5).toFixed(0)} | ` +
    `v6=${topCat(r,"v6").padEnd(27)} | v12=${topCat(r,"v12").padEnd(20)} | v33=${topCat(r,"v33").padEnd(20)} | v74=${topCat(r,"v74").padEnd(18)} | v75=${topCat(r,"v75")}`
  );
}
