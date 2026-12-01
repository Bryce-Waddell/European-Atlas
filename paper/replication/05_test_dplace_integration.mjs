import fs from "fs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const gnWES = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib_wes.json", "utf8"));

function parseCSV(text) {
  const rows = []; let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) { if (ch === '"') { if (text[i+1] === '"') { field += '"'; i++; } else inQ = false; } else field += ch; }
    else { if (ch === '"') inQ = true; else if (ch === ",") { row.push(field); field = ""; } else if (ch === "\r") {} else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; } else field += ch; }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const hdr = rows[0];
  return rows.slice(1).filter(r => r.length === hdr.length).map(r => { const o = {}; for (let k = 0; k < hdr.length; k++) o[hdr[k]] = r[k]; return o; });
}

const R = A.R, I = A.I, N = R.length;
const codes = R.map(d => d[0]);
const IDX = Object.fromEntries(codes.map((c, i) => [c, i]));
const PAIRS = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push([i, j]);
const allIdx = Array.from({ length: N }, (_, k) => k);

// =========================================================================
// Core math (exact match to 04_analyze_53_and_dplace.mjs & index.html)
// =========================================================================
function sq(n = N) { return Array.from({ length: n }, () => new Float64Array(n)); }
function mean(a) { let s = 0, c = 0; for (let k = 0; k < a.length; k++) if (a[k] === a[k]) { s += a[k]; c++; } return c ? s / c : NaN; }
function sdev(a) { const m = mean(a); let s = 0, c = 0; for (let k = 0; k < a.length; k++) if (a[k] === a[k]) { s += (a[k] - m) ** 2; c++; } return Math.sqrt(s / c); }
function corr(a, b) {
  let ma = 0, mb = 0, c = 0;
  for (let k = 0; k < a.length; k++) if (a[k] === a[k] && b[k] === b[k]) { ma += a[k]; mb += b[k]; c++; }
  if (c < 3) return NaN; ma /= c; mb /= c;
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < a.length; k++) if (a[k] === a[k] && b[k] === b[k]) { const da = a[k] - ma, db = b[k] - mb; x += da * db; y += da * da; z += db * db; }
  return (y > 0 && z > 0) ? x / Math.sqrt(y * z) : NaN;
}
function hellPct(p, q) { let s = 0; for (let k = 0; k < p.length; k++) s += (Math.sqrt(p[k]/100) - Math.sqrt(q[k]/100)) ** 2; return Math.sqrt(s/2); }
function hellProb(p, q) { let s = 0; for (let k = 0; k < p.length; k++) s += (Math.sqrt(Math.max(0,p[k])) - Math.sqrt(Math.max(0,q[k]))) ** 2; return Math.sqrt(s/2); }
function tvd(p, q) { let s = 0; for (let k = 0; k < p.length; k++) s += Math.abs(p[k] - q[k]); return 0.5 * s; }
function ovl(a, b) { let o = 0; for (const k in a) o += Math.min(a[k], b[k] || 0); return Math.max(0, 1 - o); }
function ruz(x, y) { let mn = 0, mx = 0; const s = new Set([...Object.keys(x||{}), ...Object.keys(y||{})]); for (const k of s) { const a=(x&&x[k])||0, b=(y&&y[k])||0; mn+=Math.min(a,b); mx+=Math.max(a,b); } return mx ? 1 - mn/mx : 0; }
const TREEH = {}; for (const t of Object.keys(A.TREES)) { const T = A.TREES[t], H = { root: 1 }; for (const k of Object.keys(T)) H[k] = T[k][1]; TREEH[t] = H; }
function treeD(t, p, q) {
  if (!p || !q) return NaN; const T = A.TREES[t], H = TREEH[t], P = {}, Q = {};
  const up = (m, M) => { for (const k in m) { let n = k; while (n !== "root") { M[n] = (M[n]||0) + m[k]; n = T[n][0]; } } };
  up(p, P); up(q, Q); let s = 0;
  for (const v of Object.keys(T)) { const a = P[v]||0, b = Q[v]||0; if (a !== b) { const e = (T[v][0] === "root" ? 1 : H[T[v][0]]) - H[v]; s += e * Math.abs(a - b); } }
  return s / 2;
}
function relSplit(r) { const o = {}; for (const k in r) { if (k === "gcath") { o.cath=(o.cath||0)+r[k]/2; o.orth=(o.orth||0)+r[k]/2; } else o[k]=(o[k]||0)+r[k]; } return o; }
function dCat(f, a, b) {
  if (a === b) return 0;
  if (f === "gd") { const X = a.split("|"), Y = b.split("|"); const db = X[0]===Y[0] ? 0 : (A.BFAM[X[0]]===A.BFAM[Y[0]] ? 0.5 : 1); return 0.75*db + 0.25*(X[1]===Y[1]?0:1); }
  if (f === "art") { const v = A.ARTD[a+"|"+b]; return v !== undefined ? v : A.ARTD[b+"|"+a]; }
  const h = A.HALF[f] || []; return (h.includes(a+"|"+b) || h.includes(b+"|"+a)) ? 0.5 : 1;
}

function buildBaseD() {
  const d = {};
  const genM = sq(); let mxGen = 0, kk = 0;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const sqf = Math.sqrt(Math.max(0, A.GEN.F[kk++] / A.GEN.scale)); genM[i][j] = genM[j][i] = sqf; if (sqf > mxGen) mxGen = sqf; }
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { genM[i][j] /= mxGen; genM[j][i] /= mxGen; }
  d.gen = genM;
  d.food = sq(); d.cal = sq();
  for (const [i, j] of PAIRS) {
    const a = A.FOOD[codes[i]], b = A.FOOD[codes[j]];
    d.food[i][j] = d.food[j][i] = (a && b) ? (hellPct(a.drink,b.drink)+hellPct(a.fat,b.fat)+hellPct(a.staple,b.staple)+hellPct(a.protein,b.protein))/4 : NaN;
    const x = A.CAL[codes[i]], y = A.CAL[codes[j]];
    d.cal[i][j] = d.cal[j][i] = ruz(A.HOL[codes[i]], A.HOL[codes[j]])/2 + (ovl(x[0],y[0])+ovl(x[1],y[1]))/4;
  }
  for (const f of ["fam","learn","civ","ind"]) {
    const cols = A.IND[f].map(([label, valMap]) => {
      const vals = {}; let mn = Infinity, mx = -Infinity;
      for (const c of codes) { const v = valMap[c]; if (v !== null && v !== undefined && Number.isFinite(v)) { vals[c]=v; if(v<mn)mn=v; if(v>mx)mx=v; } }
      return { label, vals, span: mx - mn };
    });
    const M = sq();
    for (const [i, j] of PAIRS) {
      let s = 0, c = 0;
      for (const col of cols) { const u = col.vals[codes[i]], v = col.vals[codes[j]]; if (u !== undefined && v !== undefined && col.span > 0) { s += Math.abs(u-v)/col.span; c++; } }
      M[i][j] = M[j][i] = c ? s/c : NaN;
    }
    d[f] = M;
  }
  for (const f of ["gd","lang","scr","con","leg","art"]) {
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
  return d;
}

function cluster(M, idx = allIdx) {
  let nodes = idx.map(k => ({ m: [k], h: 0 }));
  const merges = [];
  while (nodes.length > 1) {
    let bi = 0, bj = 1, bd = Infinity;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      let s = 0; for (const x of nodes[i].m) for (const y of nodes[j].m) s += M[x][y];
      const dd = s / (nodes[i].m.length * nodes[j].m.length);
      if (dd < bd) { bd = dd; bi = i; bj = j; }
    }
    const nd = { l: nodes[bi], r: nodes[bj], m: [...nodes[bi].m, ...nodes[bj].m], h: bd };
    merges.push(nd); nodes.splice(bj, 1); nodes.splice(bi, 1); nodes.push(nd);
  }
  return { root: nodes[0], merges };
}
function cutTree(T, k) {
  let g = [T.root];
  while (g.length < k) {
    let best = -1, bh = -1;
    g.forEach((nd, i) => { if (nd.l && nd.h > bh) { bh = nd.h; best = i; } });
    if (best < 0) break;
    const nd = g.splice(best, 1)[0]; g.push(nd.l, nd.r);
  }
  return g;
}
function silhouette(M, lab) {
  const keys = Object.keys(lab).map(Number), byG = {};
  keys.forEach(k => { (byG[lab[k]] = byG[lab[k]] || []).push(k); });
  let tot = 0;
  for (const i of keys) {
    const own = byG[lab[i]]; if (own.length <= 1) continue;
    let a = 0; for (const j of own) if (j !== i) a += M[i][j]; a /= (own.length - 1);
    let b = Infinity;
    for (const g of Object.keys(byG)) { if (Number(g) === lab[i]) continue; let s = 0; for (const j of byG[g]) s += M[i][j]; const avg = s/byG[g].length; if (avg < b) b = avg; }
    tot += (b - a) / Math.max(a, b);
  }
  return tot / keys.length;
}
function coph(T, M) {
  const C = sq(M.length);
  (function walk(nd) { if (!nd.l) return; walk(nd.l); walk(nd.r); for (const x of nd.l.m) for (const y of nd.r.m) C[x][y]=C[y][x]=nd.h; })(T.root);
  return corr(PAIRS.map(([i,j]) => C[i][j]), PAIRS.map(([i,j]) => M[i][j]));
}
function ari(L1, L2) {
  const tab = {}, rS = {}, cS = {};
  for (const x of allIdx) { const a=L1[x], b=L2[x], k=a+"|"+b; tab[k]=(tab[k]||0)+1; rS[a]=(rS[a]||0)+1; cS[b]=(cS[b]||0)+1; }
  const c2 = v => v*(v-1)/2;
  let sn=0, sa=0, sb=0;
  for (const k in tab) sn+=c2(tab[k]); for (const k in rS) sa+=c2(rS[k]); for (const k in cS) sb+=c2(cS[k]);
  const tot = c2(N), exp = sa*sb/tot, den = 0.5*(sa+sb)-exp;
  return den === 0 ? 1 : (sn - exp) / den;
}
function outliersOf(M) {
  const md = allIdx.map(i => { let s=0; for (const j of allIdx) if (j!==i) s+=M[i][j]; return s/(N-1); });
  const med = arr => { const s=[...arr].sort((a,b)=>a-b), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
  const m = med(md), mad = med(md.map(x => Math.abs(x-m)));
  const out = [], z = {};
  allIdx.forEach((i, q) => { z[i] = mad > 0 ? 0.6745*(md[q]-m)/mad : 0; if (z[i] > 3.5) out.push(i); });
  return { out, z };
}
const CWANCH = [["FRA","ENG","BAV"],["RUS","SRB","BUL"]];
function cwPart(T, M, fixedOut) {
  const outList = fixedOut !== undefined ? fixedOut : outliersOf(M).out;
  const isO = new Set(outList);
  let k, gs, big;
  for (k = 2; k <= N; k++) { gs = cutTree(T, k); big = gs.map(g => g.m.filter(x => !isO.has(x))).filter(m => m.length >= 4); if (big.length >= 2) break; }
  if (!big || big.length < 2) big = [big?.[0]||[], []];
  const first = list => { for (const c of list) { const x = IDX[c]; if (x !== undefined && !isO.has(x)) return x; } return -1; };
  const aw = first(CWANCH[0]), ae = first(CWANCH[1]);
  let wi = 0; if (aw >= 0) wi = big[1].includes(aw) ? 1 : 0; else if (ae >= 0) wi = big[0].includes(ae) ? 1 : 0;
  const lab = {}, groups = [[],[],[]];
  for (const x of allIdx) { const l = big[wi].includes(x) ? 0 : (big[1-wi].includes(x) ? 1 : 2); lab[x] = l; groups[l].push(x); }
  return { lab, k, groups };
}
function runModel(facList, dMap, B = 200) {
  const V = {}, S = {}, C = {};
  for (const f of facList) { V[f] = PAIRS.map(([i,j]) => dMap[f][i][j]); S[f] = sdev(V[f]); }
  for (const f of facList) { C[f] = {}; for (const g of facList) C[f][g] = corr(V[f], V[g]); }
  const RED = {}; let tR = 0;
  for (const f of facList) { let u = 1; for (const g of facList) if (g !== f) u += Math.max(0, C[f][g]); RED[f] = 1/u; tR += RED[f]; }
  for (const f of facList) RED[f] /= tR;
  const coef = w => { const o = {}; let t = 0; for (const f of facList) { o[f] = w[f]/S[f]; t += o[f]; } for (const f of facList) o[f] /= t; return o; };
  const OM = coef(RED);
  const combine = w => {
    const M = sq();
    for (const [i, j] of PAIRS) { let s=0, t=0; for (const f of facList) { const x=dMap[f][i][j]; if (x===x) { s+=w[f]*x; t+=w[f]; } } M[i][j]=M[j][i]=t?s/t:NaN; }
    return M;
  };
  const M0 = combine(OM);
  const outRes = outliersOf(M0), OUT0 = outRes.out;
  // Influence
  const parts = Object.fromEntries(facList.map(f => [f, new Float64Array(PAIRS.length)])), Dv = new Float64Array(PAIRS.length);
  PAIRS.forEach(([i,j], k) => { let t=0; for (const f of facList) if (V[f][k]===V[f][k]) t+=OM[f]; for (const f of facList) { const x=V[f][k]; parts[f][k]=x===x?(OM[f]/t)*x:0; Dv[k]+=parts[f][k]; } });
  const mD = mean(Dv); let vD = 0; for (let k=0;k<PAIRS.length;k++) vD+=(Dv[k]-mD)**2;
  const INF = {}; for (const f of facList) { const mf=mean(parts[f]); let c=0; for (let k=0;k<PAIRS.length;k++) c+=(parts[f][k]-mf)*(Dv[k]-mD); INF[f]=c/vD; }
  // Bootstrap
  let seed = 31; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const H = sq(), labs = [];
  for (let b = 0; b < B; b++) {
    const items = []; for (let q=0;q<facList.length;q++) items.push(facList[Math.floor(rng()*facList.length)]);
    const v = {}; let tot = 0;
    items.forEach((f, i) => { let u = 1; items.forEach((g, j) => { if (i !== j) u += Math.max(0, C[f][g]); }); v[f]=(v[f]||0)+1/u; tot+=1/u; });
    const w = {}; for (const f of facList) w[f] = (v[f]||0)/tot + 1e-12;
    const M = combine(coef(w)), T = cluster(M);
    (function walk(nd) { if (!nd.l) return; walk(nd.l); walk(nd.r); for (const x of nd.l.m) for (const y of nd.r.m) { H[x][y]+=nd.h/B; H[y][x]+=nd.h/B; } })(T.root);
    labs.push(cwPart(T, M, OUT0).lab);
  }
  const TREE = cluster(H), CWP = cwPart(TREE, M0, OUT0);
  const SUPP = allIdx.map(i => labs.filter(l => l[i] === CWP.lab[i]).length / B);
  const exact = labs.filter(l => allIdx.every(x => l[x] === CWP.lab[x])).length;
  const unres = allIdx.filter(k => CWP.lab[k] < 2 && SUPP[k] < 0.5).map(k => codes[k]);
  const firm = allIdx.filter(k => CWP.lab[k] < 2 && SUPP[k] >= 0.95).length;
  const minSupp = Math.min(...allIdx.filter(k => CWP.lab[k] < 2).map(k => SUPP[k]));
  return { C, RED, OM, INF, M0, OUT0, z: outRes.z, TREE, CWP, SUPP, exact, B, unres, firm, minSupp, sil: silhouette(M0, CWP.lab), coph: coph(TREE, M0) };
}

// =========================================================================
// Build D-PLACE EA / Giuliano-Nunn (2018) Variable Distance Matrices
// =========================================================================
const ISO3_MAP = {
  ISL:"ISL", NOR:"NOR", SWE:"SWE", FIN:"FIN", DEN:"DNK",
  EST:"EST", LAT:"LVA", LIT:"LTU", RUS:"RUS", BLR:"BLR", POL:"POL",
  IRL:"IRL", ULS:"GBR", SCO:"GBR", ENG:"GBR", NLD:"NLD", BEL:"BEL", LUX:"LUX",
  NGR:"DEU", RHI:"DEU", SWA:"DEU", BAV:"DEU", BOH:"CZE", SLK:"SVK", GAL:"UKR", UKR:"UKR",
  FRA:"FRA", SUI:"CHE", AUT:"AUT", HUN:"HUN", ROM:"ROU", MOL:"MDA",
  POR:"PRT", ESP:"ESP", NIT:"ITA", MEZ:"ITA", SAR:"ITA",
  SLO:"SVN", CRO:"HRV", BOS:"BIH", SRB:"YUG", MNE:"YUG", MAC:"MKD", ALB:"ALB", BUL:"BGR", GRE:"GRC",
  USA:"USA", CAN:"CAN", QUE:"CAN", AUS:"AUS", NZL:"NZL", ISR:"ISR", ASH: null,
};

function makeGNHelper(gnData, opts = {}) {
  const byIso = new Map(gnData.rows.map(r => [r.isocode, r]));
  const varCols = new Map();
  gnData.vnames.forEach((vn, i) => {
    const m = vn.match(/^(v\d+)_grp(\d+)$/);
    if (m) { if (!varCols.has(m[1])) varCols.set(m[1], []); varCols.get(m[1]).push({ col: vn, grp: Number(m[2]), label: gnData.vlabels[i] }); }
  });
  const getRow = (u) => {
    // Optional artifact-clean mapping: NZL European-derived -> AUS/GBR, ISR excluded if excludeAncientISR
    if (opts.excludeAncientISR && u === "ISR") return null;
    if (opts.cleanNZL && u === "NZL") return byIso.get("AUS");
    if (opts.cleanQUE && u === "QUE") return byIso.get("FRA"); // FRA in GN is Cf5 French Canadians!
    const iso = ISO3_MAP[u];
    return iso ? byIso.get(iso) || null : null;
  };
  const getDistVec = (u, vid) => {
    const r = getRow(u); if (!r) return null;
    const cols = varCols.get(vid); if (!cols) return null;
    const missCol = cols.find(c => /missing|insufficient|no data|not coded/i.test(c.label));
    const validCols = cols.filter(c => c !== missCol);
    let vs = 0; const vec = [];
    for (const c of validCols) { const v = r[c.col] ?? 0; vec.push(v); vs += v; }
    return vs >= 0.5 ? vec.map(x => x / vs) : null;
  };
  const MID = [0.025, 0.105, 0.205, 0.305, 0.405, 0.505, 0.605, 0.705, 0.805, 0.93];
  const getSubsist5 = (u) => {
    const r = getRow(u); if (!r) return null;
    const vals = ["v1","v2","v3","v4","v5"].map(vid => {
      const cols = varCols.get(vid); let s = 0, w = 0;
      cols.forEach((c, idx) => { const v = r[c.col] ?? 0; s += v * MID[idx]; w += v; });
      return w >= 0.5 ? s / w : NaN;
    });
    if (vals.some(x => x !== x)) return null;
    const tot = vals.reduce((a, b) => a + b, 0);
    return tot > 0 ? vals.map(x => x / tot) : null;
  };
  const getOrdMean = (u, vid) => {
    const vec = getDistVec(u, vid); if (!vec) return NaN;
    let s = 0; vec.forEach((p, idx) => { s += p * idx; });
    return s / Math.max(1, vec.length - 1);
  };
  const tvdMat = (vid) => {
    const vecs = codes.map(u => getDistVec(u, vid));
    const M = sq();
    for (const [i, j] of PAIRS) M[i][j] = M[j][i] = (vecs[i] && vecs[j]) ? tvd(vecs[i], vecs[j]) : NaN;
    return M;
  };
  const ordMat = (vid) => {
    const vals = codes.map(u => getOrdMean(u, vid));
    const valid = vals.filter(x => x === x);
    const span = Math.max(...valid) - Math.min(...valid);
    const M = sq();
    for (const [i, j] of PAIRS) M[i][j] = M[j][i] = (vals[i]===vals[i] && vals[j]===vals[j] && span > 0) ? Math.abs(vals[i]-vals[j])/span : NaN;
    return M;
  };
  const avgMat = (mats) => {
    const M = sq();
    for (const [i, j] of PAIRS) {
      let s = 0, c = 0;
      for (const m of mats) { const x = m[i][j]; if (x === x) { s += x; c++; } }
      M[i][j] = M[j][i] = c ? s / c : NaN;
    }
    return M;
  };
  const sub5Mat = () => {
    const vecs = codes.map(u => getSubsist5(u));
    const M = sq();
    for (const [i, j] of PAIRS) M[i][j] = M[j][i] = (vecs[i] && vecs[j]) ? hellProb(vecs[i], vecs[j]) : NaN;
    return M;
  };
  const coverage = (M) => {
    let ok = 0;
    for (let i = 0; i < N; i++) {
      let has = false;
      for (let j = 0; j < N; j++) if (i !== j && M[i][j] === M[i][j]) { has = true; break; }
      if (has) ok++;
    }
    return ok;
  };
  // Spearman-Brown reliability across component matrices
  const sbRel = (mats) => {
    const k = mats.length;
    if (k < 2) return NaN;
    const vs = mats.map(M => PAIRS.map(([i,j]) => M[i][j]));
    let s = 0, c = 0;
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) { const r = corr(vs[a], vs[b]); if (r === r) { s += r; c++; } }
    const rbar = c ? s / c : NaN;
    return (k * rbar) / (1 + (k - 1) * rbar);
  };
  return { getDistVec, getSubsist5, tvdMat, ordMat, avgMat, sub5Mat, coverage, sbRel };
}

const baseD = buildBaseD();
const baseRes = runModel(A.FAC, baseD, 200);
console.log(`=== 53-UNIT BASELINE (13 facets) ===`);
console.log(`SIL=${baseRes.sil.toFixed(4)} | coph=${baseRes.coph.toFixed(4)} | exact=${baseRes.exact}/${baseRes.B} | firm=${baseRes.firm} | minSupp=${(100*baseRes.minSupp).toFixed(0)}% | unres=${baseRes.unres.join(",")||"none"} | OUT=${baseRes.OUT0.map(k=>codes[k]).join(",")}`);

// Test candidate D-PLACE EA constructs under BOTH:
//   (1) Raw GN2018 EE+Sib (unmodified)
//   (2) Artifact-cleaned GN2018 EE+Sib (NZL European-derived, ISR excluded from ancient Cj3)
//   (3) Artifact-cleaned GN2018 EE+Sib+WES (adds English, Germans, Danes, Finns!)
for (const [label, gnObj, opts] of [
  ["GN2018 EE+Sib (raw)", gnEE, {}],
  ["GN2018 EE+Sib (clean NZL/ISR)", gnEE, { cleanNZL: true, excludeAncientISR: true }],
  ["GN2018 EE+Sib+WES (clean NZL/ISR)", gnWES, { cleanNZL: true, excludeAncientISR: true }],
]) {
  console.log(`\n================ ${label} ================`);
  const H = makeGNHelper(gnObj, opts);

  // Build candidate D-PLACE EA constructs (STRICTLY excluding KII19's v8, v9, v15, v25, v43!)
  const mSub5 = H.sub5Mat();                        // EA001-EA005 5-part subsistence Hellinger
  const mAgrInt = H.tvdMat("v28");                  // EA028 agricultural intensity
  const mDomAct = H.tvdMat("v42");                  // EA042 dominant subsistence activity
  const mSubAll = H.avgMat([mSub5, mAgrInt, mDomAct]);

  const mMarTx = H.tvdMat("v6");                    // EA006 marriage transactions
  const mRes11 = H.tvdMat("v11");                   // EA011 transfer of residence at marriage
  const mRes12 = H.tvdMat("v12");                   // EA012 marital residence with kin
  const mInh74 = H.tvdMat("v74");                   // EA074 land inheritance rule
  const mInh75 = H.tvdMat("v75");                   // EA075 land inheritance distribution
  const mMarInh = H.avgMat([mMarTx, mRes12, mInh74, mInh75]);
  const mMarRes = H.avgMat([mMarTx, mRes11, mRes12]);

  const mSet30 = H.tvdMat("v30");                   // EA030 settlement patterns
  const mCom31 = H.ordMat("v31");                   // EA031 community size
  const mLoc32 = H.ordMat("v32");                   // EA032 local jurisdictional hierarchy
  const mPol33 = H.ordMat("v33");                   // EA033 beyond-local hierarchy
  const mCls66 = H.tvdMat("v66");                   // EA066 class stratification
  const mSlv70 = H.tvdMat("v70");                   // EA070 slavery
  const mSocPol = H.avgMat([mSet30, mCom31, mLoc32, mPol33, mCls66, mSlv70]);

  const mGen50 = H.tvdMat("v50");
  const mGen51 = H.tvdMat("v51");
  const mGen52 = H.tvdMat("v52");
  const mGen53 = H.tvdMat("v53");
  const mGen54 = H.tvdMat("v54");
  const mGender = H.avgMat([mGen50, mGen51, mGen52, mGen53, mGen54]);

  const candidates = [
    ["ea_sub5 (v1-v5 Hellinger)", mSub5, [H.ordMat("v3"), H.ordMat("v4"), H.ordMat("v5")]],
    ["ea_sub_all (sub5+v28+v42)", mSubAll, [mSub5, mAgrInt, mDomAct]],
    ["ea_mar_res (v6+v11+v12)", mMarRes, [mMarTx, mRes11, mRes12]],
    ["ea_mar_inh (v6+v12+v74+v75)", mMarInh, [mMarTx, mRes12, mInh74, mInh75]],
    ["ea_socpol (v30-33+v66+v70)", mSocPol, [mSet30, mCom31, mLoc32, mPol33, mCls66, mSlv70]],
    ["ea_gender (v50-v54)", mGender, [mGen50, mGen51, mGen52, mGen53, mGen54]],
  ];

  for (const [name, M, parts] of candidates) {
    const vCand = PAIRS.map(([i,j]) => M[i][j]);
    const cov = H.coverage(M);
    const sd = sdev(vCand);
    const rel = H.sbRel(parts);
    // Correlations with all 13 existing facets
    const corrs = A.FAC.map(f => [f, corr(vCand, PAIRS.map(([i,j]) => baseD[f][i][j]))]).sort((a,b) => Math.abs(b[1]) - Math.abs(a[1]));
    const top3 = corrs.slice(0, 3).map(([f, r]) => `${f}=${r.toFixed(2)}`).join(", ");
    // Add as 14th standalone facet and evaluate impact
    const d14 = { ...baseD, cand: M };
    const r14 = runModel([...A.FAC, "cand"], d14, 150);
    const a14 = ari(baseRes.CWP.lab, r14.CWP.lab);
    const moved = allIdx.filter(k => baseRes.CWP.lab[k] !== r14.CWP.lab[k]).map(k => codes[k]);
    console.log(
      `${name.padEnd(28)} | cov=${cov}/53 | SD=${sd.toFixed(3)} | SB_rel=${rel.toFixed(2)} | ` +
      `topR: ${top3.padEnd(32)} | +14th: INF=${(100*r14.INF.cand).toFixed(1)}% ARI=${a14.toFixed(3)} SIL=${r14.sil.toFixed(3)} coph=${r14.coph.toFixed(3)} exact=${r14.exact}/${r14.B} moved=${moved.join(",")||"NONE"}`
    );
  }

  // Also test INCORPORATING non-overlapping D-PLACE indicators into EXISTING facets:
  // (a) Incorporating ea_mar_res (v6, v12) into Family & kinship (fam)
  const dFamPlus = { ...baseD };
  // Recompute fam with 4 indicators: KII19, HAJ, COUS, + EA006 (v6) & EA012 (v12)
  const famM = sq();
  const famParts = [
    ...A.IND.fam.map(([lbl, vm]) => {
      const vals = {}; let mn = Infinity, mx = -Infinity;
      for (const c of codes) { const v = vm[c]; if (v !== null && v !== undefined && Number.isFinite(v)) { vals[c]=v; if(v<mn)mn=v; if(v>mx)mx=v; } }
      const M = sq(); for (const [i,j] of PAIRS) M[i][j]=M[j][i]=(vals[codes[i]]!==undefined && vals[codes[j]]!==undefined) ? Math.abs(vals[codes[i]]-vals[codes[j]])/(mx-mn) : NaN;
      return M;
    }),
    mMarTx, mRes12
  ];
  for (const [i, j] of PAIRS) {
    let s = 0, c = 0; for (const m of famParts) { if (m[i][j]===m[i][j]) { s+=m[i][j]; c++; } }
    famM[i][j] = famM[j][i] = c ? s/c : NaN;
  }
  dFamPlus.fam = famM;
  const rFamPlus = runModel(A.FAC, dFamPlus, 150);
  const famRelOld = H.sbRel(famParts.slice(0, 3));
  const famRelNew = H.sbRel(famParts);
  console.log(`  [Incorp fam + v6,v12] SB_rel: ${famRelOld.toFixed(2)} -> ${famRelNew.toFixed(2)} | fam INF: ${(100*baseRes.INF.fam).toFixed(1)}% -> ${(100*rFamPlus.INF.fam).toFixed(1)}% | ARI=${ari(baseRes.CWP.lab, rFamPlus.CWP.lab).toFixed(3)} | SIL=${rFamPlus.sil.toFixed(4)} | coph=${rFamPlus.coph.toFixed(4)} | exact=${rFamPlus.exact}/${rFamPlus.B} | moved=${allIdx.filter(k=>baseRes.CWP.lab[k]!==rFamPlus.CWP.lab[k]).map(k=>codes[k]).join(",")||"NONE"}`);

  // (b) Incorporating ea_sub5 (v1-v5) into Foodways (food)
  const dFoodPlus = { ...baseD };
  const foodSubM = sq();
  for (const [i, j] of PAIRS) {
    const a = baseD.food[i][j], b = mSub5[i][j];
    foodSubM[i][j] = foodSubM[j][i] = (a===a && b===b) ? 0.5*a + 0.5*b : (a===a ? a : b);
  }
  dFoodPlus.food = foodSubM;
  const rFoodPlus = runModel(A.FAC, dFoodPlus, 150);
  console.log(`  [Incorp food + ea_sub5] r(food,sub5)=${corr(PAIRS.map(([i,j])=>baseD.food[i][j]), PAIRS.map(([i,j])=>mSub5[i][j])).toFixed(2)} | food INF: ${(100*baseRes.INF.food).toFixed(1)}% -> ${(100*rFoodPlus.INF.food).toFixed(1)}% | ARI=${ari(baseRes.CWP.lab, rFoodPlus.CWP.lab).toFixed(3)} | SIL=${rFoodPlus.sil.toFixed(4)} | coph=${rFoodPlus.coph.toFixed(4)} | moved=${allIdx.filter(k=>baseRes.CWP.lab[k]!==rFoodPlus.CWP.lab[k]).map(k=>codes[k]).join(",")||"NONE"}`);
}
