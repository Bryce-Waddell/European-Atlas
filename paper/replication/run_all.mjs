import fs from "fs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const gnWES = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib_wes.json", "utf8"));
const gnBase = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_baseline.json", "utf8"));

const R = A.R, I = A.I, N = R.length; // 53
const codes = R.map(d => d[0]);
const names = Object.fromEntries(R.map(d => [d[0], d[1]]));
const IDX = Object.fromEntries(codes.map((c, i) => [c, i]));
const PAIRS = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push([i, j]);
const allIdx = Array.from({ length: N }, (_, k) => k);

// =========================================================================
// Core Mathematical Primitives
// =========================================================================
function sq(n = N) { return Array.from({ length: n }, () => new Float64Array(n)); }
function mean(a) { let s = 0, c = 0; for (let k = 0; k < a.length; k++) if (a[k] === a[k]) { s += a[k]; c++; } return c ? s / c : NaN; }
function sdev(a) { const m = mean(a); let s = 0, c = 0; for (let k = 0; k < a.length; k++) if (a[k] === a[k]) { s += (a[k] - m) ** 2; c++; } return Math.sqrt(s / c); }
function corr(a, b) {
  let ma = 0, mb = 0, c = 0;
  for (let k = 0; k < a.length; k++) if (a[k] === a[k] && b[k] === b[k]) { ma += a[k]; mb += b[k]; c++; }
  if (c < 3) return NaN; ma /= c; mb /= c;
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < a.length; k++) if (a[k] === a[k] && b[k] === b[k]) {
    const da = a[k] - ma, db = b[k] - mb; x += da * db; y += da * da; z += db * db;
  }
  return (y > 0 && z > 0) ? x / Math.sqrt(y * z) : NaN;
}
function partialCorr(a, b, z) {
  const rab = corr(a, b), raz = corr(a, z), rbz = corr(b, z);
  const den = Math.sqrt(Math.max(0, 1 - raz * raz) * Math.max(0, 1 - rbz * rbz));
  return den > 0 ? (rab - raz * rbz) / den : NaN;
}
function hellPct(p, q) { let s = 0; for (let k = 0; k < p.length; k++) s += (Math.sqrt(p[k] / 100) - Math.sqrt(q[k] / 100)) ** 2; return Math.sqrt(s / 2); }
function hellProb(p, q) { let s = 0; for (let k = 0; k < p.length; k++) s += (Math.sqrt(Math.max(0, p[k])) - Math.sqrt(Math.max(0, q[k]))) ** 2; return Math.sqrt(s / 2); }
function tvd(p, q) { let s = 0; for (let k = 0; k < p.length; k++) s += Math.abs(p[k] - q[k]); return 0.5 * s; }
function ovl(a, b) { let o = 0; for (const k in a) o += Math.min(a[k], b[k] || 0); return Math.max(0, 1 - o); }
function ruz(x, y) { let mn = 0, mx = 0; const s = new Set([...Object.keys(x || {}), ...Object.keys(y || {})]); for (const k of s) { const a = (x && x[k]) || 0, b = (y && y[k]) || 0; mn += Math.min(a, b); mx += Math.max(a, b); } return mx ? 1 - mn / mx : 0; }
const TREEH = {}; for (const t of Object.keys(A.TREES)) { const T = A.TREES[t], H = { root: 1 }; for (const k of Object.keys(T)) H[k] = T[k][1]; TREEH[t] = H; }
function treeD(t, p, q) {
  if (!p || !q) return NaN; const T = A.TREES[t], H = TREEH[t], P = {}, Q = {};
  const up = (m, M) => { for (const k in m) { let n = k; while (n !== "root") { M[n] = (M[n] || 0) + m[k]; n = T[n][0]; } } };
  up(p, P); up(q, Q); let s = 0;
  for (const v of Object.keys(T)) { const a = P[v] || 0, b = Q[v] || 0; if (a !== b) { const e = (T[v][0] === "root" ? 1 : H[T[v][0]]) - H[v]; s += e * Math.abs(a - b); } }
  return s / 2;
}
function relSplit(r) { const o = {}; for (const k in r) { if (k === "gcath") { o.cath = (o.cath || 0) + r[k] / 2; o.orth = (o.orth || 0) + r[k] / 2; } else o[k] = (o[k] || 0) + r[k]; } return o; }
function dCat(f, a, b) {
  if (a === b) return 0;
  if (f === "gd") { const X = a.split("|"), Y = b.split("|"); const db = X[0] === Y[0] ? 0 : (A.BFAM[X[0]] === A.BFAM[Y[0]] ? 0.5 : 1); return 0.75 * db + 0.25 * (X[1] === Y[1] ? 0 : 1); }
  if (f === "art") { const v = A.ARTD[a + "|" + b]; return v !== undefined ? v : A.ARTD[b + "|" + a]; }
  const h = A.HALF[f] || []; return (h.includes(a + "|" + b) || h.includes(b + "|" + a)) ? 0.5 : 1;
}
function sb(r, k) { return k * r / (1 + (k - 1) * r); }

// =========================================================================
// Build 13 Base Facets (53 Core Units)
// =========================================================================
function buildBaseD(ashCivMissing = false) {
  const d = {};
  const genM = sq(); let mxGen = 0, kk = 0;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const sqf = Math.sqrt(Math.max(0, A.GEN.F[kk++] / A.GEN.scale)); genM[i][j] = genM[j][i] = sqf; if (sqf > mxGen) mxGen = sqf; }
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { genM[i][j] /= mxGen; genM[j][i] /= mxGen; }
  d.gen = genM;
  d.food = sq(); d.cal = sq();
  for (const [i, j] of PAIRS) {
    const a = A.FOOD[codes[i]], b = A.FOOD[codes[j]];
    d.food[i][j] = d.food[j][i] = (a && b) ? (hellPct(a.drink, b.drink) + hellPct(a.fat, b.fat) + hellPct(a.staple, b.staple) + hellPct(a.protein, b.protein)) / 4 : NaN;
    const x = A.CAL[codes[i]], y = A.CAL[codes[j]];
    d.cal[i][j] = d.cal[j][i] = ruz(A.HOL[codes[i]], A.HOL[codes[j]]) / 2 + (ovl(x[0], y[0]) + ovl(x[1], y[1])) / 4;
  }
  const indParts = {};
  for (const f of ["fam", "learn", "civ", "ind"]) {
    const cols = A.IND[f].map(([label, valMap]) => {
      const vals = {}; let mn = Infinity, mx = -Infinity;
      for (const c of codes) {
        if (ashCivMissing && f === "civ" && c === "ASH") continue;
        const v = valMap[c];
        if (v !== null && v !== undefined && Number.isFinite(v)) { vals[c] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
      }
      const M = sq();
      for (const [i, j] of PAIRS) M[i][j] = M[j][i] = (vals[codes[i]] !== undefined && vals[codes[j]] !== undefined && mx > mn) ? Math.abs(vals[codes[i]] - vals[codes[j]]) / (mx - mn) : NaN;
      return { label, M, count: Object.keys(vals).length };
    });
    indParts[f] = cols;
    const M = sq();
    for (const [i, j] of PAIRS) {
      let s = 0, c = 0; for (const col of cols) { const x = col.M[i][j]; if (x === x) { s += x; c++; } }
      M[i][j] = M[j][i] = c ? s / c : NaN;
    }
    d[f] = M;
  }
  for (const f of ["gd", "lang", "scr", "con", "leg", "art"]) {
    const M = sq();
    for (const [i, j] of PAIRS) {
      const a = R[i], b = R[j]; let v;
      if (f === "con") v = treeD("rel", relSplit(A.REL[a[0]]), relSplit(A.REL[b[0]]));
      else if (f === "scr") v = treeD("scr", A.SCRC[a[I.scr]], A.SCRC[b[I.scr]]);
      else if (f === "lang") v = treeD("lang", A.LANG[a[0]], A.LANG[b[0]]);
      else if (f === "leg") v = treeD("leg", A.LEGC[a[0]], A.LEGC[b[0]]);
      else v = dCat(f, a[I[f]], b[I[f]]);
      M[i][j] = M[j][i] = v;
    }
    d[f] = M;
  }
  return { d, indParts, mxGen };
}

// =========================================================================
// Build D-PLACE Ethnographic Atlas / Giuliano-Nunn (2018) Matrices
// =========================================================================
const ISO3_MAP = {
  ISL:"ISL", NOR:"NOR", SWE:"SWE", FIN:"FIN", DEN:"DNK", EST:"EST", LAT:"LVA", LIT:"LTU",
  RUS:"RUS", BLR:"BLR", POL:"POL", IRL:"IRL", ULS:"GBR", SCO:"GBR", ENG:"GBR", NLD:"NLD", BEL:"BEL", LUX:"LUX",
  NGR:"DEU", RHI:"DEU", SWA:"DEU", BAV:"DEU", BOH:"CZE", SLK:"SVK", GAL:"UKR", UKR:"UKR",
  FRA:"FRA", SUI:"CHE", AUT:"AUT", HUN:"HUN", ROM:"ROU", MOL:"MDA", POR:"PRT", ESP:"ESP",
  NIT:"ITA", MEZ:"ITA", SAR:"ITA", SLO:"SVN", CRO:"HRV", BOS:"BIH", SRB:"YUG", MNE:"YUG", MAC:"MKD", ALB:"ALB", BUL:"BGR", GRE:"GRC",
  USA:"USA", CAN:"CAN", QUE:"CAN", AUS:"AUS", NZL:"NZL", ISR:"ISR", ASH: null,
  TUR:"TUR", GEO:"GEO", ARM:"ARM", LBN:"LBN", MAR:"MAR",
};
const MID = [0.025, 0.105, 0.205, 0.305, 0.405, 0.505, 0.605, 0.705, 0.805, 0.93];
function buildDplace(gnData, unitCodes, cleanArtifacts = true) {
  const n = unitCodes.length, pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  const byIso = new Map(gnData.rows.map(r => [r.isocode, r]));
  const varCols = new Map();
  gnData.vnames.forEach((vn, i) => {
    const m = vn.match(/^(v\d+)_grp(\d+)$/);
    if (m) { if (!varCols.has(m[1])) varCols.set(m[1], []); varCols.get(m[1]).push({ col: vn, grp: Number(m[2]), label: gnData.vlabels[i] }); }
  });
  const getRow = u => {
    if (cleanArtifacts && u === "ISR") return null;
    if (cleanArtifacts && u === "NZL") return byIso.get("AUS");
    const iso = ISO3_MAP[u]; return iso ? byIso.get(iso) || null : null;
  };
  const getVec = (u, vid) => {
    const r = getRow(u); if (!r) return null;
    const cols = varCols.get(vid); if (!cols) return null;
    const miss = cols.find(c => /missing|insufficient|no data|not coded/i.test(c.label));
    const vc = cols.filter(c => c !== miss);
    let vs = 0; const vec = []; for (const c of vc) { const v = r[c.col] ?? 0; vec.push(v); vs += v; }
    return vs >= 0.5 ? vec.map(x => x / vs) : null;
  };
  const getSub5 = u => {
    const r = getRow(u); if (!r) return null;
    const vals = ["v1", "v2", "v3", "v4", "v5"].map(vid => {
      const cols = varCols.get(vid); let s = 0, w = 0;
      cols.forEach((c, idx) => { const v = r[c.col] ?? 0; s += v * MID[idx]; w += v; });
      return w >= 0.5 ? s / w : NaN;
    });
    if (vals.some(x => x !== x)) return null;
    const tot = vals.reduce((a, b) => a + b, 0); return vals.map(x => x / tot);
  };
  const tvdM = vid => { const vecs = unitCodes.map(u => getVec(u, vid)); const M = sq(n); for (const [i, j] of pairs) M[i][j] = M[j][i] = (vecs[i] && vecs[j]) ? tvd(vecs[i], vecs[j]) : NaN; return M; };
  const ordM = vid => {
    const vals = unitCodes.map(u => { const v = getVec(u, vid); if (!v) return NaN; let s = 0; v.forEach((p, idx) => { s += p * idx; }); return s / Math.max(1, v.length - 1); });
    const ok = vals.filter(x => x === x), sp = Math.max(...ok) - Math.min(...ok);
    const M = sq(n); for (const [i, j] of pairs) M[i][j] = M[j][i] = (vals[i] === vals[i] && vals[j] === vals[j] && sp > 0) ? Math.abs(vals[i] - vals[j]) / sp : NaN; return M;
  };
  const avgM = ms => { const M = sq(n); for (const [i, j] of pairs) { let s = 0, c = 0; for (const m of ms) if (m[i][j] === m[i][j]) { s += m[i][j]; c++; } M[i][j] = M[j][i] = c ? s / c : NaN; } return M; };
  const sub5 = (() => { const vecs = unitCodes.map(getSub5); const M = sq(n); for (const [i, j] of pairs) M[i][j] = M[j][i] = (vecs[i] && vecs[j]) ? hellProb(vecs[i], vecs[j]) : NaN; return M; })();
  const v6 = tvdM("v6"), v11 = tvdM("v11"), v12 = tvdM("v12"), v28 = tvdM("v28"), v42 = tvdM("v42");
  const marRes = avgM([v6, v11, v12]);
  const subAll = avgM([sub5, v28, v42]);
  const socPolParts = [tvdM("v30"), ordM("v31"), ordM("v32"), ordM("v33"), tvdM("v66"), tvdM("v70")];
  const socPol = avgM(socPolParts);
  const genderParts = [tvdM("v50"), tvdM("v51"), tvdM("v52"), tvdM("v53"), tvdM("v54")];
  const gender = avgM(genderParts);
  const sbParts = ms => {
    const vs = ms.map(M => pairs.map(([i, j]) => M[i][j]));
    let s = 0, c = 0; for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) { const r = corr(vs[a], vs[b]); if (r === r) { s += r; c++; } }
    const rbar = c ? s / c : NaN; return { rbar, rho: sb(rbar, ms.length) };
  };
  const cov = M => { let ok = 0; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) if (i !== j && M[i][j] === M[i][j]) { ok++; break; } } return ok; };
  return {
    v6, v11, v12, sub5, subAll, marRes, socPol, gender,
    rel: {
      marRes: sbParts([v6, v11, v12]),
      sub5: sbParts([ordM("v3"), ordM("v4"), ordM("v5")]),
      subAll: sbParts([sub5, v28, v42]),
      socPol: sbParts(socPolParts),
      gender: sbParts(genderParts),
    },
    cov: { marRes: cov(marRes), sub5: cov(sub5), subAll: cov(subAll), socPol: cov(socPol), gender: cov(gender) }
  };
}

// =========================================================================
// Clustering, Consensus, Outliers, Silhouette, ARI, Mantel
// =========================================================================
function cluster(M, idx, mode = "average") {
  let nodes = idx.map(k => ({ m: [k], h: 0 }));
  const merges = [];
  const dist = (a, b) => {
    if (mode === "ward") {
      const na = a.m.length, nb = b.m.length;
      let sab = 0, saa = 0, sbb = 0;
      for (const x of a.m) for (const y of b.m) sab += M[x][y] * M[x][y];
      for (let p = 0; p < na; p++) for (let q = p + 1; q < na; q++) saa += M[a.m[p]][a.m[q]] ** 2;
      for (let p = 0; p < nb; p++) for (let q = p + 1; q < nb; q++) sbb += M[b.m[p]][b.m[q]] ** 2;
      const d2 = (2 * sab / (na + nb)) - (2 * nb * saa / (na * (na + nb))) - (2 * na * sbb / (nb * (na + nb)));
      return Math.sqrt(Math.max(0, d2));
    }
    if (mode === "complete") { let mx = -Infinity; for (const x of a.m) for (const y of b.m) if (M[x][y] > mx) mx = M[x][y]; return mx; }
    if (mode === "single") { let mn = Infinity; for (const x of a.m) for (const y of b.m) if (M[x][y] < mn) mn = M[x][y]; return mn; }
    let s = 0; for (const x of a.m) for (const y of b.m) s += M[x][y]; return s / (a.m.length * b.m.length);
  };
  while (nodes.length > 1) {
    let bi = 0, bj = 1, bd = Infinity;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const dd = dist(nodes[i], nodes[j]); if (dd < bd) { bd = dd; bi = i; bj = j; }
    }
    const nd = { l: nodes[bi], r: nodes[bj], m: [...nodes[bi].m, ...nodes[bj].m], h: bd };
    merges.push(nd); nodes.splice(bj, 1); nodes.splice(bi, 1); nodes.push(nd);
  }
  return { root: nodes[0], merges };
}
function cutTree(T, k) {
  let g = [T.root];
  while (g.length < k) {
    let best = -1, bh = -1; g.forEach((nd, i) => { if (nd.l && nd.h > bh) { bh = nd.h; best = i; } });
    if (best < 0) break;
    const nd = g.splice(best, 1)[0]; g.push(nd.l, nd.r);
  }
  return g;
}
function labelsOf(gs) { const lab = {}; gs.forEach((g, gi) => g.m.forEach(x => { lab[x] = gi; })); return lab; }
function silhouette(M, lab, idx) {
  const byG = {}; idx.forEach(k => { (byG[lab[k]] = byG[lab[k]] || []).push(k); });
  let tot = 0; const per = {};
  for (const i of idx) {
    const own = byG[lab[i]]; if (own.length <= 1) { per[i] = 0; continue; }
    let a = 0; for (const j of own) if (j !== i) a += M[i][j]; a /= (own.length - 1);
    let b = Infinity;
    for (const g of Object.keys(byG)) { if (Number(g) === lab[i]) continue; let s = 0; for (const j of byG[g]) s += M[i][j]; const avg = s / byG[g].length; if (avg < b) b = avg; }
    per[i] = (b - a) / Math.max(a, b); tot += per[i];
  }
  return { avg: tot / idx.length, per };
}
function coph(T, M, pairs) {
  const C = sq(M.length);
  (function walk(nd) { if (!nd.l) return; walk(nd.l); walk(nd.r); for (const x of nd.l.m) for (const y of nd.r.m) C[x][y] = C[y][x] = nd.h; })(T.root);
  return corr(pairs.map(([i, j]) => C[i][j]), pairs.map(([i, j]) => M[i][j]));
}
function ari(L1, L2, idx) {
  const tab = {}, rS = {}, cS = {};
  for (const x of idx) { const a = L1[x], b = L2[x], k = a + "|" + b; tab[k] = (tab[k] || 0) + 1; rS[a] = (rS[a] || 0) + 1; cS[b] = (cS[b] || 0) + 1; }
  const c2 = v => v * (v - 1) / 2;
  let sn = 0, sa = 0, sb = 0;
  for (const k in tab) sn += c2(tab[k]); for (const k in rS) sa += c2(rS[k]); for (const k in cS) sb += c2(cS[k]);
  const tot = c2(idx.length), exp = sa * sb / tot, den = 0.5 * (sa + sb) - exp;
  return den === 0 ? 1 : (sn - exp) / den;
}
function samePart(L1, L2, idx) { return idx.every(x => L1[x] === L2[x]); }
function outliersOf(M, idx) {
  const md = idx.map(i => { let s = 0; for (const j of idx) if (j !== i) s += M[i][j]; return s / (idx.length - 1); });
  const med = arr => { const s = [...arr].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const m = med(md), mad = med(md.map(x => Math.abs(x - m)));
  const out = [], z = {};
  idx.forEach((i, q) => { z[i] = mad > 0 ? 0.6745 * (md[q] - m) / mad : 0; if (z[i] > 3.5) out.push(i); });
  return { out, z, md: Object.fromEntries(idx.map((i, q) => [i, md[q]])) };
}
const CWANCH = [["FRA", "ENG", "BAV"], ["RUS", "SRB", "BUL"]];
function cwPart(T, M, idx, fixedOut, idxMap = IDX) {
  const outList = fixedOut !== undefined ? fixedOut : outliersOf(M, idx).out;
  const isO = new Set(outList), inI = new Set(idx);
  let k, gs, big;
  for (k = 2; k <= idx.length; k++) { gs = cutTree(T, k); big = gs.map(g => g.m.filter(x => inI.has(x) && !isO.has(x))).filter(m => m.length >= 4); if (big.length >= 2) break; }
  if (!big || big.length < 2) big = [big?.[0] || [], []];
  const first = list => { for (const c of list) { const x = idxMap[c]; if (x !== undefined && inI.has(x) && !isO.has(x)) return x; } return -1; };
  const aw = first(CWANCH[0]), ae = first(CWANCH[1]);
  let wi = 0; if (aw >= 0) wi = big[1].includes(aw) ? 1 : 0; else if (ae >= 0) wi = big[0].includes(ae) ? 1 : 0;
  const lab = {}, groups = [[], [], []];
  for (const x of idx) { const l = big[wi].includes(x) ? 0 : (big[1 - wi].includes(x) ? 1 : 2); lab[x] = l; groups[l].push(x); }
  return { lab, k, groups };
}

function runPipeline(facList, dMap, opts = {}) {
  const n = dMap[facList[0]].length;
  const idx = Array.from({ length: n }, (_, k) => k);
  const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  const V = {}, S = {}, C = {}, Cuse = {};
  for (const f of facList) { V[f] = pairs.map(([i, j]) => dMap[f][i][j]); S[f] = sdev(V[f]); }
  for (const f of facList) {
    C[f] = {}; Cuse[f] = {};
    for (const g of facList) {
      let r = corr(V[f], V[g]); C[f][g] = r;
      if (opts.attenuate && f !== g && opts.rel?.[f] && opts.rel?.[g]) {
        r = Math.max(-1, Math.min(1, r / Math.sqrt(opts.rel[f] * opts.rel[g])));
      }
      Cuse[f][g] = r;
    }
  }
  const RED = {}, EQ = {}; let tR = 0;
  for (const f of facList) {
    EQ[f] = 1 / facList.length;
    let u = 1; for (const g of facList) if (g !== f) u += Math.max(0, Cuse[f][g]);
    RED[f] = 1 / u; tR += RED[f];
  }
  for (const f of facList) RED[f] /= tR;
  const W = opts.equalWeights ? EQ : RED;
  const coef = w => { const o = {}; let t = 0; for (const f of facList) { o[f] = w[f] / S[f]; t += o[f]; } for (const f of facList) o[f] /= t; return o; };
  const OM = coef(W);
  const combine = w => {
    const M = sq(n);
    for (const [i, j] of pairs) { let s = 0, t = 0; for (const f of facList) { const x = dMap[f][i][j]; if (x === x) { s += w[f] * x; t += w[f]; } } M[i][j] = M[j][i] = t ? s / t : NaN; }
    return M;
  };
  const M0 = combine(OM);
  const outRes = outliersOf(M0, idx), OUT0 = outRes.out;
  // Influence
  const parts = Object.fromEntries(facList.map(f => [f, new Float64Array(pairs.length)])), Dv = new Float64Array(pairs.length);
  pairs.forEach(([i, j], k) => { let t = 0; for (const f of facList) if (V[f][k] === V[f][k]) t += OM[f]; for (const f of facList) { const x = V[f][k]; parts[f][k] = x === x ? (OM[f] / t) * x : 0; Dv[k] += parts[f][k]; } });
  const mD = mean(Dv); let vD = 0; for (let k = 0; k < pairs.length; k++) vD += (Dv[k] - mD) ** 2;
  const INF = {}; for (const f of facList) { const mf = mean(parts[f]); let c = 0; for (let k = 0; k < pairs.length; k++) c += (parts[f][k] - mf) * (Dv[k] - mD); INF[f] = c / vD; }

  // Bootstrap (300 draws, Park-Miller seed 31)
  const B = opts.B ?? 300;
  let seed = 31; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const H = sq(n), labs = [], labsFreeOut = [], bootTrees = [];
  for (let b = 0; b < B; b++) {
    const items = []; for (let q = 0; q < facList.length; q++) items.push(facList[Math.floor(rng() * facList.length)]);
    const v = {}; let tot = 0;
    items.forEach((f, i) => { let u = 1; items.forEach((g, j) => { if (i !== j) u += Math.max(0, Cuse[f][g]); }); v[f] = (v[f] || 0) + 1 / u; tot += 1 / u; });
    const w = {}; for (const f of facList) w[f] = (v[f] || 0) / tot + 1e-12;
    const M = combine(coef(w)), T = cluster(M, idx, opts.linkage || "average");
    (function walk(nd) { if (!nd.l) return; walk(nd.l); walk(nd.r); for (const x of nd.l.m) for (const y of nd.r.m) { H[x][y] += nd.h / B; H[y][x] += nd.h / B; } })(T.root);
    labs.push(cwPart(T, M, idx, OUT0, opts.idxMap || IDX).lab);
    if (opts.checkFreeOut) labsFreeOut.push(cwPart(T, M, idx, undefined, opts.idxMap || IDX).lab);
    if (opts.keepCladeSupport) {
      const clades = new Set();
      (function collect(nd) { if (!nd.l) return; clades.add([...nd.m].sort((a, b) => a - b).join(",")); collect(nd.l); collect(nd.r); })(T.root);
      bootTrees.push(clades);
    }
  }
  const TREE = cluster(H, idx, opts.linkage || "average");
  const CWP = cwPart(TREE, M0, idx, OUT0, opts.idxMap || IDX);
  const TREE1 = cluster(M0, idx, opts.linkage || "average");
  const CWP1 = cwPart(TREE1, M0, idx, OUT0, opts.idxMap || IDX);
  const SUPP = idx.map(i => labs.filter(l => l[i] === CWP.lab[i]).length / B);
  const exact = labs.filter(l => samePart(CWP.lab, l, idx)).length;
  const exactFreeOut = opts.checkFreeOut ? labsFreeOut.filter(l => samePart(CWP.lab, l, idx)).length : null;
  const SIL = silhouette(M0, CWP.lab, idx);
  const SILK = []; for (let k = 2; k <= 15; k++) SILK.push([k, silhouette(M0, labelsOf(cutTree(TREE, k)), idx).avg]);
  // Effective number of independent facets (sum of eigenvalues / max? Or index.html formula: sum_f (1 / (1 + sum_{g!=f} max(0, r_fg))) = sum of unnormalized RED!)
  let effN = 0; for (const f of facList) { let u = 1; for (const g of facList) if (g !== f) u += Math.max(0, Cuse[f][g]); effN += 1 / u; }

  // Attach clade bootstrap support to TREE nodes if requested
  if (opts.keepCladeSupport) {
    (function annotate(nd) {
      if (!nd.l) { nd.supp = 1; return; }
      const key = [...nd.m].sort((a, b) => a - b).join(",");
      let hits = 0; for (const cl of bootTrees) if (cl.has(key)) hits++;
      nd.supp = hits / B;
      annotate(nd.l); annotate(nd.r);
    })(TREE.root);
  }

  return {
    facList, V, S, C, Cuse, RED, W, OM, INF, M0, OUT0, z: outRes.z, md: outRes.md,
    TREE, CWP, TREE1, CWP1, SUPP, exact, exactFreeOut, B, SIL, SILK, effN,
    coph: coph(TREE, M0, pairs), coph1: coph(TREE1, M0, pairs), combine, coef,
  };
}

// =========================================================================
// 1. Run Base + D-PLACE Builds & Primary M3a (14 Facets)
// =========================================================================
console.log("Running complete M3a (14-facet, 53-unit) replication suite...");
const base = buildBaseD(false);
const baseNoAshCiv = buildBaseD(true);
const dpClean = buildDplace(gnEE, codes, true);
const dpRaw = buildDplace(gnEE, codes, false);
const dpWESClean = buildDplace(gnWES, codes, true);

const FAC13 = A.FAC;
const FAC14 = [...FAC13, "ea_mar"];
const dM1 = base.d;
const dM3a = { ...base.d, ea_mar: dpClean.marRes };

// Compute exact reliability for all 14 facets (raw r_bar and Spearman-Brown rho_f)
const vOf = M => PAIRS.map(([i, j]) => M[i][j]);
const relRaw = {}, relSB = {};
relRaw.gen = A.GEN.relSqrt; relSB.gen = A.GEN.relSqrt;
// ERA5 z-scored
const e5k = [0, 1, 2, 3];
const e5m = e5k.map(k => { const arr = R.map(d => A.DUAL.ERA5[d[0]][k]); const mu = arr.reduce((a, b) => a + b, 0) / N; const sd = Math.sqrt(arr.reduce((a, b) => a + (b - mu) ** 2, 0) / N); return [mu, sd]; });
const e5z = R.map(d => e5k.map(k => (A.DUAL.ERA5[d[0]][k] - e5m[k][0]) / e5m[k][1]));
const eraD = PAIRS.map(([i, j]) => Math.hypot(...e5k.map(k => e5z[i][k] - e5z[j][k])));
relRaw.gd = corr(vOf(dM1.gd), eraD); relSB.gd = sb(relRaw.gd, 2);
relRaw.lang = corr(vOf(dM1.lang), A.DUAL.ASJP_U); relSB.lang = sb(relRaw.lang, 2);
relRaw.scr = corr(vOf(dM1.scr), PAIRS.map(([i, j]) => treeD("scr", A.DUAL.SCR_CLDR[codes[i]], A.DUAL.SCR_CLDR[codes[j]]))); relSB.scr = sb(relRaw.scr, 2);
relRaw.con = corr(vOf(dM1.con), PAIRS.map(([i, j]) => treeD("rel", relSplit(A.DUAL.REL_WRP[codes[i]]), relSplit(A.DUAL.REL_WRP[codes[j]])))); relSB.con = sb(relRaw.con, 2);
relRaw.leg = corr(vOf(dM1.leg), PAIRS.map(([i, j]) => treeD("leg", A.DUAL.LEGLP[codes[i]], A.DUAL.LEGLP[codes[j]]))); relSB.leg = sb(relRaw.leg, 2);
relRaw.art = corr(vOf(dM1.art), PAIRS.map(([i, j]) => { const a = A.DUAL.ART_WD[codes[i]], b = A.DUAL.ART_WD[codes[j]]; if (!a || !b) return NaN; let s = 0; for (let k = 0; k < a.length; k++) s += Math.sqrt(a[k] * b[k]); return Math.sqrt(Math.max(0, 1 - s)); })); relSB.art = sb(relRaw.art, 2);
const calHol = PAIRS.map(([i, j]) => ruz(A.HOL[codes[i]], A.HOL[codes[j]]));
const calCus = PAIRS.map(([i, j]) => (ovl(A.CAL[codes[i]][0], A.CAL[codes[j]][0]) + ovl(A.CAL[codes[i]][1], A.CAL[codes[j]][1])) / 2);
relRaw.cal = corr(calHol, calCus); relSB.cal = sb(relRaw.cal, 2);
const fParts = ["drink", "fat", "staple", "protein"].map(q => PAIRS.map(([i, j]) => { const a = A.FOOD[codes[i]], b = A.FOOD[codes[j]]; return (a && b) ? hellPct(a[q], b[q]) : NaN; }));
let fsS = 0, fsC = 0; for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { fsS += corr(fParts[a], fParts[b]); fsC++; }
relRaw.food = fsS / fsC; relSB.food = sb(relRaw.food, 4);
for (const f of ["fam", "learn", "civ", "ind"]) {
  const cols = base.indParts[f]; let s = 0, c = 0;
  for (let a = 0; a < cols.length; a++) for (let b = a + 1; b < cols.length; b++) { s += corr(vOf(cols[a].M), vOf(cols[b].M)); c++; }
  relRaw[f] = s / c; relSB[f] = sb(relRaw[f], cols.length);
}
relRaw.ea_mar = dpClean.rel.marRes.rbar; relSB.ea_mar = dpClean.rel.marRes.rho;

// Primary M3a (14 facets) & Baseline M1 (13 facets)
const M3a = runPipeline(FAC14, dM3a, { B: 300, checkFreeOut: true, keepCladeSupport: true });
const M1 = runPipeline(FAC13, dM1, { B: 300, checkFreeOut: true });

// Facet coverage (units with at least one valid pair)
const facCov = {};
for (const f of FAC14) {
  let ok = 0;
  for (let i = 0; i < N; i++) { for (let j = 0; j < N; j++) if (i !== j && dM3a[f][i][j] === dM3a[f][i][j]) { ok++; break; } }
  facCov[f] = ok;
}

// Single-facet separation stats & single-facet ARI against M3a headline
const singleFacetStats = {};
const westIdx = M3a.CWP.groups[0], eastIdx = M3a.CWP.groups[1], outIdx = M3a.CWP.groups[2];
for (const f of FAC14) {
  let wSum = 0, wC = 0, eSum = 0, eC = 0, bSum = 0, bC = 0, oSum = 0, oC = 0;
  for (let i = 0; i < westIdx.length; i++) for (let j = i + 1; j < westIdx.length; j++) { const x = dM3a[f][westIdx[i]][westIdx[j]]; if (x === x) { wSum += x; wC++; } }
  for (let i = 0; i < eastIdx.length; i++) for (let j = i + 1; j < eastIdx.length; j++) { const x = dM3a[f][eastIdx[i]][eastIdx[j]]; if (x === x) { eSum += x; eC++; } }
  for (const wi of westIdx) for (const ei of eastIdx) { const x = dM3a[f][wi][ei]; if (x === x) { bSum += x; bC++; } }
  for (const oi of outIdx) for (const j of [...westIdx, ...eastIdx]) { const x = dM3a[f][oi][j]; if (x === x) { oSum += x; oC++; } }
  const meanWithinWE = (wSum + eSum) / (wC + eC);
  const meanBetweenWE = bSum / bC;
  // Single-facet UPGMA ARI over observed units
  const obs = allIdx.filter(i => allIdx.some(j => j !== i && dM3a[f][i][j] === dM3a[f][i][j]));
  const T = cluster(dM3a[f], obs, "average");
  const cp = cwPart(T, dM3a[f], obs);
  const aVal = ari(M3a.CWP.lab, cp.lab, obs);
  singleFacetStats[f] = {
    meanW: wSum / wC, meanE: eSum / eC, meanWithinWE, meanBetweenWE,
    weGap: meanBetweenWE - meanWithinWE,
    weRatio: meanBetweenWE / meanWithinWE,
    meanOutVsEuro: oC ? oSum / oC : NaN,
    aloneARI: aVal,
  };
}

// =========================================================================
// 2. Mantel & Partial Mantel Tests (1,000 Permutations!)
// =========================================================================
function gcKm(c1, c2) {
  const x = A.POPC[c1], y = A.POPC[c2];
  const r = Math.PI / 180;
  const h = Math.sin((y[0] - x[0]) * r / 2) ** 2 + Math.cos(x[0] * r) * Math.cos(y[0] * r) * Math.sin((y[1] - x[1]) * r / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
const lnKmM = sq();
for (const [i, j] of PAIRS) lnKmM[i][j] = lnKmM[j][i] = Math.log(1 + gcKm(codes[i], codes[j]));

const natFac = ["gen", "gd"];
const nurFac14 = FAC14.filter(f => !A.BIRTH[f]); // 12 Nurture facets in M3a
const M_nat = runPipeline(natFac, dM3a, { B: 100 });
const M_nurRed = runPipeline(nurFac14, dM3a, { B: 100 });
const M_nurEq = runPipeline(nurFac14, dM3a, { equalWeights: true, B: 100 });

function mantelPermTest(MA, MB, MZ, subIdx, nPerm = 1000, seed0 = 777) {
  const ps = []; for (let a = 0; a < subIdx.length; a++) for (let b = a + 1; b < subIdx.length; b++) ps.push([subIdx[a], subIdx[b]]);
  const va = ps.map(([i, j]) => MA[i][j]);
  const vb = ps.map(([i, j]) => MB[i][j]);
  const vz = MZ ? ps.map(([i, j]) => MZ[i][j]) : null;
  const rObs = corr(va, vb);
  const prObs = vz ? partialCorr(va, vb, vz) : null;
  let seed = seed0; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let geR = 0, gePR = 0;
  const m = subIdx.length;
  for (let t = 0; t < nPerm; t++) {
    const p = [...subIdx];
    for (let i = m - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const vaP = [];
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) vaP.push(MA[p[a]][p[b]]);
    const rP = corr(vaP, vb);
    if (rP >= rObs) geR++;
    if (vz) {
      const prP = partialCorr(vaP, vb, vz);
      if (prP >= prObs) gePR++;
    }
  }
  return { r: rObs, p_r: (geR + 1) / (nPerm + 1), pr: prObs, p_pr: vz ? (gePR + 1) / (nPerm + 1) : null };
}

const HOME_IDX = allIdx.filter(k => !["USA", "CAN", "QUE", "AUS", "NZL", "ISR", "ASH"].includes(codes[k])); // 46 European homeland units
const mantelResults = {
  all53: {
    nat_nurRed: mantelPermTest(M_nat.M0, M_nurRed.M0, lnKmM, allIdx, 1000, 701),
    nat_nurEq: mantelPermTest(M_nat.M0, M_nurEq.M0, lnKmM, allIdx, 1000, 702),
    gen_nurRed: mantelPermTest(dM3a.gen, M_nurRed.M0, lnKmM, allIdx, 1000, 703),
    gen_gd: mantelPermTest(dM3a.gen, dM3a.gd, lnKmM, allIdx, 1000, 704),
    gen_lnKm: mantelPermTest(dM3a.gen, lnKmM, null, allIdx, 1000, 705),
    nurRed_lnKm: mantelPermTest(M_nurRed.M0, lnKmM, null, allIdx, 1000, 706),
  },
  home46: {
    nat_nurRed: mantelPermTest(M_nat.M0, M_nurRed.M0, lnKmM, HOME_IDX, 1000, 801),
    nat_nurEq: mantelPermTest(M_nat.M0, M_nurEq.M0, lnKmM, HOME_IDX, 1000, 802),
    gen_nurRed: mantelPermTest(dM3a.gen, M_nurRed.M0, lnKmM, HOME_IDX, 1000, 803),
    gen_gd: mantelPermTest(dM3a.gen, dM3a.gd, lnKmM, HOME_IDX, 1000, 804),
    gen_lnKm: mantelPermTest(dM3a.gen, lnKmM, null, HOME_IDX, 1000, 805),
    nurRed_lnKm: mantelPermTest(M_nurRed.M0, lnKmM, null, HOME_IDX, 1000, 806),
  }
};

// =========================================================================
// 3. 1,000-Draw Null Permutation Test on M3a (14 Facets)
// =========================================================================
let seedN = 101;
const rngN = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
const permAll = () => { const a = [...allIdx]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rngN() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const NNULL = 1000;
const nullSils = [], nullCophs = [];
for (let t = 0; t < NNULL; t++) {
  const perms = Object.fromEntries(FAC14.map(f => [f, permAll()]));
  const M = sq();
  for (const [i, j] of PAIRS) {
    let s = 0, w = 0;
    for (const f of FAC14) { const x = dM3a[f][perms[f][i]][perms[f][j]]; if (x === x) { s += M3a.OM[f] * x; w += M3a.OM[f]; } }
    M[i][j] = M[j][i] = w ? s / w : NaN;
  }
  const T = cluster(M, allIdx, "average");
  const cp = cwPart(T, M, allIdx);
  nullSils.push(silhouette(M, cp.lab, allIdx).avg);
  nullCophs.push(coph(T, M, PAIRS));
}
const nullSilsSorted = [...nullSils].sort((a, b) => a - b);
const nullCophsSorted = [...nullCophs].sort((a, b) => a - b);
const nullSummary = {
  nDraws: NNULL,
  sil: { obs: M3a.SIL.avg, mean: mean(nullSils), sd: sdev(nullSils), p95: nullSilsSorted[949], p99: nullSilsSorted[989], max: nullSilsSorted[999], p: (nullSils.filter(x => x >= M3a.SIL.avg).length + 1) / (NNULL + 1), samples: nullSils },
  coph: { obs: M3a.coph, mean: mean(nullCophs), sd: sdev(nullCophs), p95: nullCophsSorted[949], p99: nullCophsSorted[989], max: nullCophsSorted[999], p: (nullCophs.filter(x => x >= M3a.coph).length + 1) / (NNULL + 1), samples: nullCophs },
};

// =========================================================================
// 4. Comprehensive Robustness & Counterfactuals on M3a (14 Facets)
// =========================================================================
const robustness = [];
const addRob = (label, resOrLab, M, T, note = "") => {
  const lab = resOrLab.CWP ? resOrLab.CWP.lab : resOrLab;
  const sil = resOrLab.SIL ? resOrLab.SIL.avg : silhouette(M, lab, allIdx).avg;
  const cp = resOrLab.coph ?? coph(T, M, PAIRS);
  const moved = allIdx.filter(k => M3a.CWP.lab[k] !== lab[k]).map(k => codes[k]);
  robustness.push({ label, ari: ari(M3a.CWP.lab, lab, allIdx), sil, coph: cp, nMoved: moved.length, moved, note });
};

// LOFO (14/14)
let lofoOk = 0; const lofoList = [];
for (const df of FAC14) {
  const r = runPipeline(FAC14.filter(f => f !== df), dM3a, { B: 150 });
  const a = ari(M3a.CWP.lab, r.CWP.lab, allIdx);
  const mv = allIdx.filter(k => M3a.CWP.lab[k] !== r.CWP.lab[k]).map(k => codes[k]);
  if (mv.length === 0) lofoOk++;
  lofoList.push({ dropped: df, ari: a, sil: r.SIL.avg, coph: r.coph, moved: mv });
}
robustness.push({ label: "Leave-one-facet-out (all 14)", ari: Math.min(...lofoList.map(x => x.ari)), sil: mean(lofoList.map(x => x.sil)), coph: mean(lofoList.map(x => x.coph)), nMoved: lofoList.filter(x => x.moved.length > 0).length, moved: [], note: `${lofoOk}/14 exact` });

// Drop all 4 church facets
const rNoCh4 = runPipeline(FAC14.filter(f => !["con", "scr", "art", "cal"].includes(f)), dM3a, { B: 300 });
addRob("Drop 4 church facets (con, scr, art, cal)", rNoCh4);

// Alternative linkages on M0
for (const [nm, lk] of [["Ward.D2 linkage (on M0)", "ward"], ["Complete linkage (on M0)", "complete"], ["Single linkage (on M0)", "single"]]) {
  const T = cluster(M3a.M0, allIdx, lk);
  const cp = cwPart(T, M3a.M0, allIdx, M3a.OUT0);
  addRob(nm, cp.lab, M3a.M0, T);
}

// Equal weights
const rEq = runPipeline(FAC14, dM3a, { equalWeights: true, B: 300 });
addRob("Equal weights (1/14 per facet)", rEq);

// Rule 6 Attenuation (both SB rho_f and raw r12 for 6 dual-checked)
const relHybrid = { ...relSB }; for (const f of ["gd", "lang", "scr", "con", "leg", "art"]) relHybrid[f] = relRaw[f];
const rAttSB = runPipeline(FAC14, dM3a, { attenuate: true, rel: relSB, B: 300 });
const rAttHyb = runPipeline(FAC14, dM3a, { attenuate: true, rel: relHybrid, B: 300 });
addRob("Rule 6 attenuation (Spearman-Brown rho)", rAttSB, null, null, `exact ${rAttSB.exact}/300`);
addRob("Rule 6 attenuation (raw r12 on 6 dual)", rAttHyb, null, null, `exact ${rAttHyb.exact}/300`);

// Nature-only vs Nurture-only (RED and Equal)
addRob("Nature-only (gen + gd)", M_nat);
addRob("Nurture-only (12 facets, RED weights)", M_nurRed);
addRob("Nurture-only (12 facets, equal 1/12)", M_nurEq);

// ASH missing civic-trust proxy
const rNoAshCiv = runPipeline(FAC14, { ...baseNoAshCiv.d, ea_mar: dpClean.marRes }, { B: 300 });
addRob("Exclude Ashkenazi civic-trust proxies", rNoAshCiv, null, null, `ASH z=${rNoAshCiv.z[IDX.ASH].toFixed(2)}`);

// Raw GN2018 EE+Sib (uncleaned NZL/ISR) and WES extension
const rRawGN = runPipeline(FAC14, { ...dM1, ea_mar: dpRaw.marRes }, { B: 300 });
const rWESGN = runPipeline(FAC14, { ...dM1, ea_mar: dpWESClean.marRes }, { B: 300 });
addRob("D-PLACE GN2018 EE+Sib (unmodified raw)", rRawGN, null, null, `exact ${rRawGN.exact}/300`);
addRob("D-PLACE GN2018 EE+Sib+WES extension", rWESGN, null, null, `exact ${rWESGN.exact}/300`);

// =========================================================================
// 5. D-PLACE Model Comparison Table (M1, M2, M3a, M3b, M3c, M4a)
// =========================================================================
const famEnr = (() => {
  const ms = [...base.indParts.fam.map(x => x.M), dpClean.v6, dpClean.v12];
  const M = sq(); for (const [i, j] of PAIRS) { let s = 0, c = 0; for (const m of ms) if (m[i][j] === m[i][j]) { s += m[i][j]; c++; } M[i][j] = M[j][i] = c ? s / c : NaN; }
  return M;
})();
const foodEnr = (() => {
  const M = sq(); for (const [i, j] of PAIRS) { const a = dM1.food[i][j], b = dpClean.sub5[i][j]; M[i][j] = M[j][i] = (a === a && b === b) ? 0.5 * a + 0.5 * b : (a === a ? a : b); }
  return M;
})();

const modelTable = [];
for (const [id, desc, fl, dm] of [
  ["M1", "13-facet core baseline (existing KII19 only)", FAC13, dM1],
  ["M2", "13-facet enriched (fam + EA006/12; food + EA001-005)", FAC13, { ...dM1, fam: famEnr, food: foodEnr }],
  ["M3a", "14-facet primary (+ EA006/011/012 Marriage & Residence)", FAC14, dM3a],
  ["M3b", "14-facet (+ EA001-005 Ancestral Subsistence)", [...FAC13, "ea_sub"], { ...dM1, ea_sub: dpClean.sub5 }],
  ["M3c", "14-facet (+ EA001-005, EA028, EA042 Subsistence All)", [...FAC13, "ea_sub"], { ...dM1, ea_sub: dpClean.subAll }],
  ["M4a", "15-facet (+ EA Marriage/Res & + EA Subsistence)", [...FAC14, "ea_sub"], { ...dM3a, ea_sub: dpClean.sub5 }],
]) {
  const r = id === "M1" ? M1 : (id === "M3a" ? M3a : runPipeline(fl, dm, { B: 300 }));
  const nonOut = allIdx.filter(k => r.CWP.lab[k] < 2);
  const minSupp = Math.min(...nonOut.map(k => r.SUPP[k]));
  const unres = nonOut.filter(k => r.SUPP[k] < 0.5).map(k => codes[k]);
  let loOk = 0;
  if (id === "M3a") {
    loOk = lofoOk;
  } else {
    for (const df of fl) {
      const sub = runPipeline(fl.filter(f => f !== df), dm, { B: 150 });
      if (samePart(r.CWP.lab, sub.CWP.lab, allIdx)) loOk++;
    }
  }
  modelTable.push({
    id, desc, kFac: fl.length, ariVsM1: ari(M1.CWP.lab, r.CWP.lab, allIdx),
    sil: r.SIL.avg, coph: r.coph, exact: r.exact, minSupp, unres, lofo: `${loOk}/${fl.length}`,
    outliers: r.OUT0.map(k => `${codes[k]} (${r.z[k].toFixed(2)})`),
    movedVsM1: allIdx.filter(k => M1.CWP.lab[k] !== r.CWP.lab[k]).map(k => codes[k]),
  });
}

// =========================================================================
// 6. 58-Unit Outer-Rim Boundary Test on M3a (14 Facets!)
// =========================================================================
const O5 = A.OUTER5;
const all58 = [...R, ...O5.R];
const N58 = all58.length;
const codes58 = all58.map(d => d[0]);
const IDX58 = Object.fromEntries(codes58.map((c, i) => [c, i]));
const PAIRS58 = []; for (let i = 0; i < N58; i++) for (let j = i + 1; j < N58; j++) PAIRS58.push([i, j]);
const idx58 = Array.from({ length: N58 }, (_, k) => k);

const genRaw58 = sq(N58); let mxGen58 = 0, k58 = 0;
for (let i = 0; i < 53; i++) for (let j = i + 1; j < 53; j++) { const v = Math.sqrt(Math.max(0, A.GEN.F[k58++] / A.GEN.scale)); genRaw58[i][j] = genRaw58[j][i] = v; if (v > mxGen58) mxGen58 = v; }
O5.R.map(d => d[0]).forEach((oc, oi) => {
  const row = O5.fst[oc], idxO = 53 + oi;
  for (let j = 0; j < 58; j++) if (j !== idxO) { const v = Math.sqrt(Math.max(0, row[j] / A.GEN.scale)); genRaw58[idxO][j] = genRaw58[j][idxO] = v; if (v > mxGen58) mxGen58 = v; }
});
const d58 = { gen: sq(N58), food: sq(N58), cal: sq(N58) };
for (const [i, j] of PAIRS58) d58.gen[i][j] = d58.gen[j][i] = genRaw58[i][j] / mxGen58;
const allREL = { ...A.REL, ...O5.REL }, allLANG = { ...A.LANG, ...O5.LANG }, allLEGC = { ...A.LEGC, ...O5.LEGC };
const allFOOD = { ...A.FOOD, ...O5.FOOD }, allHOL = { ...A.HOL, ...O5.HOL }, allCAL = { ...A.CAL, ...O5.CAL };
for (const [i, j] of PAIRS58) {
  const a = allFOOD[codes58[i]], b = allFOOD[codes58[j]];
  d58.food[i][j] = d58.food[j][i] = (a && b) ? (hellPct(a.drink, b.drink) + hellPct(a.fat, b.fat) + hellPct(a.staple, b.staple) + hellPct(a.protein, b.protein)) / 4 : NaN;
  const x = allCAL[codes58[i]], y = allCAL[codes58[j]];
  d58.cal[i][j] = d58.cal[j][i] = (x && y) ? ruz(allHOL[codes58[i]], allHOL[codes58[j]]) / 2 + (ovl(x[0], y[0]) + ovl(x[1], y[1])) / 4 : NaN;
}
for (const f of ["gd", "lang", "scr", "con", "leg", "art"]) {
  const M = sq(N58);
  for (const [i, j] of PAIRS58) {
    const a = all58[i], b = all58[j]; let v;
    if (f === "con") v = treeD("rel", relSplit(allREL[a[0]]), relSplit(allREL[b[0]]));
    else if (f === "scr") v = treeD("scr", A.SCRC[a[I.scr]], A.SCRC[b[I.scr]]);
    else if (f === "lang") v = treeD("lang", allLANG[a[0]], allLANG[b[0]]);
    else if (f === "leg") v = treeD("leg", allLEGC[a[0]], allLEGC[b[0]]);
    else v = dCat(f, a[I[f]], b[I[f]]);
    M[i][j] = M[j][i] = v;
  }
  d58[f] = M;
}
const indMerge58 = {
  fam: [{ b: A.IND.fam[0][1], e: O5.KII19 }, { b: A.IND.fam[1][1], e: O5.HAJ }, { b: A.IND.fam[2][1], e: Object.fromEntries(Object.entries(O5.COUS || {}).map(([k, v]) => [k, v > 0 ? Math.log10(v) : NaN])) }],
  learn: [{ b: A.IND.learn[0][1], e: Object.fromEntries(Object.entries(O5.UNIV || {}).map(([k, v]) => [k, v ? (2026 - v) / 100 : NaN])) }, { b: A.IND.learn[1][1], e: Object.fromEntries(Object.entries(O5.BOOKS || {}).map(([k, v]) => [k, v > 0 ? Math.log10(v) : NaN])) }, { b: A.IND.learn[2][1], e: O5.SCH1910 }, { b: A.IND.learn[3][1], e: O5.WDI_GERT }],
  civ: [{ b: A.IND.civ[0][1], e: O5.TRUST }, { b: A.IND.civ[1][1], e: O5.CPI24 }],
  ind: [{ b: A.IND.ind[0][1], e: O5.IDV }, { b: A.IND.ind[1][1], e: O5.IDVMK }, { b: A.IND.ind[2][1], e: O5.AUTSCH }],
};
for (const [f, specs] of Object.entries(indMerge58)) {
  const cols = specs.map(({ b, e }) => {
    const m = { ...b, ...(e || {}) }; const vals = {}; let mn = Infinity, mx = -Infinity;
    for (const c of codes58) { const v = m[c]; if (v !== null && v !== undefined && Number.isFinite(v)) { vals[c] = v; if (v < mn) mn = v; if (v > mx) mx = v; } }
    return { vals, span: mx - mn };
  });
  const M = sq(N58);
  for (const [i, j] of PAIRS58) { let s = 0, c = 0; for (const col of cols) { const u = col.vals[codes58[i]], v = col.vals[codes58[j]]; if (u !== undefined && v !== undefined && col.span > 0) { s += Math.abs(u - v) / col.span; c++; } } M[i][j] = M[j][i] = c ? s / c : NaN; }
  d58[f] = M;
}
const dp58 = buildDplace(gnEE, codes58, true);
d58.ea_mar = dp58.marRes;
const M58 = runPipeline(FAC14, d58, { B: 300, idxMap: IDX58 });
const core51 = allIdx.filter(k => M3a.CWP.lab[k] < 2);
const ari58Core51 = ari(M3a.CWP.lab, M58.CWP.lab, core51);
const outerTable = ["TUR", "GEO", "ARM", "LBN", "MAR", "ISR", "ASH", "ALB", "GRE", "BOS"].map(c => {
  const i = IDX58[c];
  const nn = idx58.filter(j => j !== i).map(j => ({ code: codes58[j], d: M58.M0[i][j] })).sort((a, b) => a.d - b.d).slice(0, 4);
  return { code: c, z53: IDX[c] !== undefined ? M3a.z[IDX[c]] : null, z58: M58.z[i], cluster58: M58.CWP.lab[i], nn };
});
robustness.push({
  label: "Outer-rim boundary test (58 units, +5 neighbours)",
  ari: ari58Core51, sil: M58.SIL.avg, coph: M58.coph,
  nMoved: core51.filter(k => M3a.CWP.lab[k] !== M58.CWP.lab[k]).length,
  moved: core51.filter(k => M3a.CWP.lab[k] !== M58.CWP.lab[k]).map(k => codes[k]),
  note: `51 core non-outliers ARI=${ari58Core51.toFixed(3)}; ISR z: ${M3a.z[IDX.ISR].toFixed(2)}->${M58.z[IDX58.ISR].toFixed(2)}`,
});

// =========================================================================
// Serialize Tree & Full Results JSON for Figures + Manuscript Tables
// =========================================================================
function serializeTree(nd) {
  if (!nd.l) return { id: nd.m[0], code: codes[nd.m[0]], name: names[codes[nd.m[0]]], h: 0, supp: 1 };
  return { h: nd.h, supp: nd.supp ?? null, n: nd.m.length, l: serializeTree(nd.l), r: serializeTree(nd.r) };
}

const sub9 = cutTree(M3a.TREE, 9).map((g, gi) => ({ id: gi + 1, codes: g.m.map(k => codes[k]), cw: M3a.CWP.lab[g.m[0]] }));
const sub13 = cutTree(M3a.TREE, 13).map((g, gi) => ({ id: gi + 1, codes: g.m.map(k => codes[k]), cw: M3a.CWP.lab[g.m[0]] }));

// Scatter data for Figure 5 (Genetics sqrt(Fst) vs Nurture RED, labeled by pair type)
const scatterPairs = PAIRS.map(([i, j]) => {
  const hI = HOME_IDX.includes(i), hJ = HOME_IDX.includes(j);
  const type = (hI && hJ) ? "europe" : ((codes[i] === "ISR" || codes[i] === "ASH" || codes[j] === "ISR" || codes[j] === "ASH") ? "hebraic" : "anglo");
  return { i: codes[i], j: codes[j], gen: dM3a.gen[i][j], nur: M_nurRed.M0[i][j], lnKm: lnKmM[i][j], type };
});

const sub58_4 = cutTree(M58.TREE, 4).map((g, gi) => ({ id: gi + 1, n: g.m.length, codes: g.m.map(k => codes58[k]) }));
const sub58_5 = cutTree(M58.TREE, 5).map((g, gi) => ({ id: gi + 1, n: g.m.length, codes: g.m.map(k => codes58[k]) }));
const sub58_6 = cutTree(M58.TREE, 6).map((g, gi) => ({ id: gi + 1, n: g.m.length, codes: g.m.map(k => codes58[k]) }));

const results = {
  meta: { nCore: N, nPairs: PAIRS.length, nOuter: 5, primaryModel: "M3a", facList: FAC14, generatedAt: new Date().toISOString() },
  codes, names,
  M3a: {
    KA: M3a.CWP.k, sil: M3a.SIL.avg, coph: M3a.coph, coph1: M3a.coph1, effN: M3a.effN,
    exact: M3a.exact, exactFreeOut: M3a.exactFreeOut, B: M3a.B,
    outliers: M3a.OUT0.map(k => ({ code: codes[k], z: M3a.z[k] })),
    groups: M3a.CWP.groups.map((g, gi) => ({ id: gi, n: g.length, codes: g.map(k => codes[k]) })),
    units: allIdx.map(k => ({ code: codes[k], name: names[codes[k]], cw: M3a.CWP.lab[k], supp: M3a.SUPP[k], sil: M3a.SIL.per[k], z: M3a.z[k], meanD: M3a.md[k] })),
    SILK: M3a.SILK,
    C: M3a.C, RED: M3a.RED, OM: M3a.OM, INF: M3a.INF, S: M3a.S,
    relRaw, relSB, facCov, singleFacetStats,
    tree: serializeTree(M3a.TREE.root),
    sub9, sub13,
  },
  M1: { sil: M1.SIL.avg, coph: M1.coph, exact: M1.exact, effN: M1.effN, INF: M1.INF, RED: M1.RED, OM: M1.OM },
  dplaceScreening: {
    clean: { cov: dpClean.cov, rel: dpClean.rel },
    raw: { cov: dpRaw.cov, rel: dpRaw.rel },
    wes: { cov: dpWESClean.cov, rel: dpWESClean.rel },
  },
  modelTable,
  mantelResults,
  nullSummary,
  robustness,
  lofoList,
  outerTable,
  M58: {
    sil: M58.SIL.avg, coph: M58.coph, effN: M58.effN, exact: M58.exact,
    ariCore51: ari58Core51,
    outliers: M58.OUT0.map(k => ({ code: codes58[k], z: M58.z[k] })),
    groups: M58.CWP.groups.map(g => g.map(k => codes58[k])),
    sub4: sub58_4, sub5: sub58_5, sub6: sub58_6,
    INF: M58.INF, SILK: M58.SILK,
    units: idx58.map(k => ({ code: codes58[k], name: all58[k][1], cw: M58.CWP.lab[k], supp: M58.SUPP[k], sil: M58.SIL.per[k], z: M58.z[k] })),
  },
  scatterPairs,
};

fs.writeFileSync("paper/replication/results_all.json", JSON.stringify(results, null, 2));
fs.writeFileSync("paper/replication/data/m3a_matrices.json", JSON.stringify({
  codes, names, FAC14, dM3a, M0: M3a.M0, M_nurRed: M_nurRed.M0, M_nat: M_nat.M0, lnKmM,
  cwLab: M3a.CWP.lab, OUT0: M3a.OUT0, z: M3a.z, relSB, relRaw, OM: M3a.OM, INF: M3a.INF,
}));

// Print concise executive verification log
console.log("\n=== M3a (14-FACET PRIMARY) FINAL VERIFIED SUMMARY ===");
console.log(`N=${N} (${PAIRS.length} pairs) | KA=${M3a.CWP.k} | effN=${M3a.effN.toFixed(2)} | SIL=${M3a.SIL.avg.toFixed(4)} | coph=${M3a.coph.toFixed(4)} (single=${M3a.coph1.toFixed(4)})`);
console.log(`Outliers: ${M3a.OUT0.map(k => `${codes[k]}(z=${M3a.z[k].toFixed(2)})`).join(", ")}`);
console.log(`Exact boot: ${M3a.exact}/300 (free-out: ${M3a.exactFreeOut}/300) | Unresolved: ${allIdx.filter(k => M3a.CWP.lab[k] < 2 && M3a.SUPP[k] < 0.5).length}`);
console.log(`Null (1,000 draws): SIL obs=${nullSummary.sil.obs.toFixed(4)} vs null=${nullSummary.sil.mean.toFixed(4)} (95th=${nullSummary.sil.p95.toFixed(4)}, p=${nullSummary.sil.p.toFixed(4)}) | coph obs=${nullSummary.coph.obs.toFixed(4)} vs null=${nullSummary.coph.mean.toFixed(4)} (p=${nullSummary.coph.p.toFixed(4)})`);
console.log("\nFacet Table (sorted by INF):");
for (const f of [...FAC14].sort((a, b) => M3a.INF[b] - M3a.INF[a])) {
  console.log(`  ${f.padEnd(7)} cov=${facCov[f]}/53 rawR=${relRaw[f].toFixed(3)} SB=${relSB[f].toFixed(3)} RED=${(100*M3a.RED[f]).toFixed(2).padStart(5)}% OM=${(100*M3a.OM[f]).toFixed(2).padStart(5)}% INF=${(100*M3a.INF[f]).toFixed(2).padStart(5)}% aloneARI=${singleFacetStats[f].aloneARI.toFixed(3)} WEgap=${singleFacetStats[f].weGap.toFixed(3)}`);
}
console.log("\nMantel & Partial Mantel (1,000 perms):");
for (const scope of ["all53", "home46"]) {
  const mr = mantelResults[scope];
  console.log(`  [${scope}] Nat-Nur(RED): r=${mr.nat_nurRed.r.toFixed(3)}(p=${mr.nat_nurRed.p_r.toFixed(4)}) | pr|lnKm=${mr.nat_nurRed.pr.toFixed(3)}(p=${mr.nat_nurRed.p_pr.toFixed(4)})`);
  console.log(`  [${scope}] Gen-Nur(RED): r=${mr.gen_nurRed.r.toFixed(3)}(p=${mr.gen_nurRed.p_r.toFixed(4)}) | pr|lnKm=${mr.gen_nurRed.pr.toFixed(3)}(p=${mr.gen_nurRed.p_pr.toFixed(4)}) | Gen-lnKm=${mr.gen_lnKm.r.toFixed(3)}(p=${mr.gen_lnKm.p_r.toFixed(4)})`);
}
console.log("\nRobustness Summary:");
for (const r of robustness) console.log(`  ${r.label.padEnd(48)} ARI=${r.ari.toFixed(3)} SIL=${r.sil.toFixed(4)} coph=${r.coph.toFixed(4)} moved=${r.nMoved} ${r.note}`);
console.log("\n58-unit Outer-Rim (M3a 14 facets): core51 ARI=" + ari58Core51.toFixed(3) + " | ISR z=" + M58.z[IDX58.ISR].toFixed(2) + " | ASH z=" + M58.z[IDX58.ASH].toFixed(2));
console.log("Wrote paper/replication/results_all.json successfully!");
