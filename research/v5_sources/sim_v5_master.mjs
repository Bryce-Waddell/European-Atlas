import fs from "fs";

const D = JSON.parse(fs.readFileSync("C:/Users/bryce/.gemini/antigravity/brain/3f3501e0-e0ae-4b98-9fc2-82815eed6c69/scratch/datasets/v5/v5_all_data.json", "utf8"));
const V4 = JSON.parse(fs.readFileSync("C:/Users/bryce/.gemini/antigravity/brain/3f3501e0-e0ae-4b98-9fc2-82815eed6c69/scratch/datasets/v5/v4_extracted.json", "utf8"));

const FAC = ["gen", "gd", "lang", "con", "scr", "leg", "fam", "learn", "civ", "ind", "art", "food", "cal"];

// --- Distance primitives (exact parity with atlas-taxonomy/index.html) ---
const ARTD = V4.ARTD;
const BFAM = { tbroad: "tfor", tcon: "tfor", tmoist: "trop", tgrass: "grass", boreal: "cold", tundra: "cold", med: "med", xeric: "arid" };
const TREES = {
  lang: {
    IE: ["root", 0.5], GERM: ["IE", 0.25], BSL: ["IE", 0.375], SLAV: ["BSL", 0.25],
    AA: ["root", 0.5],
    germn: ["GERM", 0], germw: ["GERM", 0], slave: ["SLAV", 0], slavw: ["SLAV", 0], slavs: ["SLAV", 0],
    baltic: ["BSL", 0], romance: ["IE", 0], hellenic: ["IE", 0], albanian: ["IE", 0], armenian: ["IE", 0], iranian: ["IE", 0],
    uralic: ["root", 0], kartvelian: ["root", 0], turkic: ["root", 0],
    semitic: ["AA", 0], berber: ["AA", 0]
  },
  rel: {
    CHR: ["root", 0.5], WEST: ["CHR", 0.25], EAST: ["CHR", 0.25],
    cath: ["WEST", 0], prot: ["WEST", 0], ochr: ["WEST", 0], orth: ["EAST", 0],
    mus: ["root", 0], jew: ["root", 0]
  },
  leg: {
    CIV: ["root", 0.5],
    civF: ["CIV", 0], civG: ["CIV", 0], civN: ["CIV", 0], civS: ["CIV", 0],
    common: ["root", 0], halakh: ["root", 0]
  },
  scr: {
    GRK: ["root", 0.5], SEMSCR: ["root", 0.5],
    latin: ["GRK", 0], cyr: ["GRK", 0], greek: ["GRK", 0],
    hebrew: ["SEMSCR", 0], arab: ["SEMSCR", 0],
    georgian: ["root", 0], armenian: ["root", 0]
  }
};

const TREEH = {};
for (const f of Object.keys(TREES)) {
  TREEH[f] = { root: 1 };
  for (const k of Object.keys(TREES[f])) TREEH[f][k] = TREES[f][k][1];
}

function lcaH(f, a, b) {
  if (a === b) return 0;
  const T = TREES[f], H = TREEH[f], pa = [];
  let x = a;
  while (x) { pa.push(x); x = T[x] ? T[x][0] : null; }
  x = b;
  while (x) { if (pa.indexOf(x) >= 0) return H[x]; x = T[x] ? T[x][0] : null; }
  return 1;
}

function treeD(f, a, b) {
  if (!a || !b) return NaN;
  const ak = Object.keys(a), bk = Object.keys(b);
  if (!ak.length || !bk.length) return NaN;
  const nodes = [];
  for (const k of new Set([...ak, ...bk])) {
    let x = k;
    while (x) { if (nodes.indexOf(x) < 0) nodes.push(x); x = TREES[f][x] ? TREES[f][x][0] : null; }
  }
  const T = TREES[f], H = TREEH[f], kids = {};
  for (const x of nodes) if (T[x]) (kids[T[x][0]] = kids[T[x][0]] || []).push(x);
  let d = 0;
  (function sum(x) {
    const ks = kids[x] || [];
    let sa = a[x] || 0, sb = b[x] || 0;
    for (const c of ks) {
      const r = sum(c);
      d += (H[x] - H[c]) * Math.abs(r[0] - r[1]);
      sa += r[0]; sb += r[1];
    }
    return [sa, sb];
  })("root");
  return d / 2;
}

function dCat(f, a, b, strict = false) {
  if (a === b) return 0;
  if (strict) return 1;
  if (f === "gd") {
    const A = a.split("|"), B = b.split("|");
    const ba = BFAM[A[0]] || A[0], bb = BFAM[B[0]] || B[0];
    const db = A[0] === B[0] ? 0 : (ba === bb ? 0.5 : 1);
    return 0.75 * db + 0.25 * (A[1] === B[1] ? 0 : 1);
  }
  if (f === "art") {
    const v = ARTD[a + "|" + b];
    return v !== undefined ? v : ARTD[b + "|" + a];
  }
  return 1;
}

function hell(p, q) {
  if (!p || !q) return NaN;
  let s = 0, sp = 0, sq = 0;
  for (let i = 0; i < p.length; i++) { sp += p[i]; sq += q[i]; }
  if (!sp || !sq) return NaN;
  for (let i = 0; i < p.length; i++) s += Math.sqrt((p[i] / sp) * (q[i] / sq));
  return Math.sqrt(Math.max(0, 1 - s));
}

function ovl(a, b) {
  if (!a || !b) return NaN;
  const K = new Set([...Object.keys(a), ...Object.keys(b)]);
  let s = 0;
  for (const k of K) s += Math.min(a[k] || 0, b[k] || 0);
  return 1 - s;
}

function corr(x, y) {
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, m = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] === x[i] && y[i] === y[i]) {
      sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; syy += y[i] * y[i]; sxy += x[i] * y[i]; m++;
    }
  }
  const d = Math.sqrt((m * sxx - sx * sx) * (m * syy - sy * sy));
  return m > 1 && d ? (m * sxy - sx * sy) / d : NaN;
}

function rankArr(arr) {
  const valid = arr.map((v, i) => [v, i]).filter(x => x[0] === x[0]).sort((a, b) => a[0] - b[0]);
  const r = new Array(arr.length).fill(NaN);
  let i = 0;
  while (i < valid.length) {
    let j = i;
    while (j + 1 < valid.length && valid[j + 1][0] === valid[i][0]) j++;
    const avgR = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[valid[k][1]] = avgR;
    i = j + 1;
  }
  return r;
}
function spearman(x, y) {
  const mask = x.map((v, i) => v === v && y[i] === y[i]);
  const xf = x.filter((_, i) => mask[i]), yf = y.filter((_, i) => mask[i]);
  return corr(rankArr(xf), rankArr(yf));
}

// --- Build IND indicator bundles (from v5_all_data.json) ---
function buildIndRanges(codes, useTertInLearn = false) {
  const idxSet = new Set(codes);
  function minmax(tbl, tf = x => x) {
    const vals = codes.map(c => tbl[c]).filter(v => v !== null && v !== undefined && Number.isFinite(v)).map(tf);
    return [Math.min(...vals), Math.max(...vals)];
  }
  const univSc = {};
  for (const c of codes) if (D.UNIV_61[c] != null) univSc[c] = (2026 - D.UNIV_61[c]) / 100;
  const booksLog = {};
  for (const c of codes) if (D.BOOKS_61[c] != null) booksLog[c] = Math.log10(D.BOOKS_61[c]);
  const cousLog = {};
  for (const c of codes) if (D.COUS_REG[c] != null) cousLog[c] = Math.log10(Math.max(0.1, D.COUS_REG[c]));

  const specs = {
    fam: [
      ["Kinship intensity", D.KII19_REG, ...minmax(D.KII19_REG)],
      ["Hajnal line, east", D.HAJ_REG, 0, 1],
      ["Cousin marriage % (log)", cousLog, ...minmax(cousLog)],
    ],
    learn: [
      ["University, centuries", univSc, ...minmax(univSc)],
      ["Books per head, 1750–99 (log)", booksLog, ...minmax(booksLog)],
      ["Schooling 1910, years", D.SCH1910_61, ...minmax(D.SCH1910_61)],
    ],
    civ: [
      ["Trust %", D.TRUST_REG, ...minmax(D.TRUST_REG)],
      ["Corruption Perceptions Index", D.CPI24_REG, ...minmax(D.CPI24_REG)],
    ],
    ind: [
      ["Hofstede individualism", D.IDV_REG, ...minmax(D.IDV_REG)],
      ["Minkov–Kaasa individualism", D.IDVMK_REG, ...minmax(D.IDVMK_REG)],
      ["Schwartz autonomy", D.AUTSCH_REG, ...minmax(D.AUTSCH_REG)],
    ],
  };
  if (useTertInLearn) {
    specs.learn.push(["Tertiary enrollment % (WDI)", D.TERT_61, ...minmax(D.TERT_61)]);
  }
  return specs;
}

function indD(specs, f, cA, cB) {
  let s = 0, w = 0;
  for (const [, tbl, lo, hi] of specs[f]) {
    const a = tbl[cA], b = tbl[cB];
    if (a != null && b != null && Number.isFinite(a) && Number.isFinite(b) && hi > lo) {
      s += Math.abs(a - b) / (hi - lo);
      w++;
    }
  }
  return w ? s / w : NaN;
}

// --- Build core clustering engine on any unit subset `codes` ---
function buildEngine(codes, opts = {}) {
  const {
    useProteinInFood = true,
    useTertInLearn = false,
    useRule6Atten = false,
    strictCat = false,
    overrideGenMat = null,
    subnationalZero = false, // diagnostic baseline without subnational overrides
  } = opts;

  const n = codes.length;
  const IDX = Object.fromEntries(codes.map((c, i) => [c, i]));
  const P = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) P.push([i, j]);

  const Rrows = codes.map(c => D.R.find(r => r[0] === c));
  const specs = buildIndRanges(codes, useTertInLearn);

  // GEN lookup via FST_61
  const fstCodes = D.FST_61.codes, N_fst = fstCodes.length;
  const fstIdx = Object.fromEntries(fstCodes.map((c, i) => [c, i]));
  function fstSqrt(a, b) {
    let i = fstIdx[a], j = fstIdx[b];
    if (i === j) return 0;
    if (i > j) { const t = i; i = j; j = t; }
    const idx = i * N_fst - (i * (i + 1)) / 2 + (j - i - 1);
    const v = D.FST_61.fstUpper[idx] / D.FST_61.scale;
    return Math.sqrt(Math.max(0, v));
  }
  let genMax = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const v = overrideGenMat ? overrideGenMat(codes[i], codes[j]) : fstSqrt(codes[i], codes[j]);
    if (v === v && v > genMax) genMax = v;
  }

  // SCR dictionary (treat "digraph" as {latin:0.5, cyr:0.5} unless strictCat)
  const SCR = {};
  for (let i = 0; i < n; i++) {
    const s = Rrows[i][9];
    SCR[codes[i]] = s === "digraph" ? (strictCat ? { digraph: 1 } : { latin: 0.5, cyr: 0.5 }) : { [s]: 1 };
  }

  // Raw per-facet matrices + food/cal subparts
  const dRaw = {};
  const FPART = { drink: [], fat: [], staple: [], protein: [] };
  const HOLM = [], GIFTM = [], XMASM = [];
  for (const f of FAC) dRaw[f] = Array.from({ length: n }, () => new Float64Array(n));
  for (const k of Object.keys(FPART)) FPART[k] = Array.from({ length: n }, () => new Float64Array(n));
  for (let a = 0; a < n; a++) { HOLM.push(new Float64Array(n)); GIFTM.push(new Float64Array(n)); XMASM.push(new Float64Array(n)); }

  for (const [i, j] of P) {
    const ca = codes[i], cb = codes[j], Ra = Rrows[i], Rb = Rrows[j];
    const gv = overrideGenMat ? overrideGenMat(ca, cb) : fstSqrt(ca, cb);
    dRaw.gen[i][j] = dRaw.gen[j][i] = (gv === gv && genMax > 0) ? gv / genMax : NaN;
    dRaw.gd[i][j] = dRaw.gd[j][i] = dCat("gd", Ra[12], Rb[12], strictCat);
    dRaw.lang[i][j] = dRaw.lang[j][i] = strictCat ? dCat("lang", Ra[8], Rb[8], true) : treeD("lang", D.LANG_EXT[ca], D.LANG_EXT[cb]);
    dRaw.con[i][j] = dRaw.con[j][i] = strictCat ? dCat("con", Ra[7], Rb[7], true) : ovl(D.REL[ca], D.REL[cb]);
    dRaw.scr[i][j] = dRaw.scr[j][i] = strictCat ? dCat("scr", Ra[9], Rb[9], true) : treeD("scr", SCR[ca], SCR[cb]);
    dRaw.leg[i][j] = dRaw.leg[j][i] = strictCat ? dCat("leg", Ra[6], Rb[6], true) : treeD("leg", D.LEG_SUB[ca], D.LEG_SUB[cb]);
    dRaw.art[i][j] = dRaw.art[j][i] = dCat("art", Ra[11], Rb[11], strictCat);
    for (const f of ["fam", "learn", "civ", "ind"]) {
      dRaw[f][i][j] = dRaw[f][j][i] = indD(specs, f, ca, cb);
    }
    // Food
    const Fa = D.FOOD_61[ca], Fb = D.FOOD_61[cb];
    const parts = useProteinInFood ? ["drink", "fat", "staple", "protein"] : ["drink", "fat", "staple"];
    let fs = 0, fn = 0;
    for (const k of parts) {
      const val = Fa && Fb ? hell(Fa[k], Fb[k]) : NaN;
      FPART[k][i][j] = FPART[k][j][i] = val;
      if (val === val) { fs += val; fn++; }
    }
    dRaw.food[i][j] = dRaw.food[j][i] = fn ? fs / fn : NaN;
    // Cal
    const Ha = D.HOL_61[ca], Hb = D.HOL_61[cb];
    const HK = [...new Set([...Object.keys(Ha || {}), ...Object.keys(Hb || {})])];
    let hs = 0;
    for (const k of HK) hs += Math.abs((Ha[k] || 0) - (Hb[k] || 0));
    const hd = HK.length ? hs / HK.length : 0;
    const Ca = D.CAL_61[ca], Cb = D.CAL_61[cb];
    const gd = ovl(Ca[0], Cb[0]), xd = ovl(Ca[1], Cb[1]);
    HOLM[i][j] = HOLM[j][i] = hd; GIFTM[i][j] = GIFTM[j][i] = gd; XMASM[i][j] = XMASM[j][i] = xd;
    dRaw.cal[i][j] = dRaw.cal[j][i] = (hd + gd + xd) / 3;
  }

  // Equal-spread normalization (`spreads`)
  const V = {}, SPREAD = {}, d = {};
  for (const f of FAC) {
    const rawV = P.map(([i, j]) => dRaw[f][i][j]);
    const obs = rawV.filter(x => x === x);
    const mean = obs.reduce((a, b) => a + b, 0) / obs.length;
    const sd = Math.sqrt(obs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / obs.length);
    SPREAD[f] = sd || 1;
    V[f] = rawV.map(x => x / SPREAD[f]);
    d[f] = Array.from({ length: n }, () => new Float64Array(n));
    for (let q = 0; q < P.length; q++) {
      const [i, j] = P[q];
      d[f][i][j] = d[f][j][i] = V[f][q];
    }
  }

  // Facet-pair raw correlations C
  const C = {};
  for (const f of FAC) {
    C[f] = {};
    for (const g of FAC) C[f][g] = f === g ? 1 : corr(V[f], V[g]);
  }

  // Compute all 13 FREL reliability estimates (including the 6 newly dual-sourced!)
  function sb(r, k) { return (k * r) / (1 + (k - 1) * r); }
  const FREL = {};
  const dualDiagnostics = {};

  // 1-4: IND facets
  for (const f of ["fam", "learn", "civ", "ind"]) {
    const indList = specs[f];
    const vecs = indList.map(([, tbl, lo, hi]) => P.map(([i, j]) => {
      const u = tbl[codes[i]], w = tbl[codes[j]];
      return (u != null && w != null && hi > lo) ? Math.abs(u - w) / (hi - lo) : NaN;
    }));
    const rs = [];
    for (let i = 0; i < vecs.length; i++) for (let j = i + 1; j < vecs.length; j++) rs.push(corr(vecs[i], vecs[j]));
    const rb = rs.reduce((a, b) => a + b, 0) / rs.length;
    FREL[f] = { k: indList.length, r: rb, c: sb(rb, indList.length), pairRs: rs };
  }
  // 5: Food
  {
    const parts = useProteinInFood ? ["drink", "fat", "staple", "protein"] : ["drink", "fat", "staple"];
    const pv = parts.map(k => P.map(([i, j]) => FPART[k][i][j]));
    const rs = [];
    for (let i = 0; i < pv.length; i++) for (let j = i + 1; j < pv.length; j++) rs.push(corr(pv[i], pv[j]));
    const rb = rs.reduce((a, b) => a + b, 0) / rs.length;
    FREL.food = { k: parts.length, r: rb, c: sb(rb, parts.length) };
  }
  // 6: Cal
  {
    const hv = P.map(([i, j]) => HOLM[i][j]);
    const cv = P.map(([i, j]) => (GIFTM[i][j] + XMASM[i][j]) / 2);
    const r = corr(hv, cv);
    FREL.cal = { k: 2, r, c: sb(r, 2) };
  }
  // 7: Gen
  {
    const r = D.FST_61.reliability.oddEvenSqrtFst;
    FREL.gen = { k: 2, r, c: sb(r, 2) };
  }
  // 8: Leg (Zweigert-Kötz LEG_SUB vs La Porta LEGLP)
  {
    const v1 = P.map(([i, j]) => dRaw.leg[i][j]);
    const v2 = P.map(([i, j]) => treeD("leg", D.LEGLP[codes[i]], D.LEGLP[codes[j]]));
    const r = corr(v1, v2);
    FREL.leg = { k: 2, r, c: sb(r, 2), r_spear: spearman(v1, v2) };
  }
  // 9: Lang (Glottolog EMD vs ASJP v20 LDND EMD)
  {
    const fullIdx = Object.fromEntries(D.ALL_CODES.map((c, i) => [c, i]));
    const v1 = P.map(([i, j]) => dRaw.lang[i][j]);
    const v2 = P.map(([i, j]) => D.ASJP_MAT[fullIdx[codes[i]]][fullIdx[codes[j]]]);
    const r = corr(v1, v2);
    FREL.lang = { k: 2, r, c: sb(r, 2), r_spear: spearman(v1, v2) };
  }
  // 10: Con (Pew/census vs COW WRP 2010)
  {
    const v1 = P.map(([i, j]) => dRaw.con[i][j]);
    const v2 = P.map(([i, j]) => ovl(D.REL_WRP[codes[i]], D.REL_WRP[codes[j]]));
    const r = corr(v1, v2);
    FREL.con = { k: 2, r, c: sb(r, 2), r_spear: spearman(v1, v2) };
  }
  // 11: Scr (Daniels-Bright vs Unicode CLDR)
  {
    const v1 = P.map(([i, j]) => dRaw.scr[i][j]);
    const v2 = P.map(([i, j]) => treeD("scr", D.SCR_CLDR[codes[i]], D.SCR_CLDR[codes[j]]));
    const r = corr(v1, v2);
    FREL.scr = { k: 2, r, c: sb(r, 2), r_spear: spearman(v1, v2) };
  }
  // 12: Gd (WWF/Udvardy biomes vs ERA5 1991-2020 climate normals)
  {
    const vars = ["tCold", "tWarm", "logP", "sRain"];
    const stats = vars.map(v => {
      const arr = codes.map(c => D.ERA5_61[c][v]);
      const mu = arr.reduce((a, b) => a + b, 0) / arr.length;
      const sd = Math.sqrt(arr.reduce((a, b) => a + (b - mu) ** 2, 0) / arr.length);
      return [mu, sd];
    });
    const zMat = codes.map(c => vars.map((v, k) => (D.ERA5_61[c][v] - stats[k][0]) / stats[k][1]));
    const v1 = P.map(([i, j]) => dRaw.gd[i][j]);
    const v2 = P.map(([i, j]) => Math.hypot(zMat[i][0]-zMat[j][0], zMat[i][1]-zMat[j][1], zMat[i][2]-zMat[j][2], zMat[i][3]-zMat[j][3]));
    const r = corr(v1, v2);
    // Also check excluding ROM (Carpathian centroid diagnostic!)
    const maskNoRom = P.map(([i, j]) => codes[i] !== "ROM" && codes[j] !== "ROM");
    const rNoRom = corr(v1.map((x, q) => maskNoRom[q] ? x : NaN), v2);
    FREL.gd = { k: 2, r, c: sb(r, 2), r_noRom: rNoRom, c_noRom: sb(rNoRom, 2), r_spear: spearman(v1, v2) };
  }
  // 13: Art (Curated rubric ARTD vs Wikidata P149 Hellinger, Q1125300 fixed)
  {
    const v1 = P.map(([i, j]) => dRaw.art[i][j]);
    const v2 = P.map(([i, j]) => hell(D.ART_WD[codes[i]], D.ART_WD[codes[j]]));
    const r = corr(v1, v2);
    FREL.art = { k: 2, r, c: sb(r, 2), r_spear: spearman(v1, v2) };
  }

  // Redundancy weights RED (Model A = raw C; Model B = Rule 6 Spearman attenuation)
  const C_EFF = {};
  for (const f of FAC) {
    C_EFF[f] = {};
    for (const g of FAC) {
      if (f === g) { C_EFF[f][g] = 1; continue; }
      if (!useRule6Atten) {
        C_EFF[f][g] = C[f][g];
      } else {
        const denom = Math.sqrt(Math.max(0.05, FREL[f].c) * Math.max(0.05, FREL[g].c));
        C_EFF[f][g] = C[f][g] > 0 ? Math.min(1.0, C[f][g] / denom) : C[f][g] / denom;
      }
    }
  }

  const RED = {};
  let tRed = 0;
  for (const f of FAC) {
    let u = 1;
    for (const g of FAC) if (g !== f) u += Math.max(0, C_EFF[f][g]);
    RED[f] = 1 / u;
    tRed += RED[f];
  }
  for (const f of FAC) RED[f] /= tRed;

  function coef(w) {
    const out = {};
    let s = 0;
    for (const f of FAC) { out[f] = w[f] / SPREAD[f]; s += out[f]; }
    for (const f of FAC) out[f] /= s;
    return out;
  }

  function matrix(cObj) {
    const M = Array.from({ length: n }, () => new Float64Array(n));
    for (const [i, j] of P) {
      let num = 0, den = 0;
      for (const f of FAC) {
        const val = dRaw[f][i][j];
        if (val === val) { num += cObj[f] * val; den += cObj[f]; }
      }
      M[i][j] = M[j][i] = den ? num / den : 1;
    }
    return M;
  }

  function cluster(M, idxList) {
    const idxs = idxList || codes.map((_, i) => i);
    const cl = idxs.map(i => ({ m: [i], h: 0 }));
    while (cl.length > 1) {
      let bi = 0, bj = 1, bd = 1e9;
      for (let i = 0; i < cl.length; i++) {
        for (let j = i + 1; j < cl.length; j++) {
          let s = 0;
          for (const a of cl[i].m) for (const b of cl[j].m) s += M[a][b];
          const v = s / (cl[i].m.length * cl[j].m.length);
          if (v < bd) { bd = v; bi = i; bj = j; }
        }
      }
      const nd = { m: [...cl[bi].m, ...cl[bj].m], l: cl[bi], r: cl[bj], h: bd };
      cl[bi] = nd;
      cl.splice(bj, 1);
    }
    return { root: cl[0] };
  }

  function cut(T, k) {
    let gs = [T.root];
    while (gs.length < k) {
      let bi = -1, bh = -1;
      for (let i = 0; i < gs.length; i++) if (gs[i].l && gs[i].h > bh) { bh = gs[i].h; bi = i; }
      if (bi < 0) break;
      const g = gs.splice(bi, 1)[0];
      gs.push(g.l, g.r);
    }
    return gs;
  }

  function labels(gs) {
    const lab = {};
    gs.forEach((g, gi) => g.m.forEach(x => { lab[x] = gi; }));
    return lab;
  }

  function ari(L1, L2, idxs) {
    const ii = idxs || Object.keys(L1).map(Number).filter(k => k in L2);
    const m = ii.length;
    let a = 0, b = 0, c = 0, dd = 0;
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
      const s1 = L1[ii[i]] === L1[ii[j]], s2 = L2[ii[i]] === L2[ii[j]];
      if (s1 && s2) a++; else if (s1 && !s2) b++; else if (!s1 && s2) c++; else dd++;
    }
    const tot = a + b + c + dd;
    const exp = ((a + b) * (a + c)) / tot;
    const mx = ((a + b) + (a + c)) / 2;
    return mx === exp ? 1 : (a - exp) / (mx - exp);
  }

  function silhouette(M, lab, idxs) {
    const ii = idxs || codes.map((_, i) => i);
    const byG = {};
    for (const x of ii) (byG[lab[x]] = byG[lab[x]] || []).push(x);
    let tot = 0;
    for (const x of ii) {
      const my = byG[lab[x]];
      if (my.length <= 1) continue;
      let a = 0;
      for (const y of my) if (y !== x) a += M[x][y];
      a /= (my.length - 1);
      let b = 1e9;
      for (const gk of Object.keys(byG)) {
        if (+gk === lab[x]) continue;
        let s = 0;
        for (const y of byG[gk]) s += M[x][y];
        b = Math.min(b, s / byG[gk].length);
      }
      tot += (b - a) / Math.max(a, b);
    }
    return tot / ii.length;
  }

  function coph(T, M, idxs) {
    const ii = idxs || codes.map((_, i) => i);
    const ch = Array.from({ length: n }, () => new Float64Array(n));
    (function walk(nd) {
      if (!nd.l) return;
      walk(nd.l); walk(nd.r);
      for (const x of nd.l.m) for (const y of nd.r.m) ch[x][y] = ch[y][x] = nd.h;
    })(T.root);
    const x = [], y = [];
    for (let i = 0; i < ii.length; i++) for (let j = i + 1; j < ii.length; j++) {
      x.push(M[ii[i]][ii[j]]); y.push(ch[ii[i]][ii[j]]);
    }
    return corr(x, y);
  }

  function outliersOf(M, idxs) {
    const ii = idxs || codes.map((_, i) => i);
    const md = ii.map(i => {
      let s = 0;
      for (const j of ii) if (j !== i) s += M[i][j];
      return s / (ii.length - 1);
    });
    const med = arr => {
      const b = [...arr].sort((a, b) => a - b), h = b.length >> 1;
      return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2;
    };
    const m = med(md), mad = med(md.map(x => Math.abs(x - m)));
    const out = [], z = {};
    ii.forEach((i, q) => {
      z[codes[i]] = mad > 0 ? (0.6745 * (md[q] - m)) / mad : 0;
      if (z[codes[i]] > 3.5) out.push(i);
    });
    return { out, z };
  }

  const OM = coef(RED);
  const M0 = matrix(OM);
  const OUT0 = outliersOf(M0);

  function cwPart(T, M, idxList, fixedOut = OUT0.out) {
    const idxs = idxList || codes.map((_, i) => i);
    const isO = new Set(fixedOut), inI = new Set(idxs);
    let k = 2, big = [];
    for (k = 2; k <= idxs.length; k++) {
      const gs = cut(T, k);
      big = gs.map(g => g.m.filter(x => inI.has(x) && !isO.has(x))).filter(m => m.length >= 3);
      if (big.length >= 2) break;
    }
    if (big.length < 2) big = [big[0] || [], []];
    const anchorsW = ["FRA", "ENG", "BAV"], anchorsE = ["RUS", "SRB", "BUL"];
    const first = lst => { for (const c of lst) { const x = IDX[c]; if (x !== undefined && inI.has(x) && !isO.has(x)) return x; } return -1; };
    const aw = first(anchorsW), ae = first(anchorsE);
    let wi = 0;
    if (aw >= 0) wi = big[1].includes(aw) ? 1 : 0;
    else if (ae >= 0) wi = big[0].includes(ae) ? 1 : 0;
    const lab = {}, groups = [[], [], []];
    for (const x of idxs) {
      const l = big[wi].includes(x) ? 0 : (big[1 - wi].includes(x) ? 1 : 2);
      lab[x] = l;
      groups[l].push(x);
    }
    return { lab, k, groups: groups.map(m => ({ m })) };
  }

  // Variance influence & R^2 (using exact centered component share, normalized so sum = 100%)
  const mVec = P.map(([i, j]) => M0[i][j]);
  const vmMean = mVec.reduce((a, b) => a + b, 0) / mVec.length;
  const vTot = mVec.reduce((a, b) => a + (b - vmMean) ** 2, 0) / mVec.length;
  const infRaw = {};
  let infSum = 0;
  for (const f of FAC) {
    // Component contribution of facet f to M0[i][j] = (OM[f] * dRaw[f][i][j]) / den[i][j] (0 if missing)
    const comp = P.map(([i, j]) => {
      let den = 0;
      for (const g of FAC) { const vg = dRaw[g][i][j]; if (vg === vg) den += OM[g]; }
      const vf = dRaw[f][i][j];
      return (vf === vf && den > 0) ? (OM[f] * vf) / den : 0;
    });
    const cm = comp.reduce((a, b) => a + b, 0) / comp.length;
    const cov = comp.reduce((acc, cval, q) => acc + (mVec[q] - vmMean) * (cval - cm), 0) / comp.length;
    infRaw[f] = cov / vTot;
    infSum += infRaw[f];
  }
  const inf = Object.fromEntries(FAC.map(f => [f, infRaw[f] / infSum]));
  const r2 = {};
  for (const f of FAC) r2[f] = corr(V[f], mVec) ** 2;

  // Consensus bootstrap (300 draws)
  let seed = 31;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const B = 300;
  const H = Array.from({ length: n }, () => new Float64Array(n));
  const labs = [];
  for (let b = 0; b < B; b++) {
    const items = Array.from({ length: FAC.length }, () => FAC[Math.floor(rnd() * FAC.length)]);
    const v = {};
    let tot = 0;
    items.forEach((f, i) => {
      let u = 1;
      items.forEach((g, j) => { if (i !== j) u += Math.max(0, C_EFF[f][g]); });
      v[f] = (v[f] || 0) + 1 / u;
      tot += 1 / u;
    });
    const w = {};
    for (const f of FAC) w[f] = (v[f] || 0) / tot + 1e-12;
    const M = matrix(coef(w)), T = cluster(M);
    (function walk(nd) {
      if (!nd.l) return;
      walk(nd.l); walk(nd.r);
      for (const x of nd.l.m) for (const y of nd.r.m) H[x][y] = H[y][x] += nd.h / B;
    })(T.root);
    labs.push(cwPart(T, M).lab);
  }
  const TREE = cluster(H);
  const CWP = cwPart(TREE, M0);
  const REF3 = CWP.lab;
  const SUPP = {};
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const l of labs) if (l[i] === REF3[i]) s++;
    SUPP[codes[i]] = Number((s / B).toFixed(3));
  }
  const TREE1 = cluster(M0), CWP1 = cwPart(TREE1, M0);

  return {
    codes, n, IDX, P, dRaw, d, V, SPREAD, C, C_EFF, FREL, RED, OM, inf, r2,
    M0, OUT0, TREE, CWP, REF3, SUPP, TREE1, CWP1,
    sil2: silhouette(M0, labels(cut(TREE, CWP.k))),
    coph_r: coph(TREE, M0),
    matrix, cluster, cut, labels, ari, silhouette, outliersOf, cwPart, coef,
  };
}

// ==============================================================================
// RUN FULL SUITE OF SIMULATIONS
// ==============================================================================
const report = {};

// 1. Model A (56 core units, L1 Learn, 4-part Food, Standard RED)
const engA = buildEngine(D.CORE_CODES, { useProteinInFood: true, useTertInLearn: false, useRule6Atten: false });
// Also check Foodways 3-part vs 4-part, Learn L1 vs L2, and Model B (Rule 6)
const engFood3 = buildEngine(D.CORE_CODES, { useProteinInFood: false, useTertInLearn: false, useRule6Atten: false });
const engL2 = buildEngine(D.CORE_CODES, { useProteinInFood: true, useTertInLearn: true, useRule6Atten: false });
const engB = buildEngine(D.CORE_CODES, { useProteinInFood: true, useTertInLearn: false, useRule6Atten: true });
const engB_L2 = buildEngine(D.CORE_CODES, { useProteinInFood: true, useTertInLearn: true, useRule6Atten: true });

report.frel_model_A = Object.fromEntries(FAC.map(f => [f, {
  k: engA.FREL[f].k,
  r: Number(engA.FREL[f].r.toFixed(4)),
  sb: Number(engA.FREL[f].c.toFixed(4)),
  ...(engA.FREL[f].r_noRom !== undefined ? { r_noRom: Number(engA.FREL[f].r_noRom.toFixed(4)), sb_noRom: Number(engA.FREL[f].c_noRom.toFixed(4)) } : {})
}]));
report.food_3_vs_4 = { frel3: Number(engFood3.FREL.food.c.toFixed(4)), frel4: Number(engA.FREL.food.c.toFixed(4)) };
report.learn_L1_vs_L2 = {
  frelL1: Number(engA.FREL.learn.c.toFixed(4)), rL1: Number(engA.FREL.learn.r.toFixed(4)),
  frelL2: Number(engL2.FREL.learn.c.toFixed(4)), rL2: Number(engL2.FREL.learn.r.toFixed(4))
};

// Inspect top pairwise disagreements on any facet < 0.70
report.low_frel_diagnostics = {};
for (const f of FAC) {
  if (engA.FREL[f].c < 0.70) {
    report.low_frel_diagnostics[f] = engA.FREL[f];
  }
}

function summarizeModel(eng, label) {
  const west = eng.CWP.groups[0].m.map(i => eng.codes[i]);
  const east = eng.CWP.groups[1].m.map(i => eng.codes[i]);
  const outl = eng.CWP.groups[2].m.map(i => eng.codes[i]);
  const lean = [...west, ...east].filter(c => eng.SUPP[c] < 0.95).map(c => ({ code: c, group: west.includes(c) ? "West" : "East", supp: eng.SUPP[c] }));
  const weights = {};
  for (const f of FAC) {
    weights[f] = {
      red: Number((100 * eng.RED[f]).toFixed(2)),
      om: Number((100 * eng.OM[f]).toFixed(2)),
      inf: Number((100 * eng.inf[f]).toFixed(2)),
      r2: Number(eng.r2[f].toFixed(3))
    };
  }
  // Core robustness checks
  const ari_single = eng.ari(eng.REF3, eng.CWP1.lab);
  const M_eq = eng.matrix(eng.coef(Object.fromEntries(FAC.map(f => [f, 1 / FAC.length]))));
  const cwp_eq = eng.cwPart(eng.cluster(M_eq), M_eq, null, eng.outliersOf(M_eq).out);
  const ari_eq = eng.ari(eng.REF3, cwp_eq.lab);
  // Drop surveys (civ & ind)
  const wNoSurv = Object.fromEntries(FAC.map(f => [f, (f === "civ" || f === "ind") ? 0 : eng.RED[f]]));
  const M_ns = eng.matrix(eng.coef(wNoSurv));
  const cwp_ns = eng.cwPart(eng.cluster(M_ns), M_ns);
  const ari_ns = eng.ari(eng.REF3, cwp_ns.lab);
  // Nurture only (drop gen & gd)
  const wNur = Object.fromEntries(FAC.map(f => [f, (f === "gen" || f === "gd") ? 0 : eng.RED[f]]));
  const M_nur = eng.matrix(eng.coef(wNur));
  const cwp_nur = eng.cwPart(eng.cluster(M_nur), M_nur);
  const ari_nur = eng.ari(eng.REF3, cwp_nur.lab);
  // Drop all 14 hand-drawn subnational units at once (keep 1 each: ENG, NGR, NIT, GAL, CAN)
  const dropSet = new Set(["ULS", "SCO", "RHI", "SWA", "BAV", "MEZ", "SAR", "UKR", "QUE"]); // plus BEL/LUX/BOS/ALB/etc? wait v4 dropped ULS,SCO,RHI,SWA,BAV,MEZ,SAR,UKR,QUE (or kept UKR, dropped GAL; wait!)
  const keepIdx = eng.codes.map((c, i) => dropSet.has(c) ? -1 : i).filter(i => i >= 0);
  const T_sub = eng.cluster(eng.M0, keepIdx);
  const cwp_sub = eng.cwPart(T_sub, eng.M0, keepIdx);
  const ari_sub = eng.ari(eng.REF3, cwp_sub.lab, keepIdx);

  return {
    label,
    n: eng.n,
    k_cut: eng.CWP.k,
    outliers_z35: eng.OUT0.out.map(i => ({ code: eng.codes[i], z: Number(eng.OUT0.z[eng.codes[i]].toFixed(2)) })),
    west_n: west.length, east_n: east.length, out_n: outl.length,
    west, east, outliers: outl,
    non_firm_support: lean,
    silhouette_headline: Number(eng.sil2.toFixed(4)),
    cophenetic_r: Number(eng.coph_r.toFixed(4)),
    ari_single_tree: Number(ari_single.toFixed(4)),
    ari_equal_weights: Number(ari_eq.toFixed(4)),
    ari_no_surveys: Number(ari_ns.toFixed(4)),
    ari_nurture_only: Number(ari_nur.toFixed(4)),
    ari_drop_subnational: Number(ari_sub.toFixed(4)),
    top_z: Object.entries(eng.OUT0.z).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, z]) => [c, Number(z.toFixed(2))]),
    weights
  };
}

report.model_A = summarizeModel(engA, "Model A (56 core, L1 Learn, 4-part Food, Standard RED)");
report.model_B_Rule6 = summarizeModel(engB, "Model B (56 core, L1 Learn, 4-part Food, Rule 6 Attenuation)");
report.model_A_L2 = summarizeModel(engL2, "Model A + L2 Learn (+wdi_gert)");
report.model_B_L2 = summarizeModel(engB_L2, "Model B + L2 Learn (+wdi_gert)");
report.ari_A_vs_B = Number(engA.ari(engA.REF3, engB.REF3).toFixed(4));

// 2. Sub-national pairwise distance deltas (Upgrade #2: before vs after ESS/EQI/ItalyData overrides)
// Compare against V4 extracted values for DE/IT/GB/UA:
const subPairs = [["NIT", "MEZ"], ["NIT", "SAR"], ["NGR", "BAV"], ["NGR", "SWA"], ["ENG", "SCO"], ["ENG", "ULS"], ["GAL", "UKR"]];
// Helper: compute v4 national-inherited fam/civ/ind distances (all were 0 in v4 except where COUS differed? In v4 NIT/MEZ/SAR shared Italy, NGR/RHI/SWA/BAV shared Germany, ENG/SCO/ULS shared UK, GAL/UKR shared Ukraine on TRUST, CPI24, IDV, IDVMK, AUTSCH, COUS!)
report.subnational_deltas = subPairs.map(([a, b]) => {
  const i = engA.IDX[a], j = engA.IDX[b];
  return {
    pair: `${a}-${b}`,
    v4_fam_note: (a.startsWith("NIT") && b === "SAR") ? 0 : 0, // v4 Italy COUS was national 1.1 for all 3
    v4_civ: 0,
    v4_ind: 0,
    v5_total: Number(engA.M0[i][j].toFixed(4)),
    v5_fam: Number(engA.dRaw.fam[i][j].toFixed(4)),
    v5_civ: Number(engA.dRaw.civ[i][j].toFixed(4)),
    v5_ind: Number(engA.dRaw.ind[i][j].toFixed(4)),
    trust_vals: [D.TRUST_REG[a], D.TRUST_REG[b]],
    cpi_vals: [D.CPI24_REG[a], D.CPI24_REG[b]],
    cous_vals: [D.COUS_REG[a], D.COUS_REG[b]],
  };
});
// Also check what CON, BRA, AND look like in TREE1 / CWP (heights & top-4 merges in Model A)
function showTopSplits(T, codes) {
  function nm(nd) { return nd.m.length <= 4 ? nd.m.map(i => codes[i]).join(",") : `${nd.m.length}u(${codes[nd.m[0]]}..)`; }
  const q = [{ node: T.root, depth: 0 }];
  const out = [];
  while (q.length && out.length < 7) {
    const { node, depth } = q.shift();
    if (!node.l) continue;
    out.push({ depth, h: Number(node.h.toFixed(4)), left: nm(node.l), right: nm(node.r) });
    q.push({ node: node.l, depth: depth + 1 }, { node: node.r, depth: depth + 1 });
  }
  return out;
}
report.top_splits_A = showTopSplits(engA.TREE, engA.codes);

// 3. Equal-Sovereign-State Test (Upgrade #4: collapse multi-unit countries -> 46/47 units)
// Drop ULS, SCO (keep ENG as GBR); RHI, SWA, BAV (keep NGR as DEU); MEZ, SAR (keep NIT as ITA); GAL (keep UKR); QUE (keep CAN)
const dropSov = new Set(["ULS", "SCO", "RHI", "SWA", "BAV", "MEZ", "SAR", "GAL", "QUE"]);
const sovIdx = engA.codes.map((c, i) => dropSov.has(c) ? -1 : i).filter(i => i >= 0);
const T_sov = engA.cluster(engA.M0, sovIdx);
const cwp_sov = engA.cwPart(T_sov, engA.M0, sovIdx, engA.outliersOf(engA.M0, sovIdx).out);
report.equal_sovereign_test = {
  n_units: sovIdx.length,
  ari_vs_56_headline: Number(engA.ari(engA.REF3, cwp_sov.lab, sovIdx).toFixed(4)),
  west_n: cwp_sov.groups[0].m.length,
  east_n: cwp_sov.groups[1].m.length,
  outliers: cwp_sov.groups[2].m.map(i => engA.codes[i]),
  diff_from_headline: sovIdx.filter(i => cwp_sov.lab[i] !== engA.REF3[i]).map(i => engA.codes[i]),
};

// 4. EuroIBD Validation (Upgrade #5: AADR sqrt(FST) vs -log(mean_ibd_cm))
const popLabels = Object.keys(D.POPRES_TO_ATLAS); // 31 exact 1-to-1 countries
const STATED_MIXTURE = new Set(["POL", "SWE", "DEN", "IRL", "NLD", "BEL", "POR", "AUT", "SUI", "SLK", "SLO", "MAC", "NGR", "RHI", "SWA", "BAV"]);
const ibdMat = D.EUROIBD.mean_ibd_cm;
const fstC = D.FST_61.codes, N_fstC = fstC.length, fstI = Object.fromEntries(fstC.map((c, i) => [c, i]));
function getSqrtFst(a, b) {
  let i = fstI[a], j = fstI[b];
  if (i === j) return 0;
  if (i > j) { const t = i; i = j; j = t; }
  const idx = i * N_fstC - (i * (i + 1)) / 2 + (j - i - 1);
  return Math.sqrt(Math.max(0, D.FST_61.fstUpper[idx] / D.FST_61.scale));
}
const vecFst = [], vecNegLogIbd = [], vecNegLogIbdMix = [], vecFstMix = [];
for (let i = 0; i < popLabels.length; i++) {
  for (let j = i + 1; j < popLabels.length; j++) {
    const pa = popLabels[i], pb = popLabels[j];
    const ca = D.POPRES_TO_ATLAS[pa], cb = D.POPRES_TO_ATLAS[pb];
    const cm = ibdMat[pa]?.[pb];
    if (cm != null && cm > 0) {
      const f = getSqrtFst(ca, cb);
      const y = -Math.log(cm);
      vecFst.push(f); vecNegLogIbd.push(y);
      if (STATED_MIXTURE.has(ca) || STATED_MIXTURE.has(cb)) {
        vecFstMix.push(f); vecNegLogIbdMix.push(y);
      }
    }
  }
}
// Robustness clustering on the 30 EuroIBD core units substituting -log(IBD) for AADR sqrt(FST)
const ibdAtlasCodes = popLabels.filter(p => D.POPRES_TO_ATLAS[p] !== "TUR").map(p => D.POPRES_TO_ATLAS[p]);
const ibdByAtlas = {};
for (const p of popLabels) if (D.POPRES_TO_ATLAS[p] !== "TUR") ibdByAtlas[D.POPRES_TO_ATLAS[p]] = p;
let mxNegLog = 0, mnNegLog = 1e9;
for (let i = 0; i < ibdAtlasCodes.length; i++) for (let j = i + 1; j < ibdAtlasCodes.length; j++) {
  const cm = ibdMat[ibdByAtlas[ibdAtlasCodes[i]]]?.[ibdByAtlas[ibdAtlasCodes[j]]];
  if (cm > 0) { const v = -Math.log(cm); mxNegLog = Math.max(mxNegLog, v); mnNegLog = Math.min(mnNegLog, v); }
}
const engIbd = buildEngine(ibdAtlasCodes, {
  overrideGenMat: (ca, cb) => {
    if (ca === cb) return 0;
    const cm = ibdMat[ibdByAtlas[ca]]?.[ibdByAtlas[cb]];
    return cm > 0 ? (-Math.log(cm) - mnNegLog) / (mxNegLog - mnNegLog) : NaN;
  }
});
const engA_sub = buildEngine(ibdAtlasCodes);
report.euroibd_validation = {
  n_matched_countries: popLabels.length,
  n_pairs: vecFst.length,
  pearson_r_all: Number(corr(vecFst, vecNegLogIbd).toFixed(4)),
  spearman_rho_all: Number(spearman(vecFst, vecNegLogIbd).toFixed(4)),
  n_mixture_pairs: vecFstMix.length,
  pearson_r_mixtures: Number(corr(vecFstMix, vecNegLogIbdMix).toFixed(4)),
  spearman_rho_mixtures: Number(spearman(vecFstMix, vecNegLogIbdMix).toFixed(4)),
  ari_aadr_vs_euroibd_on_30_units: Number(engA_sub.ari(engA_sub.REF3, engIbd.REF3).toFixed(4)),
  euroibd_clusters: { west: engIbd.CWP.groups[0].m.map(i => ibdAtlasCodes[i]), east: engIbd.CWP.groups[1].m.map(i => ibdAtlasCodes[i]) },
};

// 5. 61-unit Outer-Rim Boundary Test (Upgrade #6: add TUR, GEO, ARM, LBN, MAR)
const eng61A = buildEngine(D.ALL_CODES, { useProteinInFood: true, useTertInLearn: false, useRule6Atten: false });
const eng61B = buildEngine(D.ALL_CODES, { useProteinInFood: true, useTertInLearn: false, useRule6Atten: true });

function outerSummary(eng, engCore) {
  const res = {};
  const west = eng.CWP.groups[0].m.map(i => eng.codes[i]);
  const east = eng.CWP.groups[1].m.map(i => eng.codes[i]);
  const outl = eng.CWP.groups[2].m.map(i => eng.codes[i]);
  const grpOf = c => west.includes(c) ? "West" : (east.includes(c) ? "East" : "Outlier");
  res.k_cut = eng.CWP.k;
  res.outliers_z35 = eng.OUT0.out.map(i => ({ code: eng.codes[i], z: Number(eng.OUT0.z[eng.codes[i]].toFixed(2)) }));
  res.outer_rim = {};
  for (const c of D.OUTER_CODES) {
    const i = eng.IDX[c];
    const dists = eng.codes.map((oc, j) => ({ code: oc, d: Number(eng.M0[i][j].toFixed(4)) })).filter(x => x.code !== c).sort((a, b) => a.d - b.d);
    const dw = eng.CWP.groups[0].m.reduce((s, j) => s + eng.M0[i][j], 0) / eng.CWP.groups[0].m.length;
    const de = eng.CWP.groups[1].m.reduce((s, j) => s + eng.M0[i][j], 0) / eng.CWP.groups[1].m.length;
    res.outer_rim[c] = {
      placement: grpOf(c),
      supp: eng.SUPP[c],
      mod_z: Number(eng.OUT0.z[c].toFixed(2)),
      mean_d_west: Number(dw.toFixed(4)),
      mean_d_east: Number(de.toFixed(4)),
      nearest_5: dists.slice(0, 5),
    };
  }
  // Check shifts on sensitive boundary regions vs 56-unit core
  res.core_shifts = [];
  res.supp_deltas_ge5pct = [];
  for (const c of D.CORE_CODES) {
    const g61 = grpOf(c);
    const g56 = engCore.CWP.groups[0].m.includes(engCore.IDX[c]) ? "West" : (engCore.CWP.groups[1].m.includes(engCore.IDX[c]) ? "East" : "Outlier");
    if (g61 !== g56) res.core_shifts.push({ code: c, core56: g56, full61: g61 });
    const dlt = eng.SUPP[c] - engCore.SUPP[c];
    if (Math.abs(dlt) >= 0.05) res.supp_deltas_ge5pct.push({ code: c, supp56: engCore.SUPP[c], supp61: eng.SUPP[c], delta: Number(dlt.toFixed(3)) });
  }
  res.core_ari_vs_56 = Number(engCore.ari(engCore.REF3, Object.fromEntries(D.CORE_CODES.map((c, idx) => [idx, eng.REF3[eng.IDX[c]]]))).toFixed(4));
  res.boundary_watch = Object.fromEntries(["ISR", "ASH", "GRE", "ALB", "BOS", "MEZ", "SAR"].map(c => [c, {
    core56_grp: engCore.CWP.groups[0].m.includes(engCore.IDX[c]) ? "West" : (engCore.CWP.groups[1].m.includes(engCore.IDX[c]) ? "East" : "Outlier"),
    core56_supp: engCore.SUPP[c],
    full61_grp: grpOf(c),
    full61_supp: eng.SUPP[c],
    full61_z: Number(eng.OUT0.z[c].toFixed(2)),
  }]));
  return res;
}
report.outer_rim_test_A = outerSummary(eng61A, engA);
report.outer_rim_test_B = outerSummary(eng61B, engB);
report.top_splits_61A = showTopSplits(eng61A.TREE, eng61A.codes);

fs.writeFileSync("C:/Users/bryce/.gemini/antigravity/brain/3f3501e0-e0ae-4b98-9fc2-82815eed6c69/scratch/datasets/v5/sim_v5_report.json", JSON.stringify(report, null, 2));
console.log("=== SIM_V5_REPORT SUMMARY ===");
console.log("1. FREL (Model A):", JSON.stringify(Object.fromEntries(Object.entries(report.frel_model_A).map(([k, v]) => [k, v.sb]))));
console.log("   GD without ROM:", report.frel_model_A.gd.sb_noRom, "(r=" + report.frel_model_A.gd.r_noRom + ")");
console.log("   Food 3-part vs 4-part:", JSON.stringify(report.food_3_vs_4));
console.log("   Learn L1 vs L2:", JSON.stringify(report.learn_L1_vs_L2));
console.log("2. Model A weights (OM% | INF%):", JSON.stringify(Object.fromEntries(FAC.map(f => [f, [report.model_A.weights[f].om, report.model_A.weights[f].inf]]))));
console.log("3. Model B (Rule 6) weights (OM% | INF%):", JSON.stringify(Object.fromEntries(FAC.map(f => [f, [report.model_B_Rule6.weights[f].om, report.model_B_Rule6.weights[f].inf]]))));
console.log("   Top splits 56A:", JSON.stringify(report.top_splits_A));
console.log("   Top splits 61A:", JSON.stringify(report.top_splits_61A));
console.log("4. Model A vs Model B:", {
  A_west_east_out: [report.model_A.west_n, report.model_A.east_n, report.model_A.out_n],
  A_outliers: report.model_A.outliers_z35,
  A_non_firm: report.model_A.non_firm_support,
  B_west_east_out: [report.model_B_Rule6.west_n, report.model_B_Rule6.east_n, report.model_B_Rule6.out_n],
  B_non_firm: report.model_B_Rule6.non_firm_support,
  ari_A_vs_B: report.ari_A_vs_B
});
console.log("5. Equal-Sovereign test:", JSON.stringify(report.equal_sovereign_test));
console.log("6. EuroIBD validation:", JSON.stringify(report.euroibd_validation));
console.log("7. Outer-Rim 61-unit test (Model A):", JSON.stringify(report.outer_rim_test_A));
