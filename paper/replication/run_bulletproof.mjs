import fs from "fs";
import { parseWwfXlsx, buildWwfUnitProfiles, wwfTreeEmd, wwfBiomeEmd, wwfEcoJaccard } from "./08_audit_wwf_gd.mjs";

const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
const MAT = JSON.parse(fs.readFileSync("paper/replication/data/m3a_matrices.json", "utf8"));
const RES = JSON.parse(fs.readFileSync("paper/replication/results_all.json", "utf8"));

const { codes, names, FAC14, dM3a, M0, M_nurRed, M_nat, lnKmM, cwLab } = MAT;
const N = codes.length;
const IDX = Object.fromEntries(codes.map((c, i) => [c, i]));
const allIdx = [...Array(N).keys()];

// =========================================================================
// Shared Statistical & Clustering Utilities
// =========================================================================
function sq(n) { return Array.from({ length: n }, () => new Array(n).fill(0)); }
function mean(a) { let s = 0, c = 0; for (const x of a) if (Number.isFinite(x)) { s += x; c++; } return c ? s / c : NaN; }
function sdev(a) { const m = mean(a); let s = 0, c = 0; for (const x of a) if (Number.isFinite(x)) { s += (x - m) ** 2; c++; } return c ? Math.sqrt(s / c) : NaN; }
function corr(x, y) {
  let sx = 0, sy = 0, c = 0;
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) { sx += x[i]; sy += y[i]; c++; }
  if (c < 3) return NaN;
  const mx = sx / c, my = sy / c;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) {
    const a = x[i] - mx, b = y[i] - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : NaN;
}
function partialCorr(x, y, z) {
  const rxy = corr(x, y), rxz = corr(x, z), ryz = corr(y, z);
  const den = Math.sqrt(Math.max(1e-12, (1 - rxz * rxz) * (1 - ryz * ryz)));
  return (rxy - rxz * ryz) / den;
}
function median(a) { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : 0.5 * (b[m - 1] + b[m]); }

function computeWeightsAndM0(facList, dMap, nUnits) {
  const pairs = [];
  for (let i = 0; i < nUnits; i++) for (let j = i + 1; j < nUnits; j++) pairs.push([i, j]);
  const vec = {};
  for (const f of facList) vec[f] = pairs.map(([i, j]) => dMap[f][i][j]);
  const C = {};
  for (const f of facList) { C[f] = {}; for (const g of facList) C[f][g] = f === g ? 1 : corr(vec[f], vec[g]); }
  const rawU = {};
  let sumU = 0;
  for (const f of facList) {
    let s = 1;
    for (const g of facList) if (g !== f && Number.isFinite(C[f][g]) && C[f][g] > 0) s += C[f][g];
    rawU[f] = 1 / s;
    sumU += rawU[f];
  }
  const RED = {}, S = {}, OM = {};
  let sumOM = 0;
  for (const f of facList) {
    RED[f] = rawU[f] / sumU;
    S[f] = sdev(vec[f]);
    OM[f] = S[f] > 1e-12 ? RED[f] / S[f] : 0;
    sumOM += OM[f];
  }
  for (const f of facList) OM[f] /= sumOM;

  const M = sq(nUnits);
  const mVec = [];
  for (const [i, j] of pairs) {
    let s = 0, w = 0;
    for (const f of facList) {
      const x = dMap[f][i][j];
      if (Number.isFinite(x)) { s += OM[f] * x; w += OM[f]; }
    }
    const v = w > 0 ? s / w : NaN;
    M[i][j] = M[j][i] = v;
    mVec.push(v);
  }
  // Exact variance share INF
  const mMean = mean(mVec);
  const mVar = mVec.reduce((acc, v) => acc + (v - mMean) ** 2, 0) / mVec.length;
  const INF = {};
  for (const f of facList) {
    const pf = pairs.map(([i, j]) => {
      let w = 0;
      for (const g of facList) if (Number.isFinite(dMap[g][i][j])) w += OM[g];
      const x = dMap[f][i][j];
      return Number.isFinite(x) && w > 0 ? (OM[f] / w) * x : 0;
    });
    const pm = mean(pf);
    let cov = 0;
    for (let k = 0; k < mVec.length; k++) cov += (pf[k] - pm) * (mVec[k] - mMean);
    INF[f] = mVar > 0 ? (cov / mVec.length) / mVar : 0;
  }
  return { M0: M, RED, OM, INF, C, effN: sumU };
}

function upgma(M, idxList) {
  let cl = idxList.map(k => ({ m: [k], h: 0, l: null, r: null }));
  const dist = (a, b) => {
    let s = 0, c = 0;
    for (const i of a.m) for (const j of b.m) if (Number.isFinite(M[i][j])) { s += M[i][j]; c++; }
    return c ? s / c : 1;
  };
  while (cl.length > 1) {
    let bi = 0, bj = 1, bd = Infinity;
    for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
      const d = dist(cl[i], cl[j]);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    const nd = { m: [...cl[bi].m, ...cl[bj].m], h: bd, l: cl[bi], r: cl[bj] };
    cl.splice(bj, 1); cl.splice(bi, 1); cl.push(nd);
  }
  const root = cl[0];
  const nMax = Math.max(...idxList) + 1;
  const H = sq(nMax);
  const fill = (nd) => {
    if (!nd.l) return;
    fill(nd.l); fill(nd.r);
    for (const i of nd.l.m) for (const j of nd.r.m) H[i][j] = H[j][i] = nd.h;
  };
  fill(root);
  return { root, H };
}

function cutTree(root, k) {
  const nodes = [root];
  while (nodes.length < k) {
    let best = -1, bh = -1;
    for (let i = 0; i < nodes.length; i++) if (nodes[i].l && nodes[i].h > bh) { bh = nodes[i].h; best = i; }
    if (best < 0) break;
    const nd = nodes.splice(best, 1)[0];
    nodes.push(nd.l, nd.r);
  }
  return nodes.map(nd => [...nd.m]);
}

function cophCorr(H, M, idxList) {
  const a = [], b = [];
  for (let i = 0; i < idxList.length; i++) for (let j = i + 1; j < idxList.length; j++) {
    a.push(H[idxList[i]][idxList[j]]); b.push(M[idxList[i]][idxList[j]]);
  }
  return corr(a, b);
}

function silhouette(M, lab, idxList) {
  const per = {};
  let sum = 0;
  for (const i of idxList) {
    const ci = lab[i];
    const groups = {};
    for (const j of idxList) {
      if (j === i) continue;
      (groups[lab[j]] ||= []).push(M[i][j]);
    }
    const own = groups[ci] || [];
    if (own.length === 0) { per[i] = 0; continue; }
    const a = mean(own);
    let b = Infinity;
    for (const [g, arr] of Object.entries(groups)) {
      if (Number(g) === ci) continue;
      b = Math.min(b, mean(arr));
    }
    per[i] = Number.isFinite(b) ? (b - a) / Math.max(a, b) : 0;
    sum += per[i];
  }
  return { avg: sum / idxList.length, per };
}

function ari(labA, labB, idxList) {
  const n = idxList.length;
  const tab = {}, rSum = {}, cSum = {};
  for (const i of idxList) {
    const a = labA[i], b = labB[i];
    const k = `${a}|${b}`;
    tab[k] = (tab[k] || 0) + 1;
    rSum[a] = (rSum[a] || 0) + 1;
    cSum[b] = (cSum[b] || 0) + 1;
  }
  const c2 = x => x * (x - 1) / 2;
  let sumNij = 0, sumAi = 0, sumBj = 0;
  for (const v of Object.values(tab)) sumNij += c2(v);
  for (const v of Object.values(rSum)) sumAi += c2(v);
  for (const v of Object.values(cSum)) sumBj += c2(v);
  const exp = (sumAi * sumBj) / c2(n);
  const maxI = 0.5 * (sumAi + sumBj);
  return maxI === exp ? 1 : (sumNij - exp) / (maxI - exp);
}

function detectOutliers(M, idxList, zThresh = 3.5) {
  const md = {};
  for (const i of idxList) {
    let s = 0, c = 0;
    for (const j of idxList) if (j !== i && Number.isFinite(M[i][j])) { s += M[i][j]; c++; }
    md[i] = s / c;
  }
  const vals = idxList.map(i => md[i]);
  const med = median(vals);
  const mad = median(vals.map(v => Math.abs(v - med)));
  const z = {};
  const out = [];
  for (const i of idxList) {
    z[i] = mad > 0 ? 0.6745 * (md[i] - med) / mad : 0;
    if (z[i] > zThresh) out.push(i);
  }
  return { z, out, md };
}

function macroPart(tree, M, idxList, outList, codeArr) {
  const outSet = new Set(outList);
  const lab = {};
  let bestG = null, bestK = 2;
  for (let k = 2; k <= Math.min(12, idxList.length); k++) {
    const gs = cutTree(tree.root, k).map(g => g.filter(i => !outSet.has(i))).filter(g => g.length > 0);
    const big = gs.filter(g => g.length >= 4);
    if (big.length >= 2) { bestG = gs; bestK = k; break; }
  }
  if (!bestG) bestG = cutTree(tree.root, 2);
  const big = bestG.filter(g => g.length >= 4);
  const small = bestG.filter(g => g.length < 4).flat();
  const westAnchors = new Set(["FRA", "ENG", "BAV", "DEU", "GBR", "NLD"]);
  const eastAnchors = new Set(["RUS", "SRB", "BUL", "UKR"]);
  // Score each big group on West anchors
  big.sort((a, b) => {
    const wa = a.filter(i => westAnchors.has(codeArr[i])).length - a.filter(i => eastAnchors.has(codeArr[i])).length;
    const wb = b.filter(i => westAnchors.has(codeArr[i])).length - b.filter(i => eastAnchors.has(codeArr[i])).length;
    return wb - wa;
  });
  const west = big[0] || [];
  const east = big.slice(1).flat();
  const outliers = [...outList, ...small];
  for (const i of west) lab[i] = 0;
  for (const i of east) lab[i] = 1;
  for (const i of outliers) lab[i] = 2;
  return { lab, k: bestK, groups: [west, east, outliers] };
}

function runConsensusPipeline(facList, dMap, codeArr, { B = 300, zThresh = 3.5 } = {}) {
  const nU = codeArr.length;
  const idxU = [...Array(nU).keys()];
  const base = computeWeightsAndM0(facList, dMap, nU);
  const { z, out } = detectOutliers(base.M0, idxU, zThresh);
  const T1 = upgma(base.M0, idxU);

  // 300-draw deterministic Park-Miller LCG facet bootstrap (seed 31)
  let seed = 31;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const Hsum = sq(nU);
  const drawLabs = [];
  for (let b = 0; b < B; b++) {
    const draw = Array.from({ length: facList.length }, () => facList[Math.floor(rng() * facList.length)]);
    // Build synthetic draw map with unique keys for duplicates (so duplicates correlate at r=1 and share 1 voice under RED)
    const dDraw = {};
    const fKeys = draw.map((f, idx) => { const k = `${f}_${idx}`; dDraw[k] = dMap[f]; return k; });
    const mb = computeWeightsAndM0(fKeys, dDraw, nU);
    const Tb = upgma(mb.M0, idxU);
    for (let i = 0; i < nU; i++) for (let j = i + 1; j < nU; j++) Hsum[i][j] += Tb.H[i][j];
    drawLabs.push(macroPart(Tb, mb.M0, idxU, out, codeArr).lab);
  }
  const Havg = sq(nU);
  for (let i = 0; i < nU; i++) for (let j = i + 1; j < nU; j++) Havg[i][j] = Havg[j][i] = Hsum[i][j] / B;
  const Tc = upgma(Havg, idxU);
  const part = macroPart(Tc, base.M0, idxU, out, codeArr);
  const sil = silhouette(base.M0, part.lab, idxU);
  const coph = cophCorr(Tc.H, base.M0, idxU);
  const supp = {};
  for (const i of idxU) {
    let hit = 0;
    for (const dl of drawLabs) if (dl[i] === part.lab[i]) hit++;
    supp[i] = hit / B;
  }
  let exact = 0;
  for (const dl of drawLabs) if (idxU.every(i => dl[i] === part.lab[i])) exact++;
  const minNonOutSupp = Math.min(...idxU.filter(i => part.lab[i] < 2).map(i => supp[i]));
  return { ...base, z, out, Tc, T1, part, sil, coph, supp, exact, B, minNonOutSupp };
}

function mantelPerm(MA, MB, MZ, subIdx, nPerm = 1000, seed0 = 701) {
  const ps = [];
  for (let a = 0; a < subIdx.length; a++) for (let b = a + 1; b < subIdx.length; b++) ps.push([subIdx[a], subIdx[b]]);
  const va = ps.map(([i, j]) => MA[i][j]);
  const vb = ps.map(([i, j]) => MB[i][j]);
  const vz = MZ ? ps.map(([i, j]) => MZ[i][j]) : null;
  const rObs = corr(va, vb);
  const prObs = vz ? partialCorr(va, vb, vz) : null;
  let seed = seed0;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let geR = 0, gePR = 0;
  const m = subIdx.length;
  for (let t = 0; t < nPerm; t++) {
    const p = [...subIdx];
    for (let i = m - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const vaP = [];
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) vaP.push(MA[p[a]][p[b]]);
    if (corr(vaP, vb) >= rObs) geR++;
    if (vz && partialCorr(vaP, vb, vz) >= prObs) gePR++;
  }
  return { n: m, nPairs: ps.length, r: rObs, p_r: (geR + 1) / (nPerm + 1), pr: prObs, p_pr: vz ? (gePR + 1) / (nPerm + 1) : null };
}

// =========================================================================
// MODULE A: Sovereign-State Collapse (N=44 with ASH, N=43 pure sovereign, N=40 Anglosphere-collapsed)
// =========================================================================
console.log("=== MODULE A: SOVEREIGN-STATE COLLAPSE ===");
function buildCollapsed(groupsSpec) {
  const cCodes = groupsSpec.map(g => g.code);
  const m = cCodes.length;
  const collapseMat = (M) => {
    const out = sq(m);
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) {
      let s = 0, c = 0;
      for (const ci of groupsSpec[a].members) for (const cj of groupsSpec[b].members) {
        const v = M[IDX[ci]][IDX[cj]];
        if (Number.isFinite(v)) { s += v; c++; }
      }
      out[a][b] = out[b][a] = c ? s / c : NaN;
    }
    return out;
  };
  const dCol = {};
  for (const f of FAC14) dCol[f] = collapseMat(dM3a[f]);
  // Collapse km linearly then take ln(1 + km)
  const kmMat = sq(N);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) kmMat[i][j] = kmMat[j][i] = Math.expm1(lnKmM[i][j]);
  const kmCol = collapseMat(kmMat);
  const lnKmCol = sq(m);
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) lnKmCol[a][b] = lnKmCol[b][a] = Math.log(1 + kmCol[a][b]);
  return { cCodes, dCol, lnKmCol };
}

const MERGE_SUBNAT = {
  DEU: ["NGR", "RHI", "SWA", "BAV"],
  GBR: ["ENG", "SCO", "ULS"],
  ITA: ["NIT", "MEZ", "SAR"],
  UKR: ["UKR", "GAL"],
  CAN: ["CAN", "QUE"],
};
const mergedMembers = new Set(Object.values(MERGE_SUBNAT).flat());
const sov44Spec = [
  ...codes.filter(c => !mergedMembers.has(c)).map(c => ({ code: c, members: [c] })),
  ...Object.entries(MERGE_SUBNAT).map(([code, members]) => ({ code, members })),
];
const sov43Spec = sov44Spec.filter(g => g.code !== "ASH"); // Pure 43 sovereign states (no non-territorial diaspora)
const ANGLO_SET = new Set(["USA", "CAN", "QUE", "AUS", "NZL"]);
const sov40Spec = [
  ...sov43Spec.filter(g => !ANGLO_SET.has(g.code)),
  { code: "ANG", members: ["USA", "CAN", "QUE", "AUS", "NZL"] },
]; // 38 European sovereign + 1 collapsed Anglosphere + ISR = 40 units

function evalSovereign(label, spec) {
  const { cCodes, dCol, lnKmCol } = buildCollapsed(spec);
  const res = runConsensusPipeline(FAC14, dCol, cCodes, { B: 300 });
  // Compare against M3a reference label of each collapsed group (majority label of members)
  const refLab = {};
  spec.forEach((g, idx) => {
    const ls = g.members.map(c => cwLab[IDX[c]]);
    refLab[idx] = ls[0]; // all sub-national members share the exact same M3a label!
  });
  const idxU = [...Array(cCodes.length).keys()];
  const matchARI = ari(refLab, res.part.lab, idxU);
  const moved = idxU.filter(i => refLab[i] !== res.part.lab[i]).map(i => cCodes[i]);
  const church4INF = ["con", "scr", "art", "cal"].reduce((s, f) => s + res.INF[f], 0);
  // Church-4 ablation on collapsed units
  const noCh4 = runConsensusPipeline(FAC14.filter(f => !["con", "scr", "art", "cal"].includes(f)), dCol, cCodes, { B: 150 });
  const ch4ARI = ari(res.part.lab, noCh4.part.lab, idxU);
  // Mantel & partial Mantel (All vs Homeland Europe sovereign states)
  const nurFac = FAC14.filter(f => f !== "gen" && f !== "gd");
  const M_nur = computeWeightsAndM0(nurFac, dCol, cCodes.length).M0;
  const nonHome = new Set(["USA", "CAN", "AUS", "NZL", "ANG", "ISR", "ASH"]);
  const homeIdx = idxU.filter(i => !nonHome.has(cCodes[i]));
  const mAll = mantelPerm(dCol.gen, M_nur, lnKmCol, idxU, 1000, 911);
  const mHome = mantelPerm(dCol.gen, M_nur, lnKmCol, homeIdx, 1000, 912);
  console.log(`  ${label.padEnd(36)} N=${cCodes.length} | ARI=${matchARI.toFixed(3)} (moved=${moved.length}) | SIL=${res.sil.avg.toFixed(4)} coph=${res.coph.toFixed(4)} | minSupp=${(100*res.minNonOutSupp).toFixed(0)}% | Ch4-INF=${(100*church4INF).toFixed(1)}% Ch4-dropARI=${ch4ARI.toFixed(3)} | Home(${homeIdx.length}) Gen-Nur r=${mHome.r.toFixed(3)} pr|km=${mHome.pr.toFixed(3)}(p=${mHome.p_pr.toFixed(3)}) | All pr|km=${mAll.pr.toFixed(3)}(p=${mAll.p_pr.toFixed(3)})`);
  return {
    label, N: cCodes.length, nHome: homeIdx.length,
    groups: res.part.groups.map(g => g.map(i => cCodes[i])),
    outliers: res.out.map(i => ({ code: cCodes[i], z: res.z[i] })),
    ariVsM3a: matchARI, moved, sil: res.sil.avg, coph: res.coph,
    exact: res.exact, minNonOutSupp: res.minNonOutSupp,
    church4INF, legINF: res.INF.leg, ch4AblationARI: ch4ARI,
    mantelAll: mAll, mantelHome: mHome,
  };
}

const sovereignTests = {
  sov44: evalSovereign("Sovereign States + ASH", sov44Spec),
  sov43: evalSovereign("Pure Sovereign States (no ASH)", sov43Spec),
  sov40: evalSovereign("Sovereign + Anglosphere Collapsed", sov40Spec),
};

// =========================================================================
// MODULE B: Direct-AADR-Only Genetic Subsample (N=26 / N=25 Home) + 30-Unit EuroIBD
// =========================================================================
console.log("\n=== MODULE B: DIRECT-AADR SUBSAMPLE & RALPH-COOP (2013) EUROIBD ===");
const directIdx26 = allIdx.filter(i => A.GEN.M[codes[i]] && A.GEN.M[codes[i]][0] === 1);
const directHome25 = directIdx26.filter(i => codes[i] !== "ASH" && codes[i] !== "ISR");

const directAadrTests = {
  all26: {
    codes: directIdx26.map(i => codes[i]),
    gen_nurRed: mantelPerm(dM3a.gen, M_nurRed, lnKmM, directIdx26, 1000, 921),
    nat_nurRed: mantelPerm(M_nat, M_nurRed, lnKmM, directIdx26, 1000, 922),
    gen_lnKm: mantelPerm(dM3a.gen, lnKmM, null, directIdx26, 1000, 923),
  },
  home25: {
    codes: directHome25.map(i => codes[i]),
    gen_nurRed: mantelPerm(dM3a.gen, M_nurRed, lnKmM, directHome25, 1000, 924),
    nat_nurRed: mantelPerm(M_nat, M_nurRed, lnKmM, directHome25, 1000, 925),
    gen_lnKm: mantelPerm(dM3a.gen, lnKmM, null, directHome25, 1000, 926),
    nurRed_lnKm: mantelPerm(M_nurRed, lnKmM, null, directHome25, 1000, 927),
  },
};
console.log(`  Direct AADR (N=26, 325 pairs):       Gen-Nur r=${directAadrTests.all26.gen_nurRed.r.toFixed(3)} (p=${directAadrTests.all26.gen_nurRed.p_r.toFixed(3)}), pr|km=${directAadrTests.all26.gen_nurRed.pr.toFixed(3)} (p=${directAadrTests.all26.gen_nurRed.p_pr.toFixed(3)}) | Gen-lnKm r=${directAadrTests.all26.gen_lnKm.r.toFixed(3)}`);
console.log(`  Direct AADR Europe (N=25, 300 pairs): Gen-Nur r=${directAadrTests.home25.gen_nurRed.r.toFixed(3)} (p=${directAadrTests.home25.gen_nurRed.p_r.toFixed(3)}), pr|km=${directAadrTests.home25.gen_nurRed.pr.toFixed(3)} (p=${directAadrTests.home25.gen_nurRed.p_pr.toFixed(3)}) | Gen-lnKm r=${directAadrTests.home25.gen_lnKm.r.toFixed(3)}`);

// EuroIBD (Ralph & Coop 2013): 30 overlapping core European units (excluding TUR)
const eCodesAll = A.EUROIBD.codes;
const eM = eCodesAll.length;
const ibdCoreCodes = eCodesAll.filter(c => IDX[c] !== undefined);
const ibdCoreIdx = ibdCoreCodes.map(c => IDX[c]);
const ibdRawNegLog = sq(N);
let mnIbd = Infinity, mxIbd = -Infinity;
for (let a = 0; a < ibdCoreCodes.length; a++) {
  for (let b = a + 1; b < ibdCoreCodes.length; b++) {
    const p = eCodesAll.indexOf(ibdCoreCodes[a]), q = eCodesAll.indexOf(ibdCoreCodes[b]);
    const lo = Math.min(p, q), hi = Math.max(p, q);
    const cm = A.EUROIBD.u[lo * eM - (lo * (lo + 1)) / 2 + (hi - lo - 1)] / A.EUROIBD.scale;
    const val = cm > 0 ? -Math.log(cm) : NaN;
    ibdRawNegLog[IDX[ibdCoreCodes[a]]][IDX[ibdCoreCodes[b]]] = ibdRawNegLog[IDX[ibdCoreCodes[b]]][IDX[ibdCoreCodes[a]]] = val;
    if (Number.isFinite(val)) { mnIbd = Math.min(mnIbd, val); mxIbd = Math.max(mxIbd, val); }
  }
}
const ibdDistM = sq(N);
for (const i of ibdCoreIdx) for (const j of ibdCoreIdx) {
  if (i === j) continue;
  const v = ibdRawNegLog[i][j];
  ibdDistM[i][j] = Number.isFinite(v) ? (v - mnIbd) / (mxIbd - mnIbd) : NaN;
}
const euroIbdTests = {
  nUnits: ibdCoreIdx.length,
  codes: ibdCoreCodes,
  ibd_vs_fst: mantelPerm(ibdDistM, dM3a.gen, lnKmM, ibdCoreIdx, 1000, 931),
  ibd_vs_lnKm: mantelPerm(ibdDistM, lnKmM, null, ibdCoreIdx, 1000, 932),
  ibd_vs_nurRed: mantelPerm(ibdDistM, M_nurRed, lnKmM, ibdCoreIdx, 1000, 933),
  fst_vs_nurRed_same30: mantelPerm(dM3a.gen, M_nurRed, lnKmM, ibdCoreIdx, 1000, 934),
  fst_vs_lnKm_same30: mantelPerm(dM3a.gen, lnKmM, null, ibdCoreIdx, 1000, 935),
};
console.log(`  EuroIBD (N=${ibdCoreIdx.length}, ${ibdCoreIdx.length*(ibdCoreIdx.length-1)/2} pairs):`);
console.log(`    IBD vs AADR sqrt(F_ST): r=${euroIbdTests.ibd_vs_fst.r.toFixed(3)} (p=${euroIbdTests.ibd_vs_fst.p_r.toFixed(3)}), pr|km=${euroIbdTests.ibd_vs_fst.pr.toFixed(3)} (p=${euroIbdTests.ibd_vs_fst.p_pr.toFixed(3)})`);
console.log(`    IBD vs ln(1+km):        r=${euroIbdTests.ibd_vs_lnKm.r.toFixed(3)} (p=${euroIbdTests.ibd_vs_lnKm.p_r.toFixed(3)}) | AADR F_ST vs ln(1+km): r=${euroIbdTests.fst_vs_lnKm_same30.r.toFixed(3)}`);
console.log(`    IBD vs Nurture(RED):    r=${euroIbdTests.ibd_vs_nurRed.r.toFixed(3)} (p=${euroIbdTests.ibd_vs_nurRed.p_r.toFixed(3)}), pr|km=${euroIbdTests.ibd_vs_nurRed.pr.toFixed(3)} (p=${euroIbdTests.ibd_vs_nurRed.p_pr.toFixed(3)})`);
console.log(`    F_ST vs Nurture(same30):r=${euroIbdTests.fst_vs_nurRed_same30.r.toFixed(3)} (p=${euroIbdTests.fst_vs_nurRed_same30.p_r.toFixed(3)}), pr|km=${euroIbdTests.fst_vs_nurRed_same30.pr.toFixed(3)} (p=${euroIbdTests.fst_vs_nurRed_same30.p_pr.toFixed(3)})`);

// Also test replacing gen with EuroIBD in M3a on the 30-unit overlap!
const d30Fst = {}, d30Ibd = {};
for (const f of FAC14) {
  d30Fst[f] = sq(ibdCoreIdx.length);
  d30Ibd[f] = sq(ibdCoreIdx.length);
  for (let a = 0; a < ibdCoreIdx.length; a++) for (let b = a + 1; b < ibdCoreIdx.length; b++) {
    const v = dM3a[f][ibdCoreIdx[a]][ibdCoreIdx[b]];
    d30Fst[f][a][b] = d30Fst[f][b][a] = v;
    d30Ibd[f][a][b] = d30Ibd[f][b][a] = f === "gen" ? ibdDistM[ibdCoreIdx[a]][ibdCoreIdx[b]] : v;
  }
}
const m30Fst = runConsensusPipeline(FAC14, d30Fst, ibdCoreCodes, { B: 150 });
const m30Ibd = runConsensusPipeline(FAC14, d30Ibd, ibdCoreCodes, { B: 150 });
const idx30 = [...Array(ibdCoreIdx.length).keys()];
euroIbdTests.clusterSwapARI = ari(m30Fst.part.lab, m30Ibd.part.lab, idx30);
euroIbdTests.clusterSwapSilFst = m30Fst.sil.avg;
euroIbdTests.clusterSwapSilIbd = m30Ibd.sil.avg;
console.log(`    30-unit M3a cluster swap (AADR F_ST -> EuroIBD): ARI=${euroIbdTests.clusterSwapARI.toFixed(3)} (SIL ${m30Fst.sil.avg.toFixed(4)} -> ${m30Ibd.sil.avg.toFixed(4)})`);

// =========================================================================
// MODULE C: Dyadic OLS with Two-Way Unit-Clustered SEs (Fafchamps-Gubert /
//           Cameron-Gelbach-Miller / Aronow-Samii-Assenova) + PERMANOVA
// =========================================================================
console.log("\n=== MODULE C: DYADIC REGRESSIONS (TWO-WAY CLUSTERED SEs) & PERMANOVA ===");

function matInv(A) {
  const n = A.length;
  const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    [M[i], M[piv]] = [M[piv], M[i]];
    const d = M[i][i];
    for (let c = 0; c < 2 * n; c++) M[i][c] /= d;
    for (let r = 0; r < n; r++) if (r !== i) {
      const f = M[r][i];
      for (let c = 0; c < 2 * n; c++) M[r][c] -= f * M[i][c];
    }
  }
  return M.map(row => row.slice(n));
}

// Normal / Student-t two-tailed p-value approximation (exact via regularized incomplete beta)
function logGamma(z) {
  const p = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1; let x = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) x += p[i] / (z + i + 1);
  const t = z + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}
function betacf(a, b, x) {
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
  for (let m = 1; m <= 200; m++) {
    let m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-10) break;
  }
  return h;
}
function betai(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
function tPvalTwoTailed(tStat, df) {
  const x = df / (df + tStat * tStat);
  return betai(df / 2, 0.5, x);
}

// Dyadic OLS with exact two-way unit-clustered (dyadic) covariance matrix
function dyadicOLS(y, X, pairNodes, colNames, nUnits) {
  const nObs = y.length, K = X[0].length;
  // X'X and X'y
  const XtX = sq(K);
  const Xty = new Array(K).fill(0);
  for (let r = 0; r < nObs; r++) {
    for (let a = 0; a < K; a++) {
      Xty[a] += X[r][a] * y[r];
      for (let b = 0; b < K; b++) XtX[a][b] += X[r][a] * X[r][b];
    }
  }
  const XtXinv = matInv(XtX);
  const beta = new Array(K).fill(0);
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) beta[a] += XtXinv[a][b] * Xty[b];

  const yMean = mean(y);
  let ssRes = 0, ssTot = 0;
  const resid = new Array(nObs);
  for (let r = 0; r < nObs; r++) {
    let yhat = 0;
    for (let a = 0; a < K; a++) yhat += X[r][a] * beta[a];
    resid[r] = y[r] - yhat;
    ssRes += resid[r] ** 2;
    ssTot += (y[r] - yMean) ** 2;
  }
  const r2 = 1 - ssRes / ssTot;

  // Dyadic meat: B = sum_i (s_i s_i') - sum_e (u_e u_e'), where s_i = sum_{e touching i} x_e e_e
  const nodeSums = new Map();
  const B = sq(K);
  for (let r = 0; r < nObs; r++) {
    const [u, v] = pairNodes[r];
    if (!nodeSums.has(u)) nodeSums.set(u, new Array(K).fill(0));
    if (!nodeSums.has(v)) nodeSums.set(v, new Array(K).fill(0));
    const su = nodeSums.get(u), sv = nodeSums.get(v);
    for (let a = 0; a < K; a++) {
      const val = X[r][a] * resid[r];
      su[a] += val; sv[a] += val;
    }
    // subtract diagonal dyad outer product once (since counted twice in nodeSums)
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) B[a][b] -= (X[r][a] * resid[r]) * (X[r][b] * resid[r]);
  }
  for (const s of nodeSums.values()) {
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) B[a][b] += s[a] * s[b];
  }
  // Finite-sample scaling: N/(N-1) * (nObs-1)/(nObs-K)
  const scale = (nUnits / (nUnits - 1)) * ((nObs - 1) / (nObs - K));
  const V = sq(K);
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
    let sum = 0;
    for (let p = 0; p < K; p++) for (let q = 0; q < K; q++) sum += XtXinv[a][p] * (B[p][q] * scale) * XtXinv[q][b];
    V[a][b] = sum;
  }
  const df = nUnits - 1;
  const coefs = colNames.map((nm, a) => {
    const se = Math.sqrt(Math.max(0, V[a][a]));
    const t = se > 0 ? beta[a] / se : NaN;
    const p = Number.isFinite(t) ? tPvalTwoTailed(t, df) : NaN;
    return { name: nm, beta: beta[a], se, t, p };
  });
  return { nObs, nUnits, df, r2, coefs };
}

// Compute Non-Church Nurture (8 facets) and Church-4 (4 facets) composite matrices for clean non-overlapping econometric specification
const CHURCH4 = ["con", "scr", "art", "cal"];
const NONCHURCH_NUR = FAC14.filter(f => f !== "gen" && f !== "gd" && !CHURCH4.includes(f)); // 8 facets: lang, leg, fam, learn, civ, ind, food, ea_mar
const M_church4 = computeWeightsAndM0(CHURCH4, dM3a, N).M0;
const M_nonChNur = computeWeightsAndM0(NONCHURCH_NUR, dM3a, N).M0;

const HOME_IDX = allIdx.filter(k => !["USA", "CAN", "QUE", "AUS", "NZL", "ISR", "ASH"].includes(codes[k]));

function runDyadicSpecs(subIdx, label) {
  const pairs = [];
  for (let a = 0; a < subIdx.length; a++) for (let b = a + 1; b < subIdx.length; b++) pairs.push([subIdx[a], subIdx[b]]);
  const yNur = pairs.map(([i, j]) => M_nurRed[i][j]);
  const yNonCh = pairs.map(([i, j]) => M_nonChNur[i][j]);
  const xGen = pairs.map(([i, j]) => dM3a.gen[i][j]);
  const xKm = pairs.map(([i, j]) => lnKmM[i][j]);
  const xGd = pairs.map(([i, j]) => dM3a.gd[i][j]);
  const xCh4 = pairs.map(([i, j]) => M_church4[i][j]);

  const m1 = dyadicOLS(yNur, pairs.map((_, r) => [1, xGen[r]]), pairs, ["Intercept", "Genetics"], subIdx.length);
  const m2 = dyadicOLS(yNur, pairs.map((_, r) => [1, xGen[r], xKm[r]]), pairs, ["Intercept", "Genetics", "ln(1+km)"], subIdx.length);
  const m3 = dyadicOLS(yNur, pairs.map((_, r) => [1, xGen[r], xKm[r], xGd[r]]), pairs, ["Intercept", "Genetics", "ln(1+km)", "GeoDesc"], subIdx.length);
  const m4 = dyadicOLS(yNonCh, pairs.map((_, r) => [1, xGen[r], xKm[r], xCh4[r]]), pairs, ["Intercept", "Genetics", "ln(1+km)", "Church4"], subIdx.length);
  console.log(`  [${label}, N=${subIdx.length}, pairs=${pairs.length}]`);
  for (const [tag, m] of [["(1) Nur~Gen", m1], ["(2) Nur~Gen+lnKm", m2], ["(3) Nur~Gen+lnKm+GD", m3], ["(4) NonChNur~Gen+lnKm+Ch4", m4]]) {
    const s = m.coefs.slice(1).map(c => `${c.name}=${c.beta.toFixed(3)}(SE=${c.se.toFixed(3)},p=${c.p.toFixed(3)})`).join(" | ");
    console.log(`    ${tag.padEnd(26)} R2=${m.r2.toFixed(3)} | ${s}`);
  }
  return { m1, m2, m3, m4 };
}

const dyadicReg = {
  all53: runDyadicSpecs(allIdx, "All 53 Core"),
  home46: runDyadicSpecs(HOME_IDX, "46 Homeland Europe"),
};

// Anderson (2001) PERMANOVA (1,000 permutations)
function permanova(M, lab, subIdx, nPerm = 1000, seed0 = 555) {
  const m = subIdx.length;
  const calc = (lblArr) => {
    let ssT = 0;
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) ssT += M[subIdx[a]][subIdx[b]] ** 2;
    ssT /= m;
    const byG = {};
    for (let a = 0; a < m; a++) (byG[lblArr[a]] ||= []).push(subIdx[a]);
    const gKeys = Object.keys(byG);
    let ssW = 0;
    for (const g of gKeys) {
      const mem = byG[g];
      let s = 0;
      for (let a = 0; a < mem.length; a++) for (let b = a + 1; b < mem.length; b++) s += M[mem[a]][mem[b]] ** 2;
      ssW += s / mem.length;
    }
    const ssB = ssT - ssW;
    const G = gKeys.length;
    const F = (ssB / (G - 1)) / (ssW / (m - G));
    return { R2: ssB / ssT, F, df1: G - 1, df2: m - G };
  };
  const obsLbl = subIdx.map(i => lab[i]);
  const obs = calc(obsLbl);
  let seed = seed0;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let ge = 0;
  for (let t = 0; t < nPerm; t++) {
    const p = [...obsLbl];
    for (let i = m - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    if (calc(p).F >= obs.F) ge++;
  }
  return { ...obs, p: (ge + 1) / (nPerm + 1), nUnits: m };
}

const nonOut51 = allIdx.filter(i => cwLab[i] < 2);
// Build k=9 labels from RES.M3a.sub9
const labSub9 = {};
RES.M3a.sub9.forEach((g, gi) => (Array.isArray(g) ? g : g.codes).forEach(c => { labSub9[IDX[c]] = gi; }));

const permanovaRes = {
  macro3_all53: permanova(M0, cwLab, allIdx, 1000, 551),
  westEast2_51: permanova(M0, cwLab, nonOut51, 1000, 552),
  sub9_all53: permanova(M0, labSub9, allIdx, 1000, 553),
};
console.log("  PERMANOVA (1,000 perms):");
for (const [k, v] of Object.entries(permanovaRes)) {
  console.log(`    ${k.padEnd(16)} R2=${(100*v.R2).toFixed(1)}% | pseudo-F(${v.df1},${v.df2})=${v.F.toFixed(2)} | p=${v.p.toFixed(4)}`);
}

// =========================================================================
// MODULE D: Non-Hierarchical PAM (k-Medoids) & Classical MDS / PCoA
// =========================================================================
console.log("\n=== MODULE D: PAM (k-MEDOIDS) & CLASSICAL MDS / PCoA ===");

function pamKMedoids(M, idxList, k) {
  const m = idxList.length;
  // BUILD phase (Kaufman & Rousseeuw 1990)
  const medoids = [];
  // First medoid: minimizes total distance to all other points
  let best0 = idxList[0], bd0 = Infinity;
  for (const i of idxList) {
    let s = 0; for (const j of idxList) s += M[i][j];
    if (s < bd0) { bd0 = s; best0 = i; }
  }
  medoids.push(best0);
  while (medoids.length < k) {
    let bestC = -1, bestGain = -Infinity;
    for (const c of idxList) {
      if (medoids.includes(c)) continue;
      let gain = 0;
      for (const j of idxList) {
        if (medoids.includes(j)) continue;
        const dj = Math.min(...medoids.map(md => M[j][md]));
        gain += Math.max(0, dj - M[j][c]);
      }
      if (gain > bestGain) { bestGain = gain; bestC = c; }
    }
    medoids.push(bestC);
  }
  const totalCost = (meds) => {
    let cost = 0;
    for (const j of idxList) cost += Math.min(...meds.map(md => M[j][md]));
    return cost;
  };
  // SWAP phase until local optimum
  let curCost = totalCost(medoids);
  let improved = true;
  while (improved) {
    improved = false;
    let bestMeds = null, bestC = curCost;
    for (let mi = 0; mi < k; mi++) {
      for (const h of idxList) {
        if (medoids.includes(h)) continue;
        const cand = [...medoids]; cand[mi] = h;
        const c = totalCost(cand);
        if (c < bestC - 1e-12) { bestC = c; bestMeds = cand; }
      }
    }
    if (bestMeds) { for (let i = 0; i < k; i++) medoids[i] = bestMeds[i]; curCost = bestC; improved = true; }
  }
  const lab = {};
  for (const j of idxList) {
    let bm = 0, bd = Infinity;
    for (let mi = 0; mi < k; mi++) if (M[j][medoids[mi]] < bd) { bd = M[j][medoids[mi]]; bm = mi; }
    lab[j] = bm;
  }
  const sil = silhouette(M, lab, idxList);
  return { k, medoids: medoids.map(i => codes[i]), lab, sil: sil.avg, cost: curCost };
}

const pam2_51 = pamKMedoids(M0, nonOut51, 2);
const pam3_53 = pamKMedoids(M0, allIdx, 3);
const pam2ARI = ari(cwLab, pam2_51.lab, nonOut51);
const pam3ARI = ari(cwLab, pam3_53.lab, allIdx);
// Check which units differ between PAM k=2 (51) and UPGMA West/East (orient PAM labels)
const pam2Flipped = (() => {
  const c0 = nonOut51.filter(i => pam2_51.lab[i] === cwLab[i]).length;
  const c1 = nonOut51.filter(i => (1 - pam2_51.lab[i]) === cwLab[i]).length;
  const flip = c1 > c0;
  return nonOut51.filter(i => (flip ? 1 - pam2_51.lab[i] : pam2_51.lab[i]) !== cwLab[i]).map(i => codes[i]);
})();
console.log(`  PAM k=2 (51 non-outliers): medoids=[${pam2_51.medoids.join(", ")}] | ARI vs UPGMA=${pam2ARI.toFixed(3)} | SIL=${pam2_51.sil.toFixed(4)} | diff(${pam2Flipped.length})=${pam2Flipped.join(",") || "none"}`);
console.log(`  PAM k=3 (all 53 units):    medoids=[${pam3_53.medoids.join(", ")}] | ARI vs UPGMA=${pam3ARI.toFixed(3)} | SIL=${pam3_53.sil.toFixed(4)}`);

// Classical Metric MDS / PCoA via exact Jacobi symmetric eigendecomposition
function classicalPCoA(M, idxList) {
  const m = idxList.length;
  const D2 = sq(m);
  const rowMean = new Array(m).fill(0);
  let grand = 0;
  for (let a = 0; a < m; a++) {
    for (let b = 0; b < m; b++) {
      const v = M[idxList[a]][idxList[b]] ** 2;
      D2[a][b] = v;
      rowMean[a] += v / m;
      grand += v / (m * m);
    }
  }
  const B = sq(m);
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) B[a][b] = -0.5 * (D2[a][b] - rowMean[a] - rowMean[b] + grand);

  // Jacobi cyclic eigensolver for symmetric matrix B
  const V = sq(m);
  for (let i = 0; i < m; i++) V[i][i] = 1;
  const A = B.map(r => [...r]);
  for (let sweep = 0; sweep < 80; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) maxOff = Math.max(maxOff, Math.abs(A[p][q]));
    if (maxOff < 1e-12) break;
    for (let p = 0; p < m; p++) {
      for (let q = p + 1; q < m; q++) {
        const apq = A[p][q];
        if (Math.abs(apq) < 1e-14) continue;
        const tau = (A[q][q] - A[p][p]) / (2 * apq);
        const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t), s = t * c;
        const app = A[p][p], aqq = A[q][q];
        A[p][p] = app - t * apq; A[q][q] = aqq + t * apq; A[p][q] = A[q][p] = 0;
        for (let r = 0; r < m; r++) if (r !== p && r !== q) {
          const arp = A[r][p], arq = A[r][q];
          A[r][p] = A[p][r] = c * arp - s * arq;
          A[r][q] = A[q][r] = s * arp + c * arq;
        }
        for (let r = 0; r < m; r++) {
          const vrp = V[r][p], vrq = V[r][q];
          V[r][p] = c * vrp - s * vrq;
          V[r][q] = s * vrp + c * vrq;
        }
      }
    }
  }
  const eigs = Array.from({ length: m }, (_, i) => ({ val: A[i][i], vec: V.map(r => r[i]) }))
    .sort((a, b) => b.val - a.val);
  const posSum = eigs.filter(e => e.val > 0).reduce((s, e) => s + e.val, 0);
  const coords = Array.from({ length: m }, (_, a) => [
    eigs[0].vec[a] * Math.sqrt(Math.max(0, eigs[0].val)),
    eigs[1].vec[a] * Math.sqrt(Math.max(0, eigs[1].val)),
    eigs[2].vec[a] * Math.sqrt(Math.max(0, eigs[2].val)),
  ]);
  // Shepard distance correlation in 2D and 3D
  const dOrig = [], d2D = [], d3D = [];
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) {
    dOrig.push(M[idxList[a]][idxList[b]]);
    d2D.push(Math.hypot(coords[a][0] - coords[b][0], coords[a][1] - coords[b][1]));
    d3D.push(Math.hypot(coords[a][0] - coords[b][0], coords[a][1] - coords[b][1], coords[a][2] - coords[b][2]));
  }
  return {
    varPct: eigs.slice(0, 5).map(e => 100 * e.val / posSum),
    shepard2D: corr(dOrig, d2D),
    shepard3D: corr(dOrig, d3D),
    coords: Object.fromEntries(idxList.map((u, a) => [codes[u], { pc1: coords[a][0], pc2: coords[a][1], pc3: coords[a][2], cw: cwLab[u] }])),
  };
}

const pcoaAll = classicalPCoA(M0, allIdx);
const pcoa51 = classicalPCoA(M0, nonOut51);
// Check correlation of PCoA axes (on 51 non-outliers) with West/East indicator, Latitude, Longitude
const pc1_51 = nonOut51.map(i => pcoa51.coords[codes[i]].pc1);
const pc2_51 = nonOut51.map(i => pcoa51.coords[codes[i]].pc2);
const isEast51 = nonOut51.map(i => cwLab[i]);
const lat51 = nonOut51.map(i => A.POPC[codes[i]][0]);
const lon51 = nonOut51.map(i => A.POPC[codes[i]][1]);
const pcoaAxisCorr = {
  pc1_westEast: Math.abs(corr(pc1_51, isEast51)),
  pc2_westEast: Math.abs(corr(pc2_51, isEast51)),
  pc1_lat: corr(pc1_51, lat51),
  pc2_lat: corr(pc2_51, lat51),
  pc1_lon: corr(pc1_51, lon51),
  pc2_lon: corr(pc2_51, lon51),
};
console.log(`  PCoA All 53: PC1=${pcoaAll.varPct[0].toFixed(1)}%, PC2=${pcoaAll.varPct[1].toFixed(1)}%, PC3=${pcoaAll.varPct[2].toFixed(1)}% (Top-3=${(pcoaAll.varPct[0]+pcoaAll.varPct[1]+pcoaAll.varPct[2]).toFixed(1)}%) | Shepard r: 2D=${pcoaAll.shepard2D.toFixed(3)}, 3D=${pcoaAll.shepard3D.toFixed(3)}`);
console.log(`  PCoA 51 Core: PC1=${pcoa51.varPct[0].toFixed(1)}%, PC2=${pcoa51.varPct[1].toFixed(1)}%, PC3=${pcoa51.varPct[2].toFixed(1)}% | |r(PC1, West/East)|=${pcoaAxisCorr.pc1_westEast.toFixed(3)}, |r(PC2, Lat)|=${Math.abs(pcoaAxisCorr.pc2_lat).toFixed(3)}`);

// =========================================================================
// MODULE E: Outlier Threshold Sweep (z = 2.5, 3.0, 3.5, 4.0, Infinity)
// =========================================================================
console.log("\n=== MODULE E: OUTLIER THRESHOLD SWEEP ===");
const outlierSweep = [];
for (const zt of [2.5, 3.0, 3.5, 4.0, 999]) {
  const res = runConsensusPipeline(FAC14, dM3a, codes, { B: 300, zThresh: zt });
  const a53 = ari(cwLab, res.part.lab, allIdx);
  const a51 = ari(cwLab, res.part.lab, nonOut51);
  const mv = allIdx.filter(i => cwLab[i] !== res.part.lab[i]).map(i => codes[i]);
  outlierSweep.push({
    zThresh: zt === 999 ? "None" : zt,
    flagged: res.out.map(i => codes[i]),
    ariAll53: a53, ariCore51: a51,
    sil: res.sil.avg, coph: res.coph,
    nMoved: mv.length, moved: mv,
  });
  console.log(`  z > ${String(zt === 999 ? "None" : zt).padEnd(4)} | flagged=[${res.out.map(i => codes[i]).join(",") || "none"}] | ARI(53)=${a53.toFixed(3)} ARI(51)=${a51.toFixed(3)} | SIL=${res.sil.avg.toFixed(4)} | moved=${mv.join(",") || "none"}`);
}

// =========================================================================
// MODULE F: WWF Ecoregions (Udvardy/WWF XLSX) & Continuous ERA5 Climate Sensitivity for gd
// =========================================================================
console.log("\n=== MODULE F: WWF ECOREGIONS & CONTINUOUS ERA5 CLIMATE SENSITIVITY FOR gd ===");
const { records: wwfRecs } = parseWwfXlsx();
const wwfProfiles = buildWwfUnitProfiles(codes, wwfRecs);

// Build 4 alternative gd matrices
const dGdTree = sq(N), dGdBio = sq(N), dGdFlat = sq(N), dGdEra5 = sq(N);
const e5m = [0, 1, 2, 3].map(k => codes.reduce((s, c) => s + A.DUAL.ERA5[c][k], 0) / N);
const e5s = [0, 1, 2, 3].map(k => Math.sqrt(codes.reduce((s, c) => s + (A.DUAL.ERA5[c][k] - e5m[k]) ** 2, 0) / N));
const e5z = Object.fromEntries(codes.map(c => [c, [0, 1, 2, 3].map(k => (A.DUAL.ERA5[c][k] - e5m[k]) / e5s[k])]));
let maxE5 = 0;
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
  let s = 0; for (let k = 0; k < 4; k++) s += (e5z[codes[i]][k] - e5z[codes[j]][k]) ** 2;
  maxE5 = Math.max(maxE5, Math.sqrt(s));
}
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
  dGdTree[i][j] = dGdTree[j][i] = wwfTreeEmd(wwfProfiles[codes[i]], wwfProfiles[codes[j]]);
  dGdBio[i][j] = dGdBio[j][i] = wwfBiomeEmd(wwfProfiles[codes[i]], wwfProfiles[codes[j]]);
  dGdFlat[i][j] = dGdFlat[j][i] = wwfEcoJaccard(wwfProfiles[codes[i]], wwfProfiles[codes[j]]);
  let s = 0; for (let k = 0; k < 4; k++) s += (e5z[codes[i]][k] - e5z[codes[j]][k]) ** 2;
  dGdEra5[i][j] = dGdEra5[j][i] = Math.sqrt(s) / maxE5;
}

const gdSensitivity = [];
for (const [label, mat] of [
  ["gd = WWF Hierarchical Tree EMD (Realm->Biome->Eco)", dGdTree],
  ["gd = WWF Multi-Biome EMD (Realm->Family->Biome)", dGdBio],
  ["gd = WWF Flat Ecoregion Jaccard", dGdFlat],
  ["gd = Continuous ERA5 1991-2020 Climate (4 vars)", dGdEra5],
]) {
  const res = runConsensusPipeline(FAC14, { ...dM3a, gd: mat }, codes, { B: 300 });
  const a53 = ari(cwLab, res.part.lab, allIdx);
  const mv = allIdx.filter(i => cwLab[i] !== res.part.lab[i]).map(i => codes[i]);
  // Also audit vector metrics
  const vMat = [], vEra = [], vKm = [], vSz = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    vMat.push(mat[i][j]); vEra.push(dGdEra5[i][j]); vKm.push(lnKmM[i][j]);
    vSz.push(Math.abs(Math.log(1 + wwfProfiles[codes[i]].length) - Math.log(1 + wwfProfiles[codes[j]].length)));
  }
  const rEra = corr(vMat, vEra);
  const pctOne = 100 * vMat.filter(x => x >= 0.9999).length / vMat.length;
  const rSize = corr(vMat, vSz);
  gdSensitivity.push({
    label, ari: a53, sil: res.sil.avg, coph: res.coph,
    exact: res.exact, minNonOutSupp: res.minNonOutSupp,
    nMoved: mv.length, moved: mv, gdINF: res.INF.gd,
    rEra5: rEra, sbEra5: 2 * rEra / (1 + rEra), pctCeiling: pctOne, rSizeBias: rSize,
  });
  console.log(`  ${label.padEnd(50)} ARI=${a53.toFixed(3)} SIL=${res.sil.avg.toFixed(4)} coph=${res.coph.toFixed(4)} exact=${res.exact}/300 moved=${mv.length} | r_ERA5=${rEra.toFixed(3)} %1=${pctOne.toFixed(1)}% r_size=${rSize.toFixed(3)}`);
}

// =========================================================================
// MODULE G: Exhaustive D-PLACE EA Additional Facet Sensitivity (M4b: + EA074/076 Inheritance)
// =========================================================================
console.log("\n=== MODULE G: D-PLACE EA074/076 PROPERTY INHERITANCE SENSITIVITY (M4b) ===");
const gnEE = JSON.parse(fs.readFileSync("paper/replication/data/gn2018_ee_sib.json", "utf8"));
const byIsoEE = Object.fromEntries(gnEE.rows.map(r => [r.isocode, r]));
const ISO_CLEAN = {
  ISL: "ISL", NOR: "NOR", SWE: "SWE", FIN: "FIN", DEN: "DNK", EST: "EST", LAT: "LVA", LIT: "LTU",
  RUS: "RUS", BLR: "BLR", POL: "POL", IRL: "IRL", ULS: "GBR", SCO: "GBR", ENG: "GBR", NLD: "NLD",
  BEL: "BEL", LUX: "LUX", FRA: "FRA", NGR: "DEU", RHI: "DEU", SWA: "DEU", BAV: "DEU", SUI: "CHE",
  AUT: "AUT", BOH: "CZE", SLK: "SVK", HUN: "HUN", ROM: "ROU", MOL: "MDA", UKR: "UKR", GAL: "UKR",
  POR: "PRT", ESP: "ESP", NIT: "ITA", MEZ: "ITA", SAR: "ITA", SLO: "SVN", CRO: "HRV", BOS: "BIH",
  SRB: "YUG", MNE: "YUG", ALB: "ALB", MAC: "MKD", BUL: "BGR", GRE: "GRC",
  USA: "USA", CAN: "CAN", QUE: "CAN", AUS: "AUS", NZL: "AUS", ISR: null, ASH: null,
};
const getEaDist = (v) => {
  const cols = gnEE.vnames.filter((vn, i) => vn.startsWith(v + "_grp") && !/missing/i.test(gnEE.vlabels[i]));
  const d = {};
  for (const c of codes) {
    const row = ISO_CLEAN[c] ? byIsoEE[ISO_CLEAN[c]] : null;
    if (!row) continue;
    const vals = cols.map(col => Number(row[col]) || 0);
    const s = vals.reduce((a, b) => a + b, 0);
    if (s > 0.5) d[c] = vals.map(x => x / s);
  }
  return d;
};
const d74 = getEaDist("v74"), d76 = getEaDist("v76");
const tvdVec = (a, b) => 0.5 * a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0);
const dEaInh = sq(N);
let covInh = 0;
for (let i = 0; i < N; i++) {
  if (d74[codes[i]] || d76[codes[i]]) covInh++;
  for (let j = i + 1; j < N; j++) {
    const parts = [];
    if (d74[codes[i]] && d74[codes[j]]) parts.push(tvdVec(d74[codes[i]], d74[codes[j]]));
    if (d76[codes[i]] && d76[codes[j]]) parts.push(tvdVec(d76[codes[i]], d76[codes[j]]));
    dEaInh[i][j] = dEaInh[j][i] = parts.length ? mean(parts) : NaN;
  }
}
const m4bRes = runConsensusPipeline([...FAC14, "ea_inh"], { ...dM3a, ea_inh: dEaInh }, codes, { B: 300 });
const m4bARI = ari(cwLab, m4bRes.part.lab, allIdx);
const m4bMoved = allIdx.filter(i => cwLab[i] !== m4bRes.part.lab[i]).map(i => codes[i]);
console.log(`  M4b (15 facets, +EA074/076, cov=${covInh}/53): ARI=${m4bARI.toFixed(3)} SIL=${m4bRes.sil.avg.toFixed(4)} coph=${m4bRes.coph.toFixed(4)} exact=${m4bRes.exact}/300 minSupp=${(100*m4bRes.minNonOutSupp).toFixed(0)}% moved=${m4bMoved.join(",") || "none"}`);
const dplaceM4b = {
  cov: covInh, ari: m4bARI, sil: m4bRes.sil.avg, coph: m4bRes.coph,
  exact: m4bRes.exact, minNonOutSupp: m4bRes.minNonOutSupp,
  nMoved: m4bMoved.length, moved: m4bMoved, inhINF: m4bRes.INF.ea_inh,
};

// Save all bullet-proofing results cleanly
const bpOut = {
  generatedAt: new Date().toISOString(),
  sovereignTests,
  directAadrTests,
  euroIbdTests,
  dyadicReg,
  permanovaRes,
  pam: {
    k2_51: { ...pam2_51, ariVsUpgma: pam2ARI, diffUnits: pam2Flipped },
    k3_53: { ...pam3_53, ariVsUpgma: pam3ARI },
  },
  pcoa: { all53: pcoaAll, core51: pcoa51, axisCorr51: pcoaAxisCorr },
  outlierSweep,
  gdSensitivity,
  dplaceM4b,
  wwfAuditSummary: {
    nRows: wwfRecs.length,
    topCounts: codes.map(c => ({ code: c, nEco: wwfProfiles[c].length, nBio: new Set(wwfProfiles[c].map(r => r.biome)).size }))
      .sort((a, b) => b.nEco - a.nEco).slice(0, 6),
  },
};
fs.writeFileSync("paper/replication/results_bulletproof.json", JSON.stringify(bpOut, null, 2));
console.log("\nWrote paper/replication/results_bulletproof.json successfully!");
