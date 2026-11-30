import fs from "fs";
import vm from "vm";

const htmlPath = process.argv[2] || "atlas-taxonomy/index.html";
const html = fs.readFileSync(htmlPath, "utf8");

// Extract all inline script blocks
const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (!scriptMatches.length) {
  console.error("ERROR: No <script> found in", htmlPath);
  process.exit(1);
}
const scriptCode = scriptMatches.map(m => m[1]).join("\n;\n");

// Verify HTML IDs exist
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));

function makeEl(id = "") {
  const el = {
    id,
    tagName: "DIV",
    _innerHTML: "",
    textContent: "",
    value: "",
    hidden: false,
    disabled: false,
    offsetWidth: 120,
    offsetHeight: 32,
    children: [],
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    _attrs: {},
    _listeners: {},
    classList: {
      _s: new Set(),
      add(...xs) { xs.forEach(x => this._s.add(x)); },
      remove(...xs) { xs.forEach(x => this._s.delete(x)); },
      toggle(x, f) { if (f === undefined) { this._s.has(x) ? this._s.delete(x) : this._s.add(x); } else if (f) this._s.add(x); else this._s.delete(x); },
      contains(x) { return this._s.has(x); },
    },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return this._attrs[k] ?? null; },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); },
    querySelector(sel) {
      if (sel === ".fdtip" || sel === ".fdg" || sel === ".mview" || sel === ".tn-burger") return makeEl(sel);
      return makeEl(sel);
    },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200 }; },
    closest() { return null; },
    scrollIntoView() {},
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return this._innerHTML; },
    set(v) { this._innerHTML = String(v); },
  });
  Object.defineProperty(el, "tBodies", {
    get() {
      if (!this._tb) this._tb = [makeEl("tbody")];
      return this._tb;
    },
  });
  return el;
}

const byId = {};
for (const id of htmlIds) byId[id] = makeEl(id);

const queue = [];
const sandbox = {
  console, Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Error, Set, Map,
  Float64Array, Int32Array, Uint8Array, isNaN, isFinite, parseFloat, parseInt, encodeURIComponent,
  window: null,
  location: { search: "", hash: "" },
  navigator: { userAgent: "NodeVM" },
  innerWidth: 1280,
  innerHeight: 800,
  scrollX: 0,
  scrollY: 0,
  devicePixelRatio: 1,
  screen: { width: 1280, height: 800 },
  matchMedia: () => ({ matches: false }),
  getComputedStyle: () => ({ paddingTop: "8px", paddingRight: "0px", paddingBottom: "0px", paddingLeft: "0px" }),
  addEventListener() {},
  removeEventListener() {},
  ResizeObserver: class { observe() {} disconnect() {} },
  setTimeout(fn) { queue.push(fn); return queue.length; },
  clearTimeout() {},
  document: {
    documentElement: makeEl("html"),
    body: makeEl("body"),
    fonts: { ready: Promise.resolve() },
    getElementById(id) {
      if (!byId[id]) byId[id] = makeEl(id);
      return byId[id];
    },
    querySelector(sel) {
      if (sel === ".catnav") return byId._catnav || (byId._catnav = makeEl(".catnav"));
      if (sel.startsWith("#")) return sandbox.document.getElementById(sel.slice(1));
      return makeEl(sel);
    },
    querySelectorAll() { return []; },
    createElement(tag) { const e = makeEl(); e.tagName = tag.toUpperCase(); return e; },
    createElementNS(ns, tag) { const e = makeEl(); e.tagName = tag.toUpperCase(); return e; },
    addEventListener() {},
  },
};
sandbox.window = sandbox;

vm.createContext(sandbox);
try {
  vm.runInContext(scriptCode, sandbox, { filename: "index_inline.js" });
} catch (err) {
  console.error("FATAL SCRIPT ERROR:", err);
  process.exit(1);
}

// Drain setTimeout queue synchronously (drawCitizenship + runStability batches)
let ticks = 0;
while (queue.length && ticks < 2000) {
  const fn = queue.shift();
  try {
    fn();
  } catch (err) {
    console.error("FATAL TIMER CALLBACK ERROR at tick", ticks, err);
    process.exit(1);
  }
  ticks++;
}

// Evaluate results & run assertions
const probe = vm.runInContext(`({
  nUnits: R.length,
  nPairs: LA.P.length,
  codes: R.map(d => d[0]),
  KA, KFINE, KBEST,
  SILK,
  SIL_avg: Number(SIL.avg.toFixed(4)),
  coph: Number(LA.coph(TREE, M0).toFixed(4)),
  coph1: Number(LA.coph(TREE1, M0).toFixed(4)),
  mergeHeights: {
    ka_lo: Number(TREE.merges[R.length - KA - 1].h.toFixed(4)),
    ka_hi: Number(TREE.merges[R.length - KA].h.toFixed(4)),
    kfine_lo: Number(TREE.merges[R.length - KFINE - 1].h.toFixed(4)),
    kfine_hi: Number(TREE.merges[R.length - KFINE].h.toFixed(4)),
  },
  BOOT_B: BOOT.B,
  BOOT_exact: BOOT.exact,
  STAB_T: STAB.T,
  STAB_ok: STAB.ok,
  STAB_J3: Array.from(STAB.J3).map(x => Number(x.toFixed(3))),
  BTIP: Math.round(100 * BTIP),
  OUT0: OUT0.map(k => R[k][0]),
  zScores: OUT0.map(k => [R[k][0], Number(outliersOf(M0, R.map((_, i) => i)).z[k].toFixed(2))]),
  topZ5: R.map((d, k) => [d[0], Number(outliersOf(M0, R.map((_, i) => i)).z[k].toFixed(2))]).sort((a, b) => b[1] - a[1]).slice(0, 8),
  CWN,
  G3: G3.map((g, gi) => ({
    name: CWN[gi],
    n: g.m.length,
    codes: g.m.map(k => R[k][0]),
  })),
  subgroups: Object.keys(CW).map(k => ({
    key: k,
    cw: CW[k][0],
    sub: CW[k][1],
    n: R.filter(d => CWU[d[0]] === k).length,
    stab: Number(subStab(k).toFixed(2)),
    codes: R.filter(d => CWU[d[0]] === k).map(d => d[0]),
  })),
  suppSummary: (function () {
    const idx = R.map((_, k) => k).filter(k => CWP.lab[k] < 2);
    const firm = idx.filter(k => SUPP[k] >= 0.95).map(k => [R[k][0], Math.round(100 * SUPP[k])]);
    const lean = idx.filter(k => SUPP[k] >= 0.5 && SUPP[k] < 0.95).sort((a, b) => SUPP[a] - SUPP[b]).map(k => [R[k][0], Math.round(100 * SUPP[k])]);
    const un = idx.filter(k => SUPP[k] < 0.5).map(k => [R[k][0], Math.round(100 * SUPP[k])]);
    return { firm_n: firm.length, lean, un };
  })(),
  FREL: Object.fromEntries(FAC.map(f => [f, FREL[f] ? { k: FREL[f].k, parts: FREL[f].parts, c: Number(FREL[f].c.toFixed(4)) } : null])),
  facetsStats: FAC.map(f => ({
    id: f,
    head: fById(f).head,
    W: Number((100 * LA.W[f]).toFixed(2)),
    OM: Number((100 * LA.OM[f]).toFixed(2)),
    INF: Number((100 * INF[f]).toFixed(2)),
    INFEQ: Number((100 * INFEQ[f]).toFixed(2)),
    PRED: Number(PRED[f].toFixed(3)),
    maxPartner: (function () {
      const pt = FAC.filter(g => g !== f).sort((a, b) => LA.C[f][b] - LA.C[f][a])[0];
      return [pt, Number(LA.C[f][pt].toFixed(3))];
    })(),
  })),
  effN: Number(effN().toFixed(2)),
  pairsGe05: (function () {
    const out = [];
    FAC.forEach((f, a) => FAC.forEach((g, b) => {
      if (b > a && LA.C[f][g] >= 0.5) out.push([f, g, Number(LA.C[f][g].toFixed(3))]);
    }));
    return out.sort((x, y) => y[2] - x[2]);
  })(),
  GEN_info: {
    nDirect: GEN.nDirect, nInd: GEN.nInd, snps: GEN.snps,
    relFst: GEN.relFst, relSqrt: GEN.relSqrt, medSE: GEN.medSE,
    mxSqrt: Number(GENM.mx.toFixed(4)), mxFst1e3: Number((GENM.mx * GENM.mx * 1000).toFixed(1)),
  },
  aloneARIs: FAC.map(f => {
    const a = aloneMatrix(f), cp = cwPart(LA.cluster(a.M, a.idx), a.M, a.idx);
    return [f, Number(LA.ari(REF3, cp.lab, a.idx).toFixed(3))];
  }).sort((a, b) => b[1] - a[1]),
  HOLD: (HOLD || []).map(x => ({ f: x.f, p1: x.p1, p2: x.p2, pass: x.p1 < 0.05 && x.p2 < 0.05 })),
  ROB: ROB.map(r => ({ t: r.t, res: r.res.replace(/<[^>]+>/g, ""), ok: r.ok, tag: r.tag })),
})`, sandbox);

// Inspect rendered key elements
const checkIds = ["corrtbl", "mathlive", "wtlive", "redflags", "redsum", "corrob", "robtbl", "stablive", "supplive", "alonelive", "relTable", "outerRimTable", "outerRimLive", "euroibdNote", "foodviz", "cittbl", "citlive", "dendro", "cwcards"];
const domIssues = [];
for (const id of checkIds) {
  const val = byId[id] ? byId[id].innerHTML : "";
  if (!val || val.includes("Recomputing in your browser") || val.includes("Recomputing outer-rim") || val.includes("Recomputing EuroIBD")) {
    domIssues.push(`NOT_POPULATED:${id}`);
  }
  if (/\bNaN\b/.test(val)) domIssues.push(`CONTAINS_NaN:${id}`);
  if (/\bundefined\b/.test(val)) domIssues.push(`CONTAINS_undefined:${id}`);
}
if (/untested/.test(byId.relTable?.innerHTML || "")) {
  domIssues.push("relTable still marks a scored facet untested!");
}
const scriptNoComments = scriptCode.replace(/\/\*[\s\S]*?\*\//g, "");
const ibaInScript = [...scriptNoComments.matchAll(/\bIBA\b/g)].length;

const outReport = {
  ticks,
  domIssues,
  ibaInScript,
  rendered: {
    euroibdNote: byId.euroibdNote?.innerHTML,
    outerRimTable: byId.outerRimTable?.innerHTML,
    outerRimLive: byId.outerRimLive?.innerHTML,
    stablive: byId.stablive?.innerHTML,
    supplive: byId.supplive?.innerHTML,
    alonelive: byId.alonelive?.innerHTML,
    citlive: byId.citlive?.innerHTML,
    redsum: byId.redsum?.innerHTML,
    mathlive: byId.mathlive?.innerHTML,
    relTable: byId.relTable?.innerHTML,
  },
  probe,
};

const reportPath = "C:/Users/bryce/.gemini/antigravity/brain/3f3501e0-e0ae-4b98-9fc2-82815eed6c69/scratch/datasets/v5/live_verify_report.json";
fs.writeFileSync(reportPath, JSON.stringify(outReport, null, 2));
console.log("Ticks drained:", ticks);
console.log("DOM issues:", domIssues);
console.log("IBA occurrences in <script>:", ibaInScript);
console.log("nUnits:", probe.nUnits, "nPairs:", probe.nPairs, "KA:", probe.KA, "KFINE:", probe.KFINE, "KBEST:", probe.KBEST);
console.log("Group sizes:", probe.G3.map(g => `${g.name}: ${g.n}`));
console.log("Outliers:", probe.zScores);
console.log("BOOT exact:", probe.BOOT_exact, "/", probe.BOOT_B, "Unresolved:", probe.suppSummary.un.length, "Leaning:", probe.suppSummary.lean);
console.log("SIL avg:", probe.SIL_avg, "coph:", probe.coph, "BTIP%:", probe.BTIP);
console.log("effN:", probe.effN, "Predicted HOLD passing:", probe.HOLD.filter(x => x.pass).length, "/", probe.HOLD.length, "Failing:", probe.HOLD.filter(x => !x.pass));
console.log("\nFREL:");
for (const f of Object.keys(probe.FREL)) console.log(" ", f, probe.FREL[f]?.c, "-", probe.FREL[f]?.parts);
console.log("\nFacets Influence (INF) & W & PRED:");
for (const f of [...probe.facetsStats].sort((a, b) => b.INF - a.INF)) {
  console.log(`  ${f.id.padEnd(6)} W=${String(f.W).padStart(5)}% OM=${String(f.OM).padStart(5)}% INF=${String(f.INF).padStart(5)}% INFEQ=${String(f.INFEQ).padStart(5)}% PRED=${f.PRED} max=${f.maxPartner[0]}(${f.maxPartner[1]})`);
}
console.log("\nROB rows:");
for (const r of probe.ROB) console.log(`  [${r.tag || (r.ok === true ? "holds" : r.ok === false ? "breaks" : "partly")}] ${r.t}: ${r.res}`);
console.log("\nRendered outerRimLive:", byId.outerRimLive?.innerHTML);
console.log("Rendered euroibdNote:", byId.euroibdNote?.innerHTML);
console.log("Rendered citlive:", byId.citlive?.innerHTML);
