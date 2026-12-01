import fs from "fs";
import vm from "vm";

const html = fs.readFileSync("index.html", "utf8");
const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const scriptCode = scriptMatches.map(m => m[1]).join("\n;\n");

function makeEl(id = "") {
  const el = {
    id, tagName: "DIV", _innerHTML: "", textContent: "", value: "", hidden: false, disabled: false,
    offsetWidth: 120, offsetHeight: 32, children: [],
    style: { setProperty() {}, removeProperty() {} }, dataset: {}, _attrs: {}, _listeners: {},
    classList: { _s: new Set(), add(...xs) { xs.forEach(x => this._s.add(x)); }, remove(...xs) { xs.forEach(x => this._s.delete(x)); }, toggle() {}, contains(x) { return this._s.has(x); } },
    setAttribute(k, v) { this._attrs[k] = String(v); }, getAttribute(k) { return this._attrs[k] ?? null; },
    appendChild(c) { this.children.push(c); return c; }, addEventListener() {},
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200 }; },
    closest() { return null; }, scrollIntoView() {},
  };
  Object.defineProperty(el, "innerHTML", { get() { return this._innerHTML; }, set(v) { this._innerHTML = String(v); } });
  Object.defineProperty(el, "tBodies", { get() { if (!this._tb) this._tb = [makeEl("tbody")]; return this._tb; } });
  return el;
}
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
const byId = {}; for (const id of htmlIds) byId[id] = makeEl(id);
const queue = [];
const sandbox = {
  console, Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Error, Set, Map,
  Float64Array, Int32Array, Uint8Array, isNaN, isFinite, parseFloat, parseInt, encodeURIComponent,
  window: null, location: { search: "", hash: "" }, navigator: { userAgent: "NodeVM" },
  innerWidth: 1280, innerHeight: 800, scrollX: 0, scrollY: 0, devicePixelRatio: 1, screen: { width: 1280, height: 800 },
  matchMedia: () => ({ matches: false }),
  getComputedStyle: () => ({ paddingTop: "8px", paddingRight: "0px", paddingBottom: "0px", paddingLeft: "0px" }),
  addEventListener() {}, removeEventListener() {}, ResizeObserver: class { observe() {} disconnect() {} },
  setTimeout(fn) { queue.push(fn); return queue.length; }, clearTimeout() {},
  document: {
    documentElement: makeEl("html"), body: makeEl("body"), fonts: { ready: Promise.resolve() },
    getElementById(id) { return byId[id] || (byId[id] = makeEl(id)); },
    querySelector(sel) { return sel.startsWith("#") ? sandbox.document.getElementById(sel.slice(1)) : makeEl(sel); },
    querySelectorAll() { return []; }, createElement(tag) { const e = makeEl(); e.tagName = tag.toUpperCase(); return e; },
    createElementNS(ns, tag) { const e = makeEl(); e.tagName = tag.toUpperCase(); return e; }, addEventListener() {},
  },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(scriptCode, sandbox, { filename: "index_inline.js" });
while (queue.length) queue.shift()();

// Extract full raw objects from index.html
const raw = vm.runInContext(`({
  I, R, FAC, FACETS, BIRTH, LFAM, BFAM, ARTD, HALF, TREES, SCRC,
  REL, LANG, LEGC, HOL, CAL, FOOD,
  UNIV, BOOKS, BOOKSOV, SCH1910, WDI_GERT,
  TRUST, TRUSTOV, CPI24, CPIOV,
  IDV, IDVOV, IDVMK, IDVMKOV, AUTSCH, AUTSCHOV,
  KII19, HAJ, COUS, COUSOV,
  IND,
  GEN, DUAL, EUROIBD, OUTER5, POPC, GEO,
  GEO_coords: R.map(d => [d[0], d[1], GEO && GEO[d[0]] ? GEO[d[0]] : null]),
  baseline56: {
    n: R.length,
    SIL_avg: SIL.avg,
    coph: LA.coph(TREE, M0),
    coph1: LA.coph(TREE1, M0),
    KA, KFINE, KBEST,
    OUT0: OUT0.map(k => R[k][0]),
    BOOT_exact: BOOT.exact,
    G3: G3.map((g, i) => ({ name: CWN[i], codes: g.m.map(k => R[k][0]) })),
    INF, OM: LA.OM, RED: LA.RED, W: LA.W,
    FREL: Object.fromEntries(FAC.map(f => [f, FREL[f] ? { k: FREL[f].k, parts: FREL[f].parts, c: FREL[f].c } : null])),
  }
})`, sandbox);

const DROP = new Set(["CON", "BRA", "AND"]);
const keepIdx = [];
const keepCodes = [];
raw.R.forEach((d, idx) => {
  if (!DROP.has(d[0])) {
    keepIdx.push(idx);
    keepCodes.push(d[0]);
  }
});
const oldN = raw.R.length;
const newN = keepIdx.length;
console.log(`Core units: ${oldN} -> ${newN} (dropped: ${[...DROP].join(", ")})`);

// Helper to slice upper-triangle array of length oldN*(oldN-1)/2
function sliceUpperTri(arr, keepIndices, nOld) {
  const pos = (i, j) => {
    const a = Math.min(i, j), b = Math.max(i, j);
    return a * nOld - (a * (a + 1)) / 2 + (b - a - 1);
  };
  const out = [];
  for (let a = 0; a < keepIndices.length; a++) {
    for (let b = a + 1; b < keepIndices.length; b++) {
      out.push(arr[pos(keepIndices[a], keepIndices[b])]);
    }
  }
  return out;
}

// Slice GEN
const gen53 = {
  ...raw.GEN,
  F: sliceUpperTri(raw.GEN.F, keepIdx, oldN),
  E: sliceUpperTri(raw.GEN.E, keepIdx, oldN),
  M: raw.GEN.M ? Object.fromEntries(keepCodes.map(c => [c, raw.GEN.M[c]])) : undefined,
};

// Slice DUAL
function filterObj(obj, allowedSet) {
  if (!obj || typeof obj !== "object") return obj;
  const o = {};
  for (const k of Object.keys(obj)) {
    if (allowedSet.has(k)) o[k] = obj[k];
  }
  return o;
}
const allowed58 = new Set([...keepCodes, ...raw.OUTER5.R.map(d => d[0])]);
const dual53 = {
  ...raw.DUAL,
  ASJP_U: sliceUpperTri(raw.DUAL.ASJP_U, keepIdx, oldN),
  LEGLP: filterObj(raw.DUAL.LEGLP, allowed58),
  ERA5: filterObj(raw.DUAL.ERA5, allowed58),
  CONWRP: filterObj(raw.DUAL.CONWRP, allowed58),
  SCRCLDR: filterObj(raw.DUAL.SCRCLDR, allowed58),
  ARTWD: filterObj(raw.DUAL.ARTWD, allowed58),
};

// Slice OUTER5.fst (each outer-rim unit had array of length 56 + 5 = 61)
const keepIdx61 = [...keepIdx, oldN, oldN + 1, oldN + 2, oldN + 3, oldN + 4];
const outer5_53 = {
  ...raw.OUTER5,
  fst: Object.fromEntries(
    Object.entries(raw.OUTER5.fst).map(([code, arr]) => [code, keepIdx61.map(i => arr[i])])
  ),
};

// Also extract raw lat/lon centroids from GEO for great-circle distance (km) in partial Mantel!
const centroids = {};
const geoCheck = vm.runInContext(`(function(){
  var out = {};
  function ringCenter(ring) {
    var sx=0, sy=0;
    for (var i=0;i<ring.length;i++){ sx+=ring[i][0]; sy+=ring[i][1]; }
    return [sx/ring.length, sy/ring.length];
  }
  R.forEach(function(d){
    var g = GEO && GEO[d[0]];
    if (g && Array.isArray(g)) {
      // GEO[code] is array of polygons/rings or [lon,lat]? Let's inspect
      out[d[0]] = g;
    }
  });
  return { sampleKey: Object.keys(GEO)[0], sampleValType: typeof GEO[Object.keys(GEO)[0]], sampleVal: Array.isArray(GEO[Object.keys(GEO)[0]]) ? GEO[Object.keys(GEO)[0]].slice(0,2) : GEO[Object.keys(GEO)[0]] };
})()`, sandbox);
console.log("GEO structure sample:", JSON.stringify(geoCheck).slice(0, 200));

// Check how gcKm computes centroids in index.html!
const gcSnippet = scriptCode.match(/function gcKm[\s\S]{0,600}/);
console.log("gcKm snippet:\n", gcSnippet ? gcSnippet[0] : "not found");
const ptsSnippet = scriptCode.match(/var [A-Z0-9_]*PTS[\s\S]{0,300}|centroid[\s\S]{0,300}/i);
if (ptsSnippet) console.log("centroid snippet:\n", ptsSnippet[0]);

// Extract unit coordinates via vm using LM or whatever gcKm uses
const unitCoords = vm.runInContext(`(function(){
  var out = {};
  // Find how coordinates are stored
  var hasLM = typeof LM !== "undefined";
  return {
    hasLM,
    R0: R[0],
    R_len: R[0].length,
    I_keys: Object.keys(I),
    GEO_keys_n: typeof GEO !== "undefined" ? Object.keys(GEO).length : 0,
    GEO_FRA: GEO && GEO.FRA ? (Array.isArray(GEO.FRA) ? { len: GEO.FRA.length, first: GEO.FRA[0] } : GEO.FRA) : null
  };
})()`, sandbox);
console.log("Coords inspection:", JSON.stringify(unitCoords).slice(0, 400));

const atlas53 = {
  meta: {
    source_commit: "ddd969e",
    extracted_at: new Date().toISOString(),
    dropped_ibero_america: [...DROP],
    n_core: newN,
    n_pairs: (newN * (newN - 1)) / 2,
    n_outer: raw.OUTER5.R.length,
  },
  I: raw.I,
  FAC: raw.FAC,
  FACETS: raw.FACETS,
  BIRTH: raw.BIRTH,
  LFAM: raw.LFAM,
  BFAM: raw.BFAM,
  ARTD: raw.ARTD,
  HALF: raw.HALF,
  TREES: raw.TREES,
  SCRC: raw.SCRC,
  R: keepIdx.map(i => raw.R[i]),
  REL: filterObj(raw.REL, allowed58),
  LANG: filterObj(raw.LANG, allowed58),
  LEGC: filterObj(raw.LEGC, allowed58),
  HOL: filterObj(raw.HOL, allowed58),
  CAL: filterObj(raw.CAL, allowed58),
  FOOD: filterObj(raw.FOOD, allowed58),
  UNIV: filterObj(raw.UNIV, allowed58),
  BOOKS: filterObj(raw.BOOKS, allowed58),
  BOOKSOV: filterObj(raw.BOOKSOV, allowed58),
  SCH1910: filterObj(raw.SCH1910, allowed58),
  WDI_GERT: filterObj(raw.WDI_GERT, allowed58),
  TRUST: filterObj(raw.TRUST, allowed58),
  TRUSTOV: filterObj(raw.TRUSTOV, allowed58),
  CPI24: filterObj(raw.CPI24, allowed58),
  CPIOV: filterObj(raw.CPIOV, allowed58),
  IDV: filterObj(raw.IDV, allowed58),
  IDVOV: filterObj(raw.IDVOV, allowed58),
  IDVMK: filterObj(raw.IDVMK, allowed58),
  IDVMKOV: filterObj(raw.IDVMKOV, allowed58),
  AUTSCH: filterObj(raw.AUTSCH, allowed58),
  AUTSCHOV: filterObj(raw.AUTSCHOV, allowed58),
  KII19: filterObj(raw.KII19, allowed58),
  HAJ: filterObj(raw.HAJ, allowed58),
  COUS: filterObj(raw.COUS, allowed58),
  COUSOV: filterObj(raw.COUSOV, allowed58),
  IND: raw.IND,
  GEN: gen53,
  DUAL: dual53,
  EUROIBD: raw.EUROIBD,
  OUTER5: outer5_53,
  POPC: filterObj(raw.POPC, allowed58),
  baseline56: raw.baseline56,
};

fs.writeFileSync("paper/replication/data/atlas_53.json", JSON.stringify(atlas53, null, 2));
const geoOut = {};
for (const k of ["EU", "NA", "OC", "IL"]) {
  if (raw.GEO && raw.GEO[k]) {
    geoOut[k] = {
      W: raw.GEO[k].W,
      H: raw.GEO[k].H,
      units: filterObj(raw.GEO[k].units, allowed58),
    };
  }
}
fs.writeFileSync("paper/replication/data/geo_paths.json", JSON.stringify(geoOut));
console.log("Wrote paper/replication/data/atlas_53.json and geo_paths.json cleanly!");
