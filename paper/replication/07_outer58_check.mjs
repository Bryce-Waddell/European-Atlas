import fs from "fs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));

// Combine 53 core + 5 outer rim = 58 units
const all58 = [...A.R, ...A.OUTER5.R];
const N = all58.length; // 58
const codes = all58.map(d => d[0]);
const IDX = Object.fromEntries(codes.map((c, i) => [c, i]));
const PAIRS = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push([i, j]);
const I = A.I;

function sq(n = N) { return Array.from({ length: n }, () => new Float64Array(n)); }
function mean(a) { let s=0,c=0; for (let k=0;k<a.length;k++) if (a[k]===a[k]) { s+=a[k]; c++; } return c ? s/c : NaN; }
function sdev(a) { const m=mean(a); let s=0,c=0; for (let k=0;k<a.length;k++) if (a[k]===a[k]) { s+=(a[k]-m)**2; c++; } return Math.sqrt(s/c); }
function corr(a, b) {
  let ma=0, mb=0, c=0; for (let k=0;k<a.length;k++) if (a[k]===a[k] && b[k]===b[k]) { ma+=a[k]; mb+=b[k]; c++; }
  ma/=c; mb/=c; let x=0,y=0,z=0;
  for (let k=0;k<a.length;k++) if (a[k]===a[k] && b[k]===b[k]) { const da=a[k]-ma, db=b[k]-mb; x+=da*db; y+=da*da; z+=db*db; }
  return x / Math.sqrt(y * z);
}
function hellPct(p, q) { let s=0; for (let k=0;k<p.length;k++) s+=(Math.sqrt(p[k]/100)-Math.sqrt(q[k]/100))**2; return Math.sqrt(s/2); }
function ovl(a, b) { let o=0; for (const k in a) o+=Math.min(a[k], b[k]||0); return Math.max(0, 1-o); }
function ruz(x, y) { let mn=0, mx=0; const s=new Set([...Object.keys(x||{}), ...Object.keys(y||{})]); for (const k of s) { const a=(x&&x[k])||0, b=(y&&y[k])||0; mn+=Math.min(a,b); mx+=Math.max(a,b); } return mx ? 1-mn/mx : 0; }
const TREEH = {}; for (const t of Object.keys(A.TREES)) { const T=A.TREES[t], H={root:1}; for (const k of Object.keys(T)) H[k]=T[k][1]; TREEH[t]=H; }
function treeD(t, p, q) {
  if (!p || !q) return NaN; const T=A.TREES[t], H=TREEH[t], P={}, Q={};
  const up = (m, M) => { for (const k in m) { let n=k; while (n!=="root") { M[n]=(M[n]||0)+m[k]; n=T[n][0]; } } };
  up(p, P); up(q, Q); let s=0;
  for (const v of Object.keys(T)) { const a=P[v]||0, b=Q[v]||0; if (a!==b) { const e=(T[v][0]==="root"?1:H[T[v][0]])-H[v]; s+=e*Math.abs(a-b); } }
  return s/2;
}
function relSplit(r) { const o={}; for (const k in r) { if (k==="gcath") { o.cath=(o.cath||0)+r[k]/2; o.orth=(o.orth||0)+r[k]/2; } else o[k]=(o[k]||0)+r[k]; } return o; }
function dCat(f, a, b) {
  if (a === b) return 0;
  if (f === "gd") { const X=a.split("|"), Y=b.split("|"); const db=X[0]===Y[0]?0:(A.BFAM[X[0]]===A.BFAM[Y[0]]?0.5:1); return 0.75*db + 0.25*(X[1]===Y[1]?0:1); }
  if (f === "art") { const v=A.ARTD[a+"|"+b]; return v!==undefined ? v : A.ARTD[b+"|"+a]; }
  const h=A.HALF[f]||[]; return (h.includes(a+"|"+b) || h.includes(b+"|"+a)) ? 0.5 : 1;
}

// Merge outer-rim dictionaries
const O5 = A.OUTER5;
console.log("OUTER5 keys:", Object.keys(O5));

// Build 58x58 genetic sqrt(Fst)
const genRaw = sq(); let mxGen = 0, kk = 0;
for (let i = 0; i < 53; i++) for (let j = i + 1; j < 53; j++) {
  const v = Math.sqrt(Math.max(0, A.GEN.F[kk++] / A.GEN.scale));
  genRaw[i][j] = genRaw[j][i] = v; if (v > mxGen) mxGen = v;
}
const outerCodes = O5.R.map(d => d[0]);
outerCodes.forEach((oc, oi) => {
  const row = O5.fst[oc]; // length 58
  const idxO = 53 + oi;
  for (let j = 0; j < 58; j++) {
    if (j === idxO) continue;
    const v = Math.sqrt(Math.max(0, row[j] / A.GEN.scale));
    genRaw[idxO][j] = genRaw[j][idxO] = v;
    if (v > mxGen) mxGen = v;
  }
});
const d58 = {};
d58.gen = sq();
for (const [i, j] of PAIRS) d58.gen[i][j] = d58.gen[j][i] = genRaw[i][j] / mxGen;

const allREL = { ...A.REL, ...O5.REL }, allLANG = { ...A.LANG, ...O5.LANG }, allLEGC = { ...A.LEGC, ...O5.LEGC };
const allFOOD = { ...A.FOOD, ...O5.FOOD }, allHOL = { ...A.HOL, ...O5.HOL }, allCAL = { ...A.CAL, ...O5.CAL };

d58.food = sq(); d58.cal = sq();
for (const [i, j] of PAIRS) {
  const a = allFOOD[codes[i]], b = allFOOD[codes[j]];
  d58.food[i][j] = d58.food[j][i] = (a && b) ? (hellPct(a.drink,b.drink)+hellPct(a.fat,b.fat)+hellPct(a.staple,b.staple)+hellPct(a.protein,b.protein))/4 : NaN;
  const x = allCAL[codes[i]], y = allCAL[codes[j]];
  d58.cal[i][j] = d58.cal[j][i] = (x && y) ? ruz(allHOL[codes[i]], allHOL[codes[j]])/2 + (ovl(x[0],y[0])+ovl(x[1],y[1]))/4 : NaN;
}
for (const f of ["gd","lang","scr","con","leg","art"]) {
  const M = sq();
  for (const [i, j] of PAIRS) {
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
// IND facets merged with OUTER5
const indMergeMap = {
  fam: [
    { base: A.IND.fam[0][1], ext: O5.KII19 },
    { base: A.IND.fam[1][1], ext: O5.HAJ },
    { base: A.IND.fam[2][1], ext: Object.fromEntries(Object.entries(O5.COUS || {}).map(([k,v]) => [k, v > 0 ? Math.log10(v) : NaN])) },
  ],
  learn: [
    { base: A.IND.learn[0][1], ext: Object.fromEntries(Object.entries(O5.UNIV || {}).map(([k,v]) => [k, v ? (2026 - v)/100 : NaN])) },
    { base: A.IND.learn[1][1], ext: Object.fromEntries(Object.entries(O5.BOOKS || {}).map(([k,v]) => [k, v > 0 ? Math.log10(v) : NaN])) },
    { base: A.IND.learn[2][1], ext: O5.SCH1910 },
    { base: A.IND.learn[3][1], ext: O5.WDI_GERT },
  ],
  civ: [
    { base: A.IND.civ[0][1], ext: O5.TRUST },
    { base: A.IND.civ[1][1], ext: O5.CPI24 },
  ],
  ind: [
    { base: A.IND.ind[0][1], ext: O5.IDV },
    { base: A.IND.ind[1][1], ext: O5.IDVMK },
    { base: A.IND.ind[2][1], ext: O5.AUTSCH },
  ],
};
for (const [f, specs] of Object.entries(indMergeMap)) {
  const cols = specs.map(({ base, ext }) => {
    const merged = { ...base, ...(ext || {}) };
    const vals = {}; let mn = Infinity, mx = -Infinity;
    for (const c of codes) { const v = merged[c]; if (v !== null && v !== undefined && Number.isFinite(v)) { vals[c]=v; if(v<mn)mn=v; if(v>mx)mx=v; } }
    return { vals, span: mx - mn };
  });
  const M = sq();
  for (const [i, j] of PAIRS) {
    let s=0, c=0;
    for (const col of cols) { const u=col.vals[codes[i]], v=col.vals[codes[j]]; if (u!==undefined && v!==undefined && col.span>0) { s+=Math.abs(u-v)/col.span; c++; } }
    M[i][j] = M[j][i] = c ? s/c : NaN;
  }
  d58[f] = M;
}

// Compute 58-unit RED M0 and nearest neighbors of the 5 outer-rim units + ISR/ASH!
const V = {}, S = {}, C = {};
for (const f of A.FAC) { V[f] = PAIRS.map(([i,j]) => d58[f][i][j]); S[f] = sdev(V[f]); }
for (const f of A.FAC) { C[f] = {}; for (const g of A.FAC) C[f][g] = corr(V[f], V[g]); }
const RED = {}; let tR = 0;
for (const f of A.FAC) { let u=1; for (const g of A.FAC) if (g!==f) u+=Math.max(0, C[f][g]); RED[f]=1/u; tR+=RED[f]; }
for (const f of A.FAC) RED[f]/=tR;
const OM = {}; let tO = 0; for (const f of A.FAC) { OM[f]=RED[f]/S[f]; tO+=OM[f]; } for (const f of A.FAC) OM[f]/=tO;
const M58 = sq();
for (const [i, j] of PAIRS) {
  let s=0, t=0; for (const f of A.FAC) { const x=d58[f][i][j]; if (x===x) { s+=OM[f]*x; t+=OM[f]; } }
  M58[i][j] = M58[j][i] = s / t;
}
// Nearest 3 neighbors & outlier z-score for outer-rim + ISR/ASH/GRE/ALB
const idx58 = Array.from({ length: 58 }, (_, k) => k);
const md = idx58.map(i => { let s=0; for (const j of idx58) if (j!==i) s+=M58[i][j]; return s/57; });
const med = arr => { const s=[...arr].sort((a,b)=>a-b), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
const m = med(md), mad = med(md.map(x => Math.abs(x-m)));
const z = idx58.map((i, q) => 0.6745 * (md[q] - m) / mad);

console.log("\n=== 58-UNIT OUTER-RIM ROBUSTNESS TEST (53 Core + 5 Outer Rim) ===");
for (const c of ["TUR","GEO","ARM","LBN","MAR","ISR","ASH","ALB","GRE","BOS"]) {
  const i = IDX[c];
  const nn = idx58.filter(j => j !== i).map(j => [codes[j], M58[i][j]]).sort((a,b) => a[1] - b[1]).slice(0, 4);
  console.log(`  ${c} (z=${z[i].toFixed(2).padStart(5)}) | nearest 4: ${nn.map(([k,d]) => `${k}(${d.toFixed(3)})`).join(", ")}`);
}
// Check core 53 stability under 58-unit clustering!
function cluster(M, idx) {
  let nodes = idx.map(k => ({ m: [k], h: 0 }));
  while (nodes.length > 1) {
    let bi=0, bj=1, bd=Infinity;
    for (let i=0;i<nodes.length;i++) for (let j=i+1;j<nodes.length;j++) {
      let s=0; for (const x of nodes[i].m) for (const y of nodes[j].m) s+=M[x][y];
      const dd=s/(nodes[i].m.length*nodes[j].m.length); if (dd<bd) { bd=dd; bi=i; bj=j; }
    }
    const nd = { l: nodes[bi], r: nodes[bj], m: [...nodes[bi].m, ...nodes[bj].m], h: bd };
    nodes.splice(bj, 1); nodes.splice(bi, 1); nodes.push(nd);
  }
  return { root: nodes[0] };
}
function cutTree(T, k) {
  let g = [T.root];
  while (g.length < k) {
    let best=-1, bh=-1; g.forEach((nd, i) => { if (nd.l && nd.h > bh) { bh=nd.h; best=i; } });
    const nd = g.splice(best, 1)[0]; g.push(nd.l, nd.r);
  }
  return g;
}
const T58 = cluster(M58, idx58);
const out58 = idx58.filter(i => z[i] > 3.5);
console.log("Outliers (z>3.5) in 58-unit tree:", out58.map(i => `${codes[i]}(${z[i].toFixed(2)})`).join(", "));
// Cut at first split producing 2 groups >= 4 among non-outliers
const isO = new Set(out58);
for (let k = 2; k <= 12; k++) {
  const gs = cutTree(T58, k);
  const big = gs.map(g => g.m.filter(x => !isO.has(x))).filter(m => m.length >= 4);
  if (big.length >= 2) {
    console.log(`58-unit cut at k=${k}:`);
    gs.forEach((g, gi) => console.log(`  cluster ${gi} (n=${g.m.length}): ${g.m.map(x => codes[x]).join(", ")}`));
    break;
  }
}
