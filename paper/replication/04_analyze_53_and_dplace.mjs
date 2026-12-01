import fs from "fs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const gnWES = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib_wes.json", "utf8"));
const gnBase = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_baseline.json", "utf8"));

const R = A.R;
const I = A.I;
const N = R.length; // 53
const IDX = Object.fromEntries(R.map((d, i) => [d[0], i]));
const PAIRS = [];
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push([i, j]);

// =========================================================================
// Core math & distance primitives (exact match to index.html)
// =========================================================================
function sq(n = N) { return Array.from({ length: n }, () => new Float64Array(n)); }
function mean(a) { let s = 0, c = 0; for (let k = 0; k < a.length; k++) if (a[k] === a[k]) { s += a[k]; c++; } return c ? s / c : NaN; }
function sdev(a) { const m = mean(a); let s = 0, c = 0; for (let k = 0; k < a.length; k++) if (a[k] === a[k]) { s += (a[k] - m) ** 2; c++; } return Math.sqrt(s / c); }
function corr(a, b) {
  let ma = 0, mb = 0, c = 0;
  for (let k = 0; k < a.length; k++) if (a[k] === a[k] && b[k] === b[k]) { ma += a[k]; mb += b[k]; c++; }
  if (c < 3) return NaN;
  ma /= c; mb /= c;
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < a.length; k++) if (a[k] === a[k] && b[k] === b[k]) {
    const da = a[k] - ma, db = b[k] - mb;
    x += da * db; y += da * da; z += db * db;
  }
  return (y > 0 && z > 0) ? x / Math.sqrt(y * z) : NaN;
}
function partialCorr(a, b, z) {
  const rab = corr(a, b), raz = corr(a, z), rbz = corr(b, z);
  const den = Math.sqrt(Math.max(0, 1 - raz * raz) * Math.max(0, 1 - rbz * rbz));
  return den > 0 ? (rab - raz * rbz) / den : NaN;
}
function hell(p, q) {
  let s = 0;
  for (let k = 0; k < p.length; k++) s += (Math.sqrt(p[k] / 100) - Math.sqrt(q[k] / 100)) ** 2;
  return Math.sqrt(s / 2);
}
function ovl(a, b) {
  let o = 0;
  for (const k in a) o += Math.min(a[k], b[k] || 0);
  return Math.max(0, 1 - o);
}
function ruz(x, y) {
  let mn = 0, mx = 0;
  const s = new Set([...Object.keys(x || {}), ...Object.keys(y || {})]);
  for (const k of s) { const a = (x && x[k]) || 0, b = (y && y[k]) || 0; mn += Math.min(a, b); mx += Math.max(a, b); }
  return mx ? 1 - mn / mx : 0;
}
const TREEH = {};
for (const t of Object.keys(A.TREES)) {
  const T = A.TREES[t], H = { root: 1 };
  for (const k of Object.keys(T)) H[k] = T[k][1];
  TREEH[t] = H;
}
function treeD(t, p, q, strict = false) {
  if (!p || !q) return NaN;
  const T = A.TREES[t], H = TREEH[t];
  if (strict) { let o = 0; for (const k in p) o += Math.min(p[k], q[k] || 0); return Math.max(0, 1 - o); }
  const P = {}, Q = {};
  const up = (m, M) => { for (const k in m) { let n = k; while (n !== "root") { M[n] = (M[n] || 0) + m[k]; n = T[n][0]; } } };
  up(p, P); up(q, Q);
  let s = 0;
  for (const v of Object.keys(T)) {
    const a = P[v] || 0, b = Q[v] || 0;
    if (a !== b) { const e = (T[v][0] === "root" ? 1 : H[T[v][0]]) - H[v]; s += e * Math.abs(a - b); }
  }
  return s / 2;
}
function relSplit(r) {
  const o = {};
  for (const k in r) {
    if (k === "gcath") { o.cath = (o.cath || 0) + r[k] / 2; o.orth = (o.orth || 0) + r[k] / 2; }
    else o[k] = (o[k] || 0) + r[k];
  }
  return o;
}
function dCat(f, a, b, strict = false) {
  if (a === b) return 0;
  if (strict) return 1;
  if (f === "gd") {
    const X = a.split("|"), Y = b.split("|");
    const db = X[0] === Y[0] ? 0 : (A.BFAM[X[0]] === A.BFAM[Y[0]] ? 0.5 : 1);
    return 0.75 * db + 0.25 * (X[1] === Y[1] ? 0 : 1);
  }
  if (f === "art") {
    const v = A.ARTD[a + "|" + b];
    return v !== undefined ? v : A.ARTD[b + "|" + a];
  }
  const h = A.HALF[f] || [];
  return (h.includes(a + "|" + b) || h.includes(b + "|" + a)) ? 0.5 : 1;
}

// Recompute exact IND facet distances directly from A.IND (using exact 53-unit min/max range)
function buildIndD(nR = R, ashCivMissing = false) {
  const codes = nR.map(d => d[0]);
  const out = {};
  for (const f of ["fam", "learn", "civ", "ind"]) {
    const cols = A.IND[f].map(([label, valMap, src]) => {
      const vals = {};
      let mn = Infinity, mx = -Infinity;
      for (const c of codes) {
        if (ashCivMissing && f === "civ" && c === "ASH") continue;
        const v = valMap[c];
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          vals[c] = v;
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
      }
      return { key: label, src, vals, lo: mn, hi: mx, span: mx - mn };
    });
    const M = sq(nR.length);
    for (let i = 0; i < nR.length; i++) for (let j = i + 1; j < nR.length; j++) {
      let s = 0, c = 0;
      for (const col of cols) {
        const a = col.vals[codes[i]], b = col.vals[codes[j]];
        if (a !== undefined && b !== undefined && col.span > 0) {
          s += Math.abs(a - b) / col.span;
          c++;
        }
      }
      M[i][j] = M[j][i] = c ? s / c : NaN;
    }
    out[f] = { M, cols };
  }
  return out;
}

// Check IND definition in atlas_53.json to be 100% sure our transforms match index.html!
console.log("IND keys in atlas_53:", Object.keys(A.IND), "sample learn:", JSON.stringify(A.IND.learn).slice(0, 260));
console.log("IND fam:", JSON.stringify(A.IND.fam).slice(0, 260));
console.log("IND civ:", JSON.stringify(A.IND.civ).slice(0, 260));
console.log("IND ind:", JSON.stringify(A.IND.ind).slice(0, 260));

// Build exact 13-facet distance matrices for 53 units
function buildBaseFacets53(ashCivMissing = false) {
  const d = {};
  // 1. GEN: sqrt(F_ST) normalized by max across 53 units
  const genM = sq();
  let mxGen = 0, k = 0;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const f = A.GEN.F[k++] / A.GEN.scale;
    const sqf = Math.sqrt(Math.max(0, f));
    genM[i][j] = genM[j][i] = sqf;
    if (sqf > mxGen) mxGen = sqf;
  }
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { genM[i][j] /= mxGen; genM[j][i] /= mxGen; }
  d.gen = genM;

  // 2. FOOD
  const foodM = sq();
  for (const [i, j] of PAIRS) {
    const a = A.FOOD[R[i][0]], b = A.FOOD[R[j][0]];
    foodM[i][j] = foodM[j][i] = (a && b) ? (hell(a.drink, b.drink) + hell(a.fat, b.fat) + hell(a.staple, b.staple) + hell(a.protein, b.protein)) / 4 : NaN;
  }
  d.food = foodM;

  // 3. CAL
  const calM = sq();
  for (const [i, j] of PAIRS) {
    const x = A.CAL[R[i][0]], y = A.CAL[R[j][0]];
    const g = ovl(x[0], y[0]), x2 = ovl(x[1], y[1]), hl = ruz(A.HOL[R[i][0]], A.HOL[R[j][0]]);
    calM[i][j] = calM[j][i] = hl / 2 + (g + x2) / 4;
  }
  d.cal = calM;

  // 4. IND facets (use exact formula matching index.html)
  // Wait: let's inspect exact transform from A.IND first — we'll use exact A.IND transforms!
  const indBuilt = {};
  for (const f of ["learn", "civ", "ind", "fam"]) {
    const M = sq();
    const spec = A.IND[f]; // array of indicator specs or object? Let's check exact format below
    indBuilt[f] = M;
  }
  // Actually let's use buildIndD_exact after inspecting A.IND format; for now use buildIndD (which uses UNIV, log10(BOOKS+1), SCH1910, WDI_GERT; TRUST, CPI24; IDV, IDVMK, AUTSCH; KII19, HAJ, log10(COUS+0.1))
  const indD = buildIndD(R, ashCivMissing);
  for (const f of ["learn", "civ", "ind", "fam"]) d[f] = indD[f].M;

  // 5. Tree & categorical facets
  for (const f of ["gd", "lang", "scr", "con", "leg", "art"]) {
    const M = sq();
    for (const [i, j] of PAIRS) {
      const a = R[i], b = R[j];
      let v;
      if (f === "con") v = treeD("rel", relSplit(A.REL[a[0]]), relSplit(A.REL[b[0]]));
      else if (f === "scr") v = treeD("scr", A.SCRC[a[I.scr]], A.SCRC[b[I.scr]]);
      else if (f === "lang") v = treeD("lang", A.LANG[a[0]], A.LANG[b[0]]);
      else if (f === "leg") v = treeD("leg", A.LEGC[a[0]], A.LEGC[b[0]]);
      else v = dCat(f, a[I[f]], b[I[f]]);
      M[i][j] = M[j][i] = v;
    }
    d[f] = M;
  }
  return { d, mxGen, indCols: indD };
}

// Clustering engine (UPGMA, Complete, Single, Ward.D2)
function cluster(M, idx = null, mode = "average") {
  idx = idx || Array.from({ length: M.length }, (_, k) => k);
  let nodes = idx.map(k => ({ m: [k], h: 0 }));
  const merges = [];
  const dist = (a, b) => {
    if (mode === "ward") {
      // Ward.D2 (Murtagh & Legendre 2014) via Lance-Williams / ESS increase on squared distances
      // Using standard sum of squared distances between clusters A and B:
      // ESS(A U B) - ESS(A) - ESS(B) = (|A||B|/(|A|+|B|)) * (2*mean_sq(A,B) - mean_sq(A,A) - mean_sq(B,B)) / 2?
      // Exact Euclidean Ward.D2 update from pairwise distance matrix M:
      const na = a.m.length, nb = b.m.length;
      let sab = 0, saa = 0, sbb = 0;
      for (const x of a.m) for (const y of b.m) sab += M[x][y] * M[x][y];
      for (let p = 0; p < na; p++) for (let q = p + 1; q < na; q++) saa += M[a.m[p]][a.m[q]] ** 2;
      for (let p = 0; p < nb; p++) for (let q = p + 1; q < nb; q++) sbb += M[b.m[p]][b.m[q]] ** 2;
      const d2 = (2 * sab / (na + nb)) - (2 * nb * saa / (na * (na + nb))) - (2 * na * sbb / (nb * (na + nb)));
      return Math.sqrt(Math.max(0, d2));
    }
    if (mode === "complete") {
      let mx = -Infinity;
      for (const x of a.m) for (const y of b.m) if (M[x][y] > mx) mx = M[x][y];
      return mx;
    }
    if (mode === "single") {
      let mn = Infinity;
      for (const x of a.m) for (const y of b.m) if (M[x][y] < mn) mn = M[x][y];
      return mn;
    }
    // average (UPGMA)
    let s = 0;
    for (const x of a.m) for (const y of b.m) s += M[x][y];
    return s / (a.m.length * b.m.length);
  };
  while (nodes.length > 1) {
    let bi = 0, bj = 1, bd = Infinity;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const dd = dist(nodes[i], nodes[j]);
      if (dd < bd) { bd = dd; bi = i; bj = j; }
    }
    const nd = { l: nodes[bi], r: nodes[bj], m: [...nodes[bi].m, ...nodes[bj].m], h: bd };
    merges.push(nd);
    nodes.splice(bj, 1); nodes.splice(bi, 1); nodes.push(nd);
  }
  return { root: nodes[0], merges };
}

function cutTree(T, k) {
  let g = [T.root];
  while (g.length < k) {
    let best = -1, bh = -1;
    g.forEach((nd, i) => { if (nd.l && nd.h > bh) { bh = nd.h; best = i; } });
    if (best < 0) break;
    const nd = g.splice(best, 1)[0];
    g.push(nd.l, nd.r);
  }
  return g;
}
function labelsOf(groups) {
  const lab = {};
  groups.forEach((g, gi) => g.m.forEach(x => { lab[x] = gi; }));
  return lab;
}
function silhouette(M, lab) {
  const keys = Object.keys(lab).map(Number);
  const byG = {};
  keys.forEach(k => { (byG[lab[k]] = byG[lab[k]] || []).push(k); });
  let tot = 0;
  const per = {};
  for (const i of keys) {
    const own = byG[lab[i]];
    if (own.length <= 1) { per[i] = 0; continue; }
    let a = 0;
    for (const j of own) if (j !== i) a += M[i][j];
    a /= (own.length - 1);
    let b = Infinity;
    for (const g of Object.keys(byG)) {
      if (Number(g) === lab[i]) continue;
      let s = 0;
      for (const j of byG[g]) s += M[i][j];
      const avg = s / byG[g].length;
      if (avg < b) b = avg;
    }
    const v = (b - a) / Math.max(a, b);
    per[i] = v;
    tot += v;
  }
  return { avg: tot / keys.length, per };
}
function coph(T, M) {
  const n = M.length;
  const C = sq(n);
  (function walk(nd) {
    if (!nd.l) return;
    walk(nd.l); walk(nd.r);
    for (const x of nd.l.m) for (const y of nd.r.m) C[x][y] = C[y][x] = nd.h;
  })(T.root);
  const a = [], b = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { a.push(C[i][j]); b.push(M[i][j]); }
  return corr(a, b);
}
function ari(L1, L2, idx) {
  const n = idx.length;
  const tab = {}, rS = {}, cS = {};
  for (const x of idx) {
    const a = L1[x], b = L2[x], key = a + "|" + b;
    tab[key] = (tab[key] || 0) + 1;
    rS[a] = (rS[a] || 0) + 1;
    cS[b] = (cS[b] || 0) + 1;
  }
  const c2 = v => v * (v - 1) / 2;
  let sumNij = 0, sumAi = 0, sumBj = 0;
  for (const k in tab) sumNij += c2(tab[k]);
  for (const k in rS) sumAi += c2(rS[k]);
  for (const k in cS) sumBj += c2(cS[k]);
  const tot = c2(n), exp = sumAi * sumBj / tot;
  const den = 0.5 * (sumAi + sumBj) - exp;
  return den === 0 ? 1 : (sumNij - exp) / den;
}
function samePart(L1, L2, idx) {
  for (const x of idx) if (L1[x] !== L2[x]) return false;
  return true;
}
function outliersOf(M, idx) {
  const md = idx.map(i => { let s = 0; for (const j of idx) if (j !== i) s += M[i][j]; return s / (idx.length - 1); });
  const med = arr => { const s = [...arr].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const m = med(md), mad = med(md.map(x => Math.abs(x - m)));
  const out = [], z = {};
  idx.forEach((i, q) => { z[i] = mad > 0 ? 0.6745 * (md[q] - m) / mad : 0; if (z[i] > 3.5) out.push(i); });
  return { out, z };
}
const CWANCH = [["FRA", "ENG", "BAV"], ["RUS", "SRB", "BUL"]];
function cwPart(T, M, idx, fixedOut, idxMap = IDX) {
  idx = idx || Array.from({ length: M.length }, (_, k) => k);
  const outList = fixedOut !== undefined ? fixedOut : outliersOf(M, idx).out;
  const isO = new Set(outList), inI = new Set(idx);
  let k, gs, big;
  for (k = 2; k <= idx.length; k++) {
    gs = cutTree(T, k);
    big = gs.map(g => g.m.filter(x => inI.has(x) && !isO.has(x))).filter(m => m.length >= 4);
    if (big.length >= 2) break;
  }
  if (!big || big.length < 2) big = [big?.[0] || [], []];
  const first = list => { for (const c of list) { const x = idxMap[c]; if (x !== undefined && inI.has(x) && !isO.has(x)) return x; } return -1; };
  const aw = first(CWANCH[0]), ae = first(CWANCH[1]);
  let wi = 0;
  if (aw >= 0) wi = big[1].includes(aw) ? 1 : 0;
  else if (ae >= 0) wi = big[0].includes(ae) ? 1 : 0;
  const lab = {}, groups = [[], [], []];
  for (const x of idx) {
    const l = big[wi].includes(x) ? 0 : (big[1 - wi].includes(x) ? 1 : 2);
    lab[x] = l; groups[l].push(x);
  }
  return { lab, k, groups: groups.map(m => ({ m })), out: groups[2] };
}

// =========================================================================
// Full Pipeline Runner for ANY Facet Set { facList, dMap, birthSet }
// =========================================================================
function runPipeline(facList, dMap, opts = {}) {
  const n = dMap[facList[0]].length;
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  const allIdx = Array.from({ length: n }, (_, k) => k);
  const idxMap = opts.idxMap || IDX;
  const V = {}, S = {}, C = {};
  for (const f of facList) { V[f] = pairs.map(([i, j]) => dMap[f][i][j]); S[f] = sdev(V[f]); }
  for (const f of facList) {
    C[f] = {};
    for (const g of facList) C[f][g] = corr(V[f], V[g]);
  }
  // Optional Rule 6 attenuation correction on C: r_att = min(1, r / sqrt(rho_f * rho_g))
  const Cuse = {};
  for (const f of facList) {
    Cuse[f] = {};
    for (const g of facList) {
      let r = C[f][g];
      if (opts.attenuate && f !== g && opts.relMap?.[f] && opts.relMap?.[g]) {
        r = Math.max(-1, Math.min(1, r / Math.sqrt(opts.relMap[f] * opts.relMap[g])));
      }
      Cuse[f][g] = r;
    }
  }

  const RED = {}, EQ = {};
  let tRed = 0;
  for (const f of facList) {
    EQ[f] = 1 / facList.length;
    let u = 1;
    for (const g of facList) if (g !== f) u += Math.max(0, Cuse[f][g]);
    RED[f] = 1 / u; tRed += RED[f];
  }
  for (const f of facList) RED[f] /= tRed;
  const W = opts.equalWeights ? EQ : RED;

  const coef = (weights) => {
    const o = {}; let t = 0;
    for (const f of facList) { o[f] = weights[f] / S[f]; t += o[f]; }
    for (const f of facList) o[f] /= t;
    return o;
  };
  const OM = coef(W);

  const combine = (w) => {
    const M = sq(n);
    for (const [i, j] of pairs) {
      let s = 0, t = 0;
      for (const f of facList) {
        const x = dMap[f][i][j];
        if (x === x) { s += w[f] * x; t += w[f]; }
      }
      M[i][j] = M[j][i] = t ? s / t : NaN;
    }
    return M;
  };

  const M0 = combine(OM);
  const outRes = outliersOf(M0, allIdx);
  const OUT0 = outRes.out;

  // Exact Gower-rescaled influence shares (exact match to LA.influence in index.html)
  const parts = Object.fromEntries(facList.map(f => [f, new Float64Array(pairs.length)]));
  const Dv = new Float64Array(pairs.length);
  pairs.forEach(([i, j], k) => {
    let t = 0;
    for (const f of facList) if (V[f][k] === V[f][k]) t += OM[f];
    for (const f of facList) {
      const x = V[f][k];
      parts[f][k] = x === x ? (OM[f] / t) * x : 0;
      Dv[k] += parts[f][k];
    }
  });
  const mD = mean(Dv);
  let vD = 0;
  for (let k = 0; k < pairs.length; k++) vD += (Dv[k] - mD) ** 2;
  const INF = {};
  for (const f of facList) {
    const mf = mean(parts[f]);
    let c = 0;
    for (let k = 0; k < pairs.length; k++) c += (parts[f][k] - mf) * (Dv[k] - mD);
    INF[f] = c / vD;
  }

  // Bootstrap consensus (300 draws, deterministic Park-Miller RNG seed 31)
  const B = opts.B ?? 300;
  let seed = 31;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const H = sq(n);
  const labs = [];
  const labsFreeOut = [];
  for (let b = 0; b < B; b++) {
    const items = [];
    for (let q = 0; q < facList.length; q++) items.push(facList[Math.floor(rng() * facList.length)]);
    const v = {}; let tot = 0;
    items.forEach((f, i) => {
      let u = 1;
      items.forEach((g, j) => { if (i !== j) u += Math.max(0, Cuse[f][g]); });
      v[f] = (v[f] || 0) + 1 / u; tot += 1 / u;
    });
    const w = {};
    for (const f of facList) w[f] = (v[f] || 0) / tot + 1e-12;
    const M = combine(coef(w));
    const T = cluster(M, allIdx, opts.linkage || "average");
    (function walk(nd) {
      if (!nd.l) return; walk(nd.l); walk(nd.r);
      for (const x of nd.l.m) for (const y of nd.r.m) { H[x][y] += nd.h / B; H[y][x] += nd.h / B; }
    })(T.root);
    labs.push(cwPart(T, M, allIdx, OUT0, idxMap).lab);
    if (opts.checkFreeOut) labsFreeOut.push(cwPart(T, M, allIdx, undefined, idxMap).lab);
  }
  const TREE = cluster(H, allIdx, opts.linkage || "average");
  const CWP = cwPart(TREE, M0, allIdx, OUT0, idxMap);
  const TREE1 = cluster(M0, allIdx, opts.linkage || "average");
  const CWP1 = cwPart(TREE1, M0, allIdx, OUT0, idxMap);
  const bootExact = labs.filter(l => samePart(CWP.lab, l, allIdx)).length;
  const SUPP = allIdx.map(i => labs.filter(l => l[i] === CWP.lab[i]).length / B);
  const SIL = silhouette(M0, CWP.lab);
  const SILK = [];
  for (let k = 2; k <= 15; k++) SILK.push([k, silhouette(M0, labelsOf(cutTree(TREE, k))).avg]);
  const cophVal = coph(TREE, M0);
  const coph1 = coph(TREE1, M0);

  return {
    facList, V, S, C, Cuse, RED, W, OM, M0, OUT0, zScores: outRes.z, INF,
    TREE, CWP, TREE1, CWP1, bootExact, B, SUPP, SIL, SILK, coph: cophVal, coph1,
    labsFreeOut,
    combine, coef,
  };
}

// =========================================================================
// Verify exact IND transforms in atlas_53 first, then run 53-unit baseline!
// =========================================================================
const base = buildBaseFacets53(false);
const res53 = runPipeline(A.FAC, base.d, { checkFreeOut: true });
const codes = R.map(d => d[0]);
const idxAll = Array.from({ length: N }, (_, k) => k);

console.log("\n================ 53-UNIT BASELINE (ddd969e, no Ibero-America) ================");
console.log(`N=${N} units (${PAIRS.length} pairs) | KA=${res53.CWP.k} | SIL_avg=${res53.SIL.avg.toFixed(4)} | coph=${res53.coph.toFixed(4)} (single=${res53.coph1.toFixed(4)})`);
console.log(`Outliers (z>3.5): ${res53.OUT0.map(k => `${codes[k]}(z=${res53.zScores[k].toFixed(2)})`).join(", ")}`);
console.log(`Top 6 z-scores: ${idxAll.map(k => [codes[k], res53.zScores[k]]).sort((a,b) => b[1]-a[1]).slice(0,6).map(x => `${x[0]}=${x[1].toFixed(2)}`).join(", ")}`);
console.log(`Groups: West=${res53.CWP.groups[0].m.length}, East=${res53.CWP.groups[1].m.length}, Hebraic/Out=${res53.CWP.groups[2].m.length}`);
console.log(`  East members: ${res53.CWP.groups[1].m.map(k => codes[k]).join(", ")}`);
console.log(`  Out/Hebraic:  ${res53.CWP.groups[2].m.map(k => codes[k]).join(", ")}`);
console.log(`BOOT exact: ${res53.bootExact}/${res53.B} | Free-outlier per-draw exact: ${res53.labsFreeOut.filter(l => samePart(res53.CWP.lab, l, idxAll)).length}/${res53.B}`);
const nonOut = idxAll.filter(k => res53.CWP.lab[k] < 2);
const firm = nonOut.filter(k => res53.SUPP[k] >= 0.95);
const lean = nonOut.filter(k => res53.SUPP[k] >= 0.5 && res53.SUPP[k] < 0.95).sort((a,b) => res53.SUPP[a] - res53.SUPP[b]);
const unres = nonOut.filter(k => res53.SUPP[k] < 0.5);
console.log(`Support: Firm(>=95%)=${firm.length}, Leaning=${lean.map(k => `${codes[k]}(${Math.round(100*res53.SUPP[k])}%)`).join(", ") || "none"}, Unresolved(<50%)=${unres.map(k => `${codes[k]}(${Math.round(100*res53.SUPP[k])}%)`).join(", ") || "none"}`);
console.log(`SILK k=2..15: ${res53.SILK.map(([k, v]) => `k${k}=${v.toFixed(3)}`).join(" ")}`);
console.log("Facet Influence (53-unit):");
for (const f of [...A.FAC].sort((a,b) => res53.INF[b] - res53.INF[a])) {
  console.log(`  ${f.padEnd(6)} RED=${(100*res53.RED[f]).toFixed(2).padStart(5)}%  OM=${(100*res53.OM[f]).toFixed(2).padStart(5)}%  INF=${(100*res53.INF[f]).toFixed(2).padStart(5)}%  SD=${res53.S[f].toFixed(3)}`);
}
const ch4 = ["con","scr","art","cal"].reduce((s, f) => s + res53.INF[f], 0);
console.log(`Church-4 (con+scr+art+cal) INF = ${(100*ch4).toFixed(2)}%`);

// =========================================================================
// Key Robustness Checks on 53-Unit Baseline
// =========================================================================
console.log("\n================ 53-UNIT ROBUSTNESS SUITE ================");
// 1. Leave-one-facet-out
let lofoOk = 0;
const lofoDetails = [];
for (const dropF of A.FAC) {
  const sub = A.FAC.filter(f => f !== dropF);
  const r = runPipeline(sub, base.d, { B: 100 });
  const a = ari(res53.CWP.lab, r.CWP.lab, idxAll);
  const same = samePart(res53.CWP.lab, r.CWP.lab, idxAll);
  if (same) lofoOk++;
  else lofoDetails.push(`${dropF}:ARI=${a.toFixed(3)},moved=${idxAll.filter(k => res53.CWP.lab[k] !== r.CWP.lab[k]).map(k => codes[k]).join("/")}`);
}
console.log(`Leave-one-facet-out: ${lofoOk}/${A.FAC.length} exact` + (lofoDetails.length ? ` | diffs: ${lofoDetails.join("; ")}` : ""));

// 2. Drop all 4 church-related facets together (con, scr, art, cal)
const noChurch = A.FAC.filter(f => !["con","scr","art","cal"].includes(f));
const rNoChurch = runPipeline(noChurch, base.d, { B: 200 });
console.log(`Drop all 4 church facets (9 remaining): ARI=${ari(res53.CWP.lab, rNoChurch.CWP.lab, idxAll).toFixed(3)}, SIL=${rNoChurch.SIL.avg.toFixed(4)}, coph=${rNoChurch.coph.toFixed(4)}, moved=${idxAll.filter(k => res53.CWP.lab[k] !== rNoChurch.CWP.lab[k]).map(k => codes[k]).join(",") || "NONE"}`);

// 3. Alternative linkages (Ward.D2, Complete, Single) on M0
for (const link of ["ward", "complete", "single"]) {
  const T = cluster(res53.M0, idxAll, link);
  const cp = cwPart(T, res53.M0, idxAll, res53.OUT0);
  console.log(`Linkage=${link.padEnd(8)} on M0: ARI=${ari(res53.CWP.lab, cp.lab, idxAll).toFixed(3)}, SIL=${silhouette(res53.M0, cp.lab).avg.toFixed(4)}, coph=${coph(T, res53.M0).toFixed(4)}, moved=${idxAll.filter(k => res53.CWP.lab[k] !== cp.lab[k]).map(k => codes[k]).join(",") || "NONE"}`);
}

// 4. Equal weights
const rEq = runPipeline(A.FAC, base.d, { equalWeights: true, B: 200 });
console.log(`Equal weights: ARI=${ari(res53.CWP.lab, rEq.CWP.lab, idxAll).toFixed(3)}, SIL=${rEq.SIL.avg.toFixed(4)}, moved=${idxAll.filter(k => res53.CWP.lab[k] !== rEq.CWP.lab[k]).map(k => codes[k]).join(",") || "NONE"}`);

// 5. ASH missing civ sensitivity
const baseNoAshCiv = buildBaseFacets53(true);
const rNoAshCiv = runPipeline(A.FAC, baseNoAshCiv.d, { B: 200 });
console.log(`ASH missing civ: ARI=${ari(res53.CWP.lab, rNoAshCiv.CWP.lab, idxAll).toFixed(3)}, ASH z=${rNoAshCiv.zScores[IDX.ASH].toFixed(2)}, ISR z=${rNoAshCiv.zScores[IDX.ISR].toFixed(2)}, SIL=${rNoAshCiv.SIL.avg.toFixed(4)}`);

// 6. Nature-only vs Nurture-only (both equal 1/11 and RED-renormalized!)
const natFac = ["gen", "gd"];
const nurFac = A.FAC.filter(f => !A.BIRTH[f]);
const rNat = runPipeline(natFac, base.d, { B: 100 });
const rNurRed = runPipeline(nurFac, base.d, { B: 100 });
const rNurEq = runPipeline(nurFac, base.d, { equalWeights: true, B: 100 });
console.log(`Nature-only (gen+gd):       ARI vs headline=${ari(res53.CWP.lab, rNat.CWP.lab, idxAll).toFixed(3)}, coph=${rNat.coph.toFixed(4)}`);
console.log(`Nurture-only (RED):         ARI vs headline=${ari(res53.CWP.lab, rNurRed.CWP.lab, idxAll).toFixed(3)}, moved=${idxAll.filter(k => res53.CWP.lab[k] !== rNurRed.CWP.lab[k]).map(k => codes[k]).join(",") || "NONE"}`);
console.log(`Nurture-only (equal 1/11):  ARI vs headline=${ari(res53.CWP.lab, rNurEq.CWP.lab, idxAll).toFixed(3)}, moved=${idxAll.filter(k => res53.CWP.lab[k] !== rNurEq.CWP.lab[k]).map(k => codes[k]).join(",") || "NONE"}`);

// 7. Mantel & Partial Mantel controlling for ln(1 + km) great-circle distance!
function gcKm(c1, c2) {
  const x = A.POPC[c1], y = A.POPC[c2];
  if (!x || !y) return NaN;
  const r = Math.PI / 180;
  const h = Math.sin((y[0] - x[0]) * r / 2) ** 2 + Math.cos(x[0] * r) * Math.cos(y[0] * r) * Math.sin((y[1] - x[1]) * r / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
const lnKmAll = PAIRS.map(([i, j]) => Math.log(1 + gcKm(codes[i], codes[j])));
const vNat = PAIRS.map(([i, j]) => rNat.M0[i][j]);
const vNurRed = PAIRS.map(([i, j]) => rNurRed.M0[i][j]);
const vNurEq = PAIRS.map(([i, j]) => rNurEq.M0[i][j]);
const vGen = PAIRS.map(([i, j]) => base.d.gen[i][j]);
console.log(`Mantel (all 53):   Nat-Nur(RED)=${corr(vNat, vNurRed).toFixed(3)} | partial|lnKm=${partialCorr(vNat, vNurRed, lnKmAll).toFixed(3)} | Gen-Nur(RED)=${corr(vGen, vNurRed).toFixed(3)} | partial|lnKm=${partialCorr(vGen, vNurRed, lnKmAll).toFixed(3)}`);
console.log(`Mantel (all 53):   Nat-Nur(EQ) =${corr(vNat, vNurEq).toFixed(3)} | partial|lnKm=${partialCorr(vNat, vNurEq, lnKmAll).toFixed(3)} | Gen-lnKm=${corr(vGen, lnKmAll).toFixed(3)}`);

// Restrict to 46 homeland European units (excluding USA, CAN, QUE, AUS, NZL, ISR, ASH)
const HOME = new Set(codes.filter(c => !["USA","CAN","QUE","AUS","NZL","ISR","ASH"].includes(c)));
const homePairsIdx = [];
PAIRS.forEach(([i, j], p) => { if (HOME.has(codes[i]) && HOME.has(codes[j])) homePairsIdx.push(p); });
const subV = v => homePairsIdx.map(p => v[p]);
console.log(`Mantel (46 Europe): Nat-Nur(RED)=${corr(subV(vNat), subV(vNurRed)).toFixed(3)} | partial|lnKm=${partialCorr(subV(vNat), subV(vNurRed), subV(lnKmAll)).toFixed(3)} | Gen-Nur(RED)=${corr(subV(vGen), subV(vNurRed)).toFixed(3)} | partial|lnKm=${partialCorr(subV(vGen), subV(vNurRed), subV(lnKmAll)).toFixed(3)} | Gen-lnKm=${corr(subV(vGen), subV(lnKmAll)).toFixed(3)}`);

// 8. 1,000-permutation Null Model (permute each facet's region labels independently!)
let seedN = 101;
const rngN = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
const permIdx = () => {
  const arr = [...idxAll];
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rngN() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
};
const nullSils = [], nullCophs = [];
const NNULL = 500; // fast preview (1,000 in final replication)
for (let t = 0; t < NNULL; t++) {
  const perms = Object.fromEntries(A.FAC.map(f => [f, permIdx()]));
  const M = sq();
  for (const [i, j] of PAIRS) {
    let s = 0, w = 0;
    for (const f of A.FAC) {
      const pi = perms[f][i], pj = perms[f][j];
      const x = base.d[f][pi][pj];
      if (x === x) { s += res53.OM[f] * x; w += res53.OM[f]; }
    }
    M[i][j] = M[j][i] = w ? s / w : NaN;
  }
  const T = cluster(M, idxAll, "average");
  const cp = cwPart(T, M, idxAll);
  nullSils.push(silhouette(M, cp.lab).avg);
  nullCophs.push(coph(T, M));
}
nullSils.sort((a, b) => a - b);
nullCophs.sort((a, b) => a - b);
const pSil = (nullSils.filter(x => x >= res53.SIL.avg).length + 1) / (NNULL + 1);
const pCoph = (nullCophs.filter(x => x >= res53.coph).length + 1) / (NNULL + 1);
console.log(`Null Permutation Model (${NNULL} draws):`);
console.log(`  SIL_avg: obs=${res53.SIL.avg.toFixed(4)} vs null mean=${mean(nullSils).toFixed(4)} (95th=${nullSils[Math.floor(0.95*NNULL)].toFixed(4)}, max=${nullSils[NNULL-1].toFixed(4)}), p=${pSil.toFixed(4)}`);
console.log(`  coph:    obs=${res53.coph.toFixed(4)} vs null mean=${mean(nullCophs).toFixed(4)} (95th=${nullCophs[Math.floor(0.95*NNULL)].toFixed(4)}, max=${nullCophs[NNULL-1].toFixed(4)}), p=${pCoph.toFixed(4)}`);
