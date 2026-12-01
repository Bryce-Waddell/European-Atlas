import fs from "fs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gn = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const eaVarLines = fs.readFileSync("paper/replication/data/ea_variables.csv", "utf8").trim().split(/\r?\n/);

const varMeta = {};
for (const l of eaVarLines.slice(1)) {
  const m = l.match(/^EA0*(\d+),([^,]+),([^,]+),/);
  if (m) varMeta["v" + m[1]] = { id: "EA" + String(m[1]).padStart(3, "0"), cat: m[2], title: m[3].replace(/^"|"$/g, "") };
}

const ISO = {
  ISL: "ISL", NOR: "NOR", SWE: "SWE", FIN: "FIN", DEN: "DNK", EST: "EST", LAT: "LVA", LIT: "LTU",
  RUS: "RUS", BLR: "BLR", POL: "POL", IRL: "IRL", ULS: "GBR", SCO: "GBR", ENG: "GBR", NLD: "NLD",
  BEL: "BEL", LUX: "LUX", FRA: "FRA", NGR: "DEU", RHI: "DEU", SWA: "DEU", BAV: "DEU", SUI: "CHE",
  AUT: "AUT", BOH: "CZE", SLK: "SVK", HUN: "HUN", ROM: "ROU", MOL: "MDA", UKR: "UKR", GAL: "UKR",
  POR: "PRT", ESP: "ESP", NIT: "ITA", MEZ: "ITA", SAR: "ITA", SLO: "SVN", CRO: "HRV", BOS: "BIH",
  SRB: "YUG", MNE: "YUG", ALB: "ALB", MAC: "MKD", BUL: "BGR", GRE: "GRC",
  USA: "USA", CAN: "CAN", QUE: "CAN", AUS: "AUS", NZL: "AUS", ISR: null, ASH: null,
};
const byIso = Object.fromEntries(gn.rows.map(r => [r.isocode, r]));
const codes = A.R.map(r => r[0]);
const N = codes.length;

// Group non-missing columns per EA variable
const groups = {};
gn.vnames.forEach((vn, i) => {
  const m = vn.match(/^v(\d+)_grp(\d+)$/);
  if (!m) return;
  const k = "v" + m[1];
  const lbl = gn.vlabels[i] || "";
  if (/missing data|insufficient information|not coded|no data/i.test(lbl)) return;
  (groups[k] ||= []).push(vn);
});

const KII_VARS = new Set(["v8", "v9", "v15", "v25", "v43"]);
const MAR_VARS = new Set(["v6", "v11", "v12"]);

// Compute pairwise TVD vectors for all variables with cov >= 40/53
const tvdVecs = {};
const summary = [];
for (const [k, cols] of Object.entries(groups)) {
  const dists = {};
  let cov = 0;
  for (const c of codes) {
    const iso = ISO[c];
    const row = iso ? byIso[iso] : null;
    if (!row) continue;
    const vals = cols.map(col => Number(row[col]) || 0);
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum > 0.5) { dists[c] = vals.map(v => v / sum); cov++; }
  }
  if (cov < 40) continue;
  const vec = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const a = dists[codes[i]], b = dists[codes[j]];
    if (!a || !b) { vec.push(NaN); continue; }
    let tvd = 0; for (let t = 0; t < cols.length; t++) tvd += Math.abs(a[t] - b[t]);
    vec.push(0.5 * tvd);
  }
  const finite = vec.filter(Number.isFinite);
  const mn = finite.reduce((a, b) => a + b, 0) / finite.length;
  const sd = Math.sqrt(finite.reduce((a, b) => a + (b - mn) ** 2, 0) / finite.length);
  tvdVecs[k] = vec;
  const tag = KII_VARS.has(k) ? "[IN KII19]" : (MAR_VARS.has(k) ? "[IN ea_mar]" : "");
  summary.push({ k, cov, mn, sd, tag, cat: varMeta[k]?.cat || "", title: varMeta[k]?.title || "" });
}

summary.sort((a, b) => Number(a.k.slice(1)) - Number(b.k.slice(1)));
console.log(`=== ALL D-PLACE EA VARIABLES WITH COVERAGE >= 40/53 (${summary.length} vars) ===`);
for (const x of summary) {
  if (x.sd < 0.08) continue;
  console.log(`${x.k.padEnd(4)} cov=${x.cov}/53 mean=${x.mn.toFixed(3)} sd=${x.sd.toFixed(3)} ${x.tag.padEnd(11)} | ${x.cat.padEnd(22)} | ${x.title}`);
}

// Helper: Pearson correlation & Spearman-Brown reliability for any multi-variable domain
function corr(x, y) {
  let sx = 0, sy = 0, c = 0;
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) { sx += x[i]; sy += y[i]; c++; }
  if (c < 10) return NaN;
  const mx = sx / c, my = sy / c;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) {
    const a = x[i] - mx, b = y[i] - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : NaN;
}

function evalDomain(name, vars) {
  const avail = vars.filter(v => tvdVecs[v]);
  if (avail.length < 2) { console.log(`  ${name}: insufficient vars`); return; }
  const rs = [];
  for (let i = 0; i < avail.length; i++) for (let j = i + 1; j < avail.length; j++) {
    const r = corr(tvdVecs[avail[i]], tvdVecs[avail[j]]);
    if (Number.isFinite(r)) rs.push(r);
  }
  const rbar = rs.reduce((a, b) => a + b, 0) / rs.length;
  const k = avail.length;
  const sb = (k * rbar) / (1 + (k - 1) * rbar);
  // Unit coverage (at least one var observed)
  const covs = avail.map(v => summary.find(s => s.k === v)?.cov || 0);
  console.log(`  ${name.padEnd(42)} vars=[${avail.join(",")}] | minCov=${Math.min(...covs)}/53 | rbar=${rbar.toFixed(3)} | rho_SB=${sb.toFixed(3)} ${sb >= 0.70 ? "<<< PASS" : ""}`);
}

console.log("\n=== CANDIDATE NON-OVERLAPPING D-PLACE EA DOMAINS (SPEARMAN-BROWN SCREEN) ===");
evalDomain("1. Ancestral Marriage & Res (ADMITTED)", ["v6", "v11", "v12"]);
evalDomain("2. Ancestral Subsistence (v1-v5)", ["v1", "v2", "v3", "v4", "v5"]);
evalDomain("3. Subsistence + Ag/Animal (v1-5,28,39,40)", ["v1", "v2", "v3", "v4", "v5", "v28", "v39", "v40"]);
evalDomain("4. Property Inheritance (v74-v77)", ["v74", "v75", "v76", "v77"]);
evalDomain("5. Real+Movable Inheritance (v74,v76)", ["v74", "v76"]);
evalDomain("6. Inheritance Dist (v75,v77)", ["v75", "v77"]);
evalDomain("7. Vernacular Housing (v79-v84)", ["v79", "v80", "v81", "v82", "v83", "v84"]);
evalDomain("8. Housing Plan+Roof+Wall (v80,v81,v82)", ["v80", "v81", "v82"]);
evalDomain("9. Settlement & Politics (v30-33,66,70)", ["v30", "v31", "v32", "v33", "v66", "v70"]);
evalDomain("10. Craft Specialization (v44-49)", ["v44", "v45", "v46", "v47", "v48", "v49"]);
evalDomain("11. Gendered Labour (v50-54)", ["v50", "v51", "v52", "v53", "v54"]);
evalDomain("12. Kinship Terms & Marriage (v6,11,12,27)", ["v6", "v11", "v12", "v27"]);
evalDomain("13. Political Succession & High Gods (v33,34,72)", ["v33", "v34", "v72"]);
evalDomain("14. Games & Expressive (v35,v36,v37)", ["v35", "v36", "v37"]);
