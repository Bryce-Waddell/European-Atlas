import fs from "fs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const gnWES = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib_wes.json", "utf8"));

const R = A.R, I = A.I, N = R.length;
const codes = R.map(d => d[0]);
const IDX = Object.fromEntries(codes.map((c, i) => [c, i]));
const PAIRS = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push([i, j]);
const allIdx = Array.from({ length: N }, (_, k) => k);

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
  const indParts = {};
  for (const f of ["fam","learn","civ","ind"]) {
    const cols = A.IND[f].map(([label, valMap]) => {
      const vals = {}; let mn = Infinity, mx = -Infinity;
      for (const c of codes) { const v = valMap[c]; if (v !== null && v !== undefined && Number.isFinite(v)) { vals[c]=v; if(v<mn)mn=v; if(v>mx)mx=v; } }
      const M = sq();
      for (const [i, j] of PAIRS) M[i][j]=M[j][i]=(vals[codes[i]]!==undefined && vals[codes[j]]!==undefined && mx>mn) ? Math.abs(vals[codes[i]]-vals[codes[j]])/(mx-mn) : NaN;
      return { label, M };
    });
    indParts[f] = cols;
    const M = sq();
    for (const [i, j] of PAIRS) {
      let s = 0, c = 0; for (const col of cols) { const x = col.M[i][j]; if (x === x) { s += x; c++; } }
      M[i][j] = M[j][i] = c ? s / c : NaN;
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
  return { d, indParts, mxGen };
}

function cluster(M, idx) {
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
function silhouette(M, lab, idx) {
  const byG = {}; idx.forEach(k => { (byG[lab[k]] = byG[lab[k]] || []).push(k); });
  let tot = 0;
  for (const i of idx) {
    const own = byG[lab[i]]; if (own.length <= 1) continue;
    let a = 0; for (const j of own) if (j !== i) a += M[i][j]; a /= (own.length - 1);
    let b = Infinity;
    for (const g of Object.keys(byG)) { if (Number(g) === lab[i]) continue; let s = 0; for (const j of byG[g]) s += M[i][j]; const avg = s/byG[g].length; if (avg < b) b = avg; }
    tot += (b - a) / Math.max(a, b);
  }
  return tot / idx.length;
}
function coph(T, M, pairs) {
  const C = sq(M.length);
  (function walk(nd) { if (!nd.l) return; walk(nd.l); walk(nd.r); for (const x of nd.l.m) for (const y of nd.r.m) C[x][y]=C[y][x]=nd.h; })(T.root);
  return corr(pairs.map(([i,j]) => C[i][j]), pairs.map(([i,j]) => M[i][j]));
}
function ari(L1, L2, idx) {
  const tab = {}, rS = {}, cS = {};
  for (const x of idx) { const a=L1[x], b=L2[x], k=a+"|"+b; tab[k]=(tab[k]||0)+1; rS[a]=(rS[a]||0)+1; cS[b]=(cS[b]||0)+1; }
  const c2 = v => v*(v-1)/2;
  let sn=0, sa=0, sb=0;
  for (const k in tab) sn+=c2(tab[k]); for (const k in rS) sa+=c2(rS[k]); for (const k in cS) sb+=c2(cS[k]);
  const tot = c2(idx.length), exp = sa*sb/tot, den = 0.5*(sa+sb)-exp;
  return den === 0 ? 1 : (sn - exp) / den;
}
function outliersOf(M, idx) {
  const md = idx.map(i => { let s=0; for (const j of idx) if (j!==i) s+=M[i][j]; return s/(idx.length-1); });
  const med = arr => { const s=[...arr].sort((a,b)=>a-b), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
  const m = med(md), mad = med(md.map(x => Math.abs(x-m)));
  const out = [], z = {};
  idx.forEach((i, q) => { z[i] = mad > 0 ? 0.6745*(md[q]-m)/mad : 0; if (z[i] > 3.5) out.push(i); });
  return { out, z };
}
const CWANCH = [["FRA","ENG","BAV"],["RUS","SRB","BUL"]];
function cwPart(T, M, idx, fixedOut, idxMap = IDX) {
  const outList = fixedOut !== undefined ? fixedOut : outliersOf(M, idx).out;
  const isO = new Set(outList), inI = new Set(idx);
  let k, gs, big;
  for (k = 2; k <= idx.length; k++) { gs = cutTree(T, k); big = gs.map(g => g.m.filter(x => inI.has(x) && !isO.has(x))).filter(m => m.length >= 4); if (big.length >= 2) break; }
  if (!big || big.length < 2) big = [big?.[0]||[], []];
  const first = list => { for (const c of list) { const x = idxMap[c]; if (x !== undefined && inI.has(x) && !isO.has(x)) return x; } return -1; };
  const aw = first(CWANCH[0]), ae = first(CWANCH[1]);
  let wi = 0; if (aw >= 0) wi = big[1].includes(aw) ? 1 : 0; else if (ae >= 0) wi = big[0].includes(ae) ? 1 : 0;
  const lab = {}, groups = [[],[],[]];
  for (const x of idx) { const l = big[wi].includes(x) ? 0 : (big[1-wi].includes(x) ? 1 : 2); lab[x] = l; groups[l].push(x); }
  return { lab, k, groups };
}

function runModel(facList, dMap, opts = {}) {
  const n = dMap[facList[0]].length;
  const idx = Array.from({ length: n }, (_, k) => k);
  const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  const V = {}, S = {}, C = {}, Cuse = {};
  for (const f of facList) { V[f] = pairs.map(([i,j]) => dMap[f][i][j]); S[f] = sdev(V[f]); }
  for (const f of facList) {
    C[f] = {}; Cuse[f] = {};
    for (const g of facList) {
      let r = corr(V[f], V[g]);
      C[f][g] = r;
      if (opts.attenuate && f !== g && opts.rel?.[f] && opts.rel?.[g]) {
        r = Math.max(-1, Math.min(1, r / Math.sqrt(opts.rel[f] * opts.rel[g])));
      }
      Cuse[f][g] = r;
    }
  }
  const RED = {}; let tR = 0;
  for (const f of facList) { let u = 1; for (const g of facList) if (g !== f) u += Math.max(0, Cuse[f][g]); RED[f] = 1/u; tR += RED[f]; }
  for (const f of facList) RED[f] /= tR;
  const coef = w => { const o = {}; let t = 0; for (const f of facList) { o[f] = w[f]/S[f]; t += o[f]; } for (const f of facList) o[f] /= t; return o; };
  const OM = coef(RED);
  const combine = w => {
    const M = sq(n);
    for (const [i, j] of pairs) { let s=0, t=0; for (const f of facList) { const x=dMap[f][i][j]; if (x===x) { s+=w[f]*x; t+=w[f]; } } M[i][j]=M[j][i]=t?s/t:NaN; }
    return M;
  };
  const M0 = combine(OM);
  const outRes = outliersOf(M0, idx), OUT0 = outRes.out;
  const parts = Object.fromEntries(facList.map(f => [f, new Float64Array(pairs.length)])), Dv = new Float64Array(pairs.length);
  pairs.forEach(([i,j], k) => { let t=0; for (const f of facList) if (V[f][k]===V[f][k]) t+=OM[f]; for (const f of facList) { const x=V[f][k]; parts[f][k]=x===x?(OM[f]/t)*x:0; Dv[k]+=parts[f][k]; } });
  const mD = mean(Dv); let vD = 0; for (let k=0;k<pairs.length;k++) vD+=(Dv[k]-mD)**2;
  const INF = {}; for (const f of facList) { const mf=mean(parts[f]); let c=0; for (let k=0;k<pairs.length;k++) c+=(parts[f][k]-mf)*(Dv[k]-mD); INF[f]=c/vD; }
  const B = opts.B ?? 300;
  let seed = 31; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const H = sq(n), labs = [];
  for (let b = 0; b < B; b++) {
    const items = []; for (let q=0;q<facList.length;q++) items.push(facList[Math.floor(rng()*facList.length)]);
    const v = {}; let tot = 0;
    items.forEach((f, i) => { let u = 1; items.forEach((g, j) => { if (i !== j) u += Math.max(0, Cuse[f][g]); }); v[f]=(v[f]||0)+1/u; tot+=1/u; });
    const w = {}; for (const f of facList) w[f] = (v[f]||0)/tot + 1e-12;
    const M = combine(coef(w)), T = cluster(M, idx);
    (function walk(nd) { if (!nd.l) return; walk(nd.l); walk(nd.r); for (const x of nd.l.m) for (const y of nd.r.m) { H[x][y]+=nd.h/B; H[y][x]+=nd.h/B; } })(T.root);
    labs.push(cwPart(T, M, idx, OUT0, opts.idxMap || IDX).lab);
  }
  const TREE = cluster(H, idx), CWP = cwPart(TREE, M0, idx, OUT0, opts.idxMap || IDX);
  const SUPP = idx.map(i => labs.filter(l => l[i] === CWP.lab[i]).length / B);
  const exact = labs.filter(l => idx.every(x => l[x] === CWP.lab[x])).length;
  return { C, RED, OM, INF, M0, OUT0, z: outRes.z, TREE, CWP, SUPP, exact, B, sil: silhouette(M0, CWP.lab, idx), coph: coph(TREE, M0, pairs) };
}

// =========================================================================
// 1. Compute EXACT 53-unit FREL (both raw r12 and Spearman-Brown rho_f)
// =========================================================================
const base = buildBaseD();
const baseD = base.d;
const vOf = M => PAIRS.map(([i,j]) => M[i][j]);
const sb = (r, k) => k * r / (1 + (k - 1) * r);
const relRaw = {}, relSB = {};

// Dual-checked 6 facets
// gen: odd/even autosome r from A.GEN.relSqrt
relRaw.gen = A.GEN.relSqrt; relSB.gen = A.GEN.relSqrt;
// gd: ERA5 climate vector Euclidean
const eraKeys = codes.map(c => A.DUAL.ERA5[c]);
const eraD = PAIRS.map(([i,j]) => { const a=eraKeys[i], b=eraKeys[j]; if (!a||!b) return NaN; return Math.hypot(...a.map((x,k)=>x-b[k])); });
relRaw.gd = corr(vOf(baseD.gd), eraD); relSB.gd = sb(relRaw.gd, 2);
// lang: ASJP_U
relRaw.lang = corr(vOf(baseD.lang), A.DUAL.ASJP_U); relSB.lang = sb(relRaw.lang, 2);
// scr: SCRCLDR (or SCR_CLDR? Check key names!)
console.log("DUAL keys:", Object.keys(A.DUAL));
// Compute remaining FREL carefully using exact DUAL keys
const scrKey = Object.keys(A.DUAL).find(k => /SCR/i.test(k));
const conKey = Object.keys(A.DUAL).find(k => /CON|WRP/i.test(k));
const legKey = Object.keys(A.DUAL).find(k => /LEG/i.test(k));
const artKey = Object.keys(A.DUAL).find(k => /ART/i.test(k));
const scrD2 = PAIRS.map(([i,j]) => treeD("scr", A.DUAL[scrKey][codes[i]], A.DUAL[scrKey][codes[j]]));
const conD2 = PAIRS.map(([i,j]) => treeD("rel", relSplit(A.DUAL[conKey][codes[i]]), relSplit(A.DUAL[conKey][codes[j]])));
const legD2 = PAIRS.map(([i,j]) => treeD("leg", A.DUAL[legKey][codes[i]], A.DUAL[legKey][codes[j]]));
const artD2 = PAIRS.map(([i,j]) => { const a=A.DUAL[artKey][codes[i]], b=A.DUAL[artKey][codes[j]]; if(!a||!b) return NaN; let s=0; for(let k=0;k<a.length;k++) s+=Math.sqrt(a[k]*b[k]); return Math.sqrt(Math.max(0,1-s)); });
relRaw.scr = corr(vOf(baseD.scr), scrD2); relSB.scr = sb(relRaw.scr, 2);
relRaw.con = corr(vOf(baseD.con), conD2); relSB.con = sb(relRaw.con, 2);
relRaw.leg = corr(vOf(baseD.leg), legD2); relSB.leg = sb(relRaw.leg, 2);
relRaw.art = corr(vOf(baseD.art), artD2); relSB.art = sb(relRaw.art, 2);
// Multi-part facets
// cal: stat holidays vs household customs
const calHol = PAIRS.map(([i,j]) => ruz(A.HOL[codes[i]], A.HOL[codes[j]]));
const calCus = PAIRS.map(([i,j]) => (ovl(A.CAL[codes[i]][0], A.CAL[codes[j]][0]) + ovl(A.CAL[codes[i]][1], A.CAL[codes[j]][1])) / 2);
relRaw.cal = corr(calHol, calCus); relSB.cal = sb(relRaw.cal, 2);
// food: 4 Hellinger parts
const fParts = ["drink","fat","staple","protein"].map(q => PAIRS.map(([i,j]) => { const a=A.FOOD[codes[i]], b=A.FOOD[codes[j]]; return (a&&b) ? hellPct(a[q], b[q]) : NaN; }));
let fsSum = 0, fsC = 0; for (let a=0;a<4;a++) for (let b=a+1;b<4;b++) { fsSum += corr(fParts[a], fParts[b]); fsC++; }
relRaw.food = fsSum / fsC; relSB.food = sb(relRaw.food, 4);
// IND facets (fam, learn, civ, ind)
for (const f of ["fam","learn","civ","ind"]) {
  const cols = base.indParts[f]; const k = cols.length;
  let s = 0, c = 0;
  for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) { s += corr(vOf(cols[a].M), vOf(cols[b].M)); c++; }
  relRaw[f] = s / c; relSB[f] = sb(relRaw[f], k);
}

console.log("\n=== 53-UNIT RELIABILITY (Raw r_bar vs Spearman-Brown rho_f) ===");
for (const f of A.FAC) console.log(`  ${f.padEnd(6)} raw_r=${relRaw[f].toFixed(3)}   SB_rho=${relSB[f].toFixed(3)}`);

// Rule 6 Attenuation Test (both with SB_rho and with raw_r for the 6 dual-checked facets!)
const relHybrid = { ...relSB };
for (const f of ["gd","lang","scr","con","leg","art"]) relHybrid[f] = relRaw[f];
const m1 = runModel(A.FAC, baseD, { B: 300 });
const m1AttSB = runModel(A.FAC, baseD, { B: 300, attenuate: true, rel: relSB });
const m1AttHyb = runModel(A.FAC, baseD, { B: 300, attenuate: true, rel: relHybrid });
console.log("\n=== RULE 6 ATTENUATION CORRECTION ON 53-UNIT BASELINE ===");
console.log(`Unattenuated (M1):        SIL=${m1.sil.toFixed(4)} | coph=${m1.coph.toFixed(4)} | exact=${m1.exact}/300 | leg INF=${(100*m1.INF.leg).toFixed(2)}% | Ch4 INF=${(100*["con","scr","art","cal"].reduce((s,f)=>s+m1.INF[f],0)).toFixed(2)}%`);
console.log(`Attenuated (SB rho):      ARI=${ari(m1.CWP.lab, m1AttSB.CWP.lab, allIdx).toFixed(3)} | SIL=${m1AttSB.sil.toFixed(4)} | coph=${m1AttSB.coph.toFixed(4)} | exact=${m1AttSB.exact}/300 | leg INF=${(100*m1AttSB.INF.leg).toFixed(2)}% | Ch4 INF=${(100*["con","scr","art","cal"].reduce((s,f)=>s+m1AttSB.INF[f],0)).toFixed(2)}% | moved=${allIdx.filter(k=>m1.CWP.lab[k]!==m1AttSB.CWP.lab[k]).map(k=>codes[k]).join(",")||"NONE"}`);
console.log(`Attenuated (raw 6 dual):  ARI=${ari(m1.CWP.lab, m1AttHyb.CWP.lab, allIdx).toFixed(3)} | SIL=${m1AttHyb.sil.toFixed(4)} | coph=${m1AttHyb.coph.toFixed(4)} | exact=${m1AttHyb.exact}/300 | leg INF=${(100*m1AttHyb.INF.leg).toFixed(2)}% | Ch4 INF=${(100*["con","scr","art","cal"].reduce((s,f)=>s+m1AttHyb.INF[f],0)).toFixed(2)}% | moved=${allIdx.filter(k=>m1.CWP.lab[k]!==m1AttHyb.CWP.lab[k]).map(k=>codes[k]).join(",")||"NONE"}`);

// =========================================================================
// 2. Compare Candidate D-PLACE-Integrated Models (M1, M2, M3, M4)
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
const byIso = new Map(gnEE.rows.map(r => [r.isocode, r]));
const varCols = new Map();
gnEE.vnames.forEach((vn, i) => {
  const m = vn.match(/^(v\d+)_grp(\d+)$/);
  if (m) { if (!varCols.has(m[1])) varCols.set(m[1], []); varCols.get(m[1]).push({ col: vn, grp: Number(m[2]), label: gnEE.vlabels[i] }); }
});
const MID = [0.025, 0.105, 0.205, 0.305, 0.405, 0.505, 0.605, 0.705, 0.805, 0.93];
function makeDplaceMats(unitCodes, cleanArtifacts = true) {
  const n = unitCodes.length, pairs = [];
  for (let i=0;i<n;i++) for (let j=i+1;j<n;j++) pairs.push([i,j]);
  const getRow = u => {
    if (cleanArtifacts && u === "ISR") return null; // Cj3 is 800 BCE Iron Age Hebrews
    if (cleanArtifacts && u === "NZL") return byIso.get("AUS"); // GN2018 NZL is 1820 Maori
    const iso = ISO3_MAP[u]; return iso ? byIso.get(iso) || null : null;
  };
  const getVec = (u, vid) => {
    const r = getRow(u); if (!r) return null;
    const cols = varCols.get(vid), miss = cols.find(c => /missing|insufficient|no data|not coded/i.test(c.label));
    const vc = cols.filter(c => c !== miss);
    let vs = 0; const vec = []; for (const c of vc) { const v = r[c.col] ?? 0; vec.push(v); vs += v; }
    return vs >= 0.5 ? vec.map(x => x / vs) : null;
  };
  const getSub5 = u => {
    const r = getRow(u); if (!r) return null;
    const vals = ["v1","v2","v3","v4","v5"].map(vid => {
      const cols = varCols.get(vid); let s=0, w=0;
      cols.forEach((c, idx) => { const v = r[c.col]??0; s+=v*MID[idx]; w+=v; });
      return w >= 0.5 ? s/w : NaN;
    });
    if (vals.some(x => x !== x)) return null;
    const tot = vals.reduce((a,b)=>a+b, 0); return vals.map(x => x/tot);
  };
  const tvdM = vid => { const vecs = unitCodes.map(u => getVec(u, vid)); const M = sq(n); for (const [i,j] of pairs) M[i][j]=M[j][i]=(vecs[i]&&vecs[j])?tvd(vecs[i],vecs[j]):NaN; return M; };
  const ordM = vid => {
    const vals = unitCodes.map(u => { const v = getVec(u, vid); if (!v) return NaN; let s=0; v.forEach((p,idx)=>{s+=p*idx}); return s/Math.max(1,v.length-1); });
    const ok = vals.filter(x => x===x), sp = Math.max(...ok)-Math.min(...ok);
    const M = sq(n); for (const [i,j] of pairs) M[i][j]=M[j][i]=(vals[i]===vals[i]&&vals[j]===vals[j]&&sp>0)?Math.abs(vals[i]-vals[j])/sp:NaN; return M;
  };
  const avgM = ms => { const M = sq(n); for (const [i,j] of pairs) { let s=0,c=0; for (const m of ms) if (m[i][j]===m[i][j]) { s+=m[i][j]; c++; } M[i][j]=M[j][i]=c?s/c:NaN; } return M; };
  const sub5 = (() => { const vecs = unitCodes.map(getSub5); const M = sq(n); for (const [i,j] of pairs) M[i][j]=M[j][i]=(vecs[i]&&vecs[j])?hellProb(vecs[i],vecs[j]):NaN; return M; })();
  const v6 = tvdM("v6"), v11 = tvdM("v11"), v12 = tvdM("v12"), v28 = tvdM("v28"), v42 = tvdM("v42");
  const subAll = avgM([sub5, v28, v42]);
  const marRes = avgM([v6, v11, v12]);
  const socPol = avgM([tvdM("v30"), ordM("v31"), ordM("v32"), ordM("v33"), tvdM("v66"), tvdM("v70")]);
  return { sub5, subAll, marRes, socPol, v6, v11, v12 };
}

const dpClean = makeDplaceMats(codes, true);
const dpRaw = makeDplaceMats(codes, false);

// Check M2 (enrich fam with v6, v12 + enrich food with sub5), M3a (+marRes 14th), M3b (+sub5 14th), M3c (+subAll 14th), M4 (+marRes & +sub5 = 15 facets)
const famEnrClean = (() => {
  const ms = [...base.indParts.fam.map(x => x.M), dpClean.v6, dpClean.v12];
  const M = sq(); for (const [i,j] of PAIRS) { let s=0,c=0; for (const m of ms) if (m[i][j]===m[i][j]) { s+=m[i][j]; c++; } M[i][j]=M[j][i]=c?s/c:NaN; }
  return M;
})();
const foodEnrClean = (() => {
  const M = sq(); for (const [i,j] of PAIRS) { const a=baseD.food[i][j], b=dpClean.sub5[i][j]; M[i][j]=M[j][i]=(a===a&&b===b)?0.5*a+0.5*b:(a===a?a:b); }
  return M;
})();

console.log("\n=== CANDIDATE INTEGRATED MODELS (53 UNITS, B=300) ===");
const models = [
  ["M1: 13-facet Baseline", A.FAC, baseD],
  ["M2: 13-facet (fam+EA006/12, food+EA001-5)", A.FAC, { ...baseD, fam: famEnrClean, food: foodEnrClean }],
  ["M3a: 14-facet (+EA Marriage/Res v6,11,12)", [...A.FAC, "ea_mar"], { ...baseD, ea_mar: dpClean.marRes }],
  ["M3b: 14-facet (+EA Subsist5 v1-5)", [...A.FAC, "ea_sub"], { ...baseD, ea_sub: dpClean.sub5 }],
  ["M3c: 14-facet (+EA SubsistAll v1-5,28,42)", [...A.FAC, "ea_sub"], { ...baseD, ea_sub: dpClean.subAll }],
  ["M4a: 15-facet (+EA Marriage/Res +EA Subsist5)", [...A.FAC, "ea_mar", "ea_sub"], { ...baseD, ea_mar: dpClean.marRes, ea_sub: dpClean.sub5 }],
  ["M4b: 14-facet (fam+EA006/12, +EA Subsist5)", [...A.FAC, "ea_sub"], { ...baseD, fam: famEnrClean, ea_sub: dpClean.sub5 }],
];
for (const [name, fl, dm] of models) {
  const r = runModel(fl, dm, { B: 300 });
  const a = ari(m1.CWP.lab, r.CWP.lab, allIdx);
  const moved = allIdx.filter(k => m1.CWP.lab[k] !== r.CWP.lab[k]).map(k => codes[k]);
  const nonOut = allIdx.filter(k => r.CWP.lab[k] < 2);
  const minS = Math.min(...nonOut.map(k => r.SUPP[k]));
  const unres = nonOut.filter(k => r.SUPP[k] < 0.5).map(k => codes[k]);
  // LOFO exact count (fast B=100)
  let lofoOk = 0;
  for (const df of fl) {
    const sub = runModel(fl.filter(f => f !== df), dm, { B: 100 });
    if (allIdx.every(k => sub.CWP.lab[k] === r.CWP.lab[k])) lofoOk++;
  }
  console.log(
    `${name.padEnd(44)} | ARI=${a.toFixed(3)} | SIL=${r.sil.toFixed(4)} | coph=${r.coph.toFixed(4)} | ` +
    `exact=${String(r.exact).padStart(3)}/300 | minS=${Math.round(100*minS)}% | LOFO=${lofoOk}/${fl.length} | ` +
    `OUT=${r.OUT0.map(k=>`${codes[k]}(${r.z[k].toFixed(1)})`).join(",")} | moved=${moved.join(",")||"NONE"}`
  );
}
