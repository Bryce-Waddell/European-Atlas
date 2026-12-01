import fs from "fs";
import zlib from "zlib";

// =========================================================================
// Zero-dependency XLSX parser (reads ZIP Central Directory + XML)
// =========================================================================
function readZipEntries(buf) {
  // Locate End of Central Directory (0x06054b50)
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Invalid ZIP/XLSX: missing EOCD");
  const cdCount = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let n = 0; n < cdCount; n++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error("Bad CD header");
    const comp = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const lfhOff = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;
    const lNameLen = buf.readUInt16LE(lfhOff + 26);
    const lExtraLen = buf.readUInt16LE(lfhOff + 28);
    const dataStart = lfhOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    out[name] = comp === 0 ? raw : (comp === 8 ? zlib.inflateRawSync(raw) : raw);
  }
  return out;
}

function decodeXml(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export function parseWwfXlsx(xlsxPath = "paper/replication/data/Udvardy (WWF) Biome Classifications.xlsx") {
  const entries = readZipEntries(fs.readFileSync(xlsxPath));
  const ssXml = entries["xl/sharedStrings.xml"].toString("utf8");
  const ss = [...ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m =>
    decodeXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => t[1]).join(""))
  );
  const shXml = entries["xl/worksheets/sheet1.xml"].toString("utf8");
  const rows = [];
  for (const rm of shXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cm[1], body = cm[2];
      const t = (attrs.match(/t="([^"]+)"/) || [])[1];
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      cells.push(t === "s" ? ss[Number(v)] : (v ?? ""));
    }
    if (cells.length >= 4) rows.push(cells.slice(0, 4));
  }
  const header = rows[0];
  const records = rows.slice(1).map(([realm, biome, ecoregion, country]) => ({ realm, biome, ecoregion, country }));
  return { header, records };
}

// =========================================================================
// Map 53 core + 5 outer-rim units to WWF ecoregions from the table
// =========================================================================
const COUNTRY_MAP = {
  ISL: "Iceland", NOR: "Norway", SWE: "Sweden", FIN: "Finland", DEN: "Denmark",
  EST: "Estonia", LAT: "Latvia", LIT: "Lithuania", RUS: "Russian Federation", BLR: "Belarus",
  POL: "Poland", IRL: "Ireland", NLD: "Netherlands", BEL: "Belgium", LUX: "Luxembourg",
  FRA: "France", SUI: "Switzerland", AUT: "Austria", BOH: "Czech Republic", SLK: "Slovakia",
  HUN: "Hungary", ROM: "Romania", MOL: "Moldova", UKR: "Ukraine", POR: "Portugal",
  ESP: "Spain", SLO: "Slovenia", CRO: "Croatia", BOS: "Bosnia and Herzegovina",
  SRB: "Serbia", MNE: "Montenegro", ALB: "Albania", MAC: "North Macedonia",
  BUL: "Bulgaria", GRE: "Greece", ISR: "Israel",
  USA: "United States", CAN: "Canada", AUS: "Australia", NZL: "New Zealand",
  TUR: "Turkey", GEO: "Georgia", ARM: "Armenia", LBN: "Lebanon", MAR: "Morocco",
};

// Sub-national ecoregion filters (strict subsets of their parent state's rows in the WWF table)
const SUBNAT_ECOS = {
  ENG: { parent: "United Kingdom", ecos: ["Celtic broadleaf forests", "English Lowlands beech forests"] },
  SCO: { parent: "United Kingdom", ecos: ["Caledon conifer forests", "Celtic broadleaf forests", "North Atlantic moist mixed forests"] },
  ULS: { parent: "United Kingdom", ecos: ["Celtic broadleaf forests", "North Atlantic moist mixed forests"] },
  NGR: { parent: "Germany", ecos: ["Atlantic mixed forests", "Baltic mixed forests", "Central European mixed forests"] },
  RHI: { parent: "Germany", ecos: ["Atlantic mixed forests", "Western European broadleaf forests"] },
  SWA: { parent: "Germany", ecos: ["Western European broadleaf forests", "Alps conifer and mixed forests"] },
  BAV: { parent: "Germany", ecos: ["Western European broadleaf forests", "Alps conifer and mixed forests"] },
  NIT: { parent: "Italy", ecos: ["Po Basin mixed forests", "Alps conifer and mixed forests", "Apennine deciduous montane forests", "Dinaric Mountains mixed forests", "Northeastern Spain and Southern France Mediterranean forests"] },
  MEZ: { parent: "Italy", ecos: ["Italian sclerophyllous and semi-deciduous forests", "South Apennine mixed montane forests", "Tyrrhenian–Adriatic sclerophyllous and mixed forests", "Apennine deciduous montane forests"] },
  SAR: { parent: "Italy", ecos: ["Tyrrhenian–Adriatic sclerophyllous and mixed forests"] },
  GAL: { parent: "Ukraine", ecos: ["Central European mixed forests", "Carpathian montane conifer forests", "East European forest steppe"] },
  QUE: { parent: "Canada", ecos: ["Eastern Canadian forests", "Eastern Canadian Shield taiga", "Eastern forest-boreal transition", "Eastern Great Lakes lowland forests", "Gulf of St. Lawrence lowland forests", "New England-Acadian forests", "Southern Hudson Bay taiga", "Torngat Mountain tundra"] },
  // Ashkenazi historical core in Europe (Central European + Sarmatic + Western European broadleaf)
  ASH: { parent: null, manual: [
    { realm: "Palearctic", biome: "Temperate broadleaf and mixed forests", ecoregion: "Central European mixed forests" },
    { realm: "Palearctic", biome: "Temperate broadleaf and mixed forests", ecoregion: "Western European broadleaf forests" },
    { realm: "Palearctic", biome: "Temperate broadleaf and mixed forests", ecoregion: "Sarmatic mixed forests" },
  ] },
};

// Biome family grouping (matches atlas BFAM logic)
function biomeFamily(b) {
  if (/Temperate broadleaf|Temperate coniferous/i.test(b)) return "TemperateForest";
  if (/Boreal|Tundra/i.test(b)) return "BorealCold";
  if (/Mediterranean|Temperate grasslands|Deserts|Montane/i.test(b)) return "DrySteppeMed";
  return "TropicalOther";
}

export function buildWwfUnitProfiles(codes, records) {
  const byCountry = {};
  for (const r of records) (byCountry[r.country] ||= []).push(r);
  const profiles = {};
  for (const code of codes) {
    if (SUBNAT_ECOS[code]) {
      const spec = SUBNAT_ECOS[code];
      if (spec.manual) {
        profiles[code] = spec.manual;
      } else {
        const parentRows = byCountry[spec.parent] || [];
        const matched = parentRows.filter(r => spec.ecos.includes(r.ecoregion));
        profiles[code] = matched.length ? matched : parentRows;
      }
    } else {
      const ctry = COUNTRY_MAP[code];
      profiles[code] = byCountry[ctry] || [];
    }
  }
  return profiles;
}

// Hierarchical Tree EMD on Realm (h=0.75) -> BiomeFamily (h=0.50) -> Biome (h=0.35) -> Ecoregion (h=0.00)
// Weights each listed ecoregion equally within a unit (p_i(e) = 1 / |E_i|)
export function wwfTreeEmd(listA, listB) {
  if (!listA.length || !listB.length) return NaN;
  const agg = (list) => {
    const w = 1 / list.length;
    const realm = {}, bfam = {}, biome = {}, eco = {};
    for (const r of list) {
      const rk = r.realm;
      const fk = `${rk}|${biomeFamily(r.biome)}`;
      const bk = `${fk}|${r.biome}`;
      const ek = `${bk}|${r.ecoregion}`;
      realm[rk] = (realm[rk] || 0) + w;
      bfam[fk] = (bfam[fk] || 0) + w;
      biome[bk] = (biome[bk] || 0) + w;
      eco[ek] = (eco[ek] || 0) + w;
    }
    return { realm, bfam, biome, eco };
  };
  const A = agg(listA), B = agg(listB);
  const l1 = (m1, m2) => {
    const keys = new Set([...Object.keys(m1), ...Object.keys(m2)]);
    let s = 0;
    for (const k of keys) s += Math.abs((m1[k] || 0) - (m2[k] || 0));
    return 0.5 * s;
  };
  // Heights: root=1.00, realm=0.75, bfam=0.50, biome=0.35, eco=0.00
  // Edge weights: (1-0.75)=0.25, (0.75-0.50)=0.25, (0.50-0.35)=0.15, (0.35-0.00)=0.35 -> sum = 1.00
  return 0.25 * l1(A.realm, B.realm) + 0.25 * l1(A.bfam, B.bfam) + 0.15 * l1(A.biome, B.biome) + 0.35 * l1(A.eco, B.eco);
}

// Biome-only hierarchical EMD (Realm 0.25 + BiomeFamily 0.375 + Biome 0.375 — ignores raw ecoregion names)
export function wwfBiomeEmd(listA, listB) {
  if (!listA.length || !listB.length) return NaN;
  const agg = (list) => {
    // Deduplicate to distinct (realm, biome) pairs to reduce raw ecoregion-count bias for huge states
    const uniq = new Map();
    for (const r of list) uniq.set(`${r.realm}|${r.biome}`, r);
    const arr = [...uniq.values()];
    const w = 1 / arr.length;
    const realm = {}, bfam = {}, biome = {};
    for (const r of arr) {
      const rk = r.realm;
      const fk = `${rk}|${biomeFamily(r.biome)}`;
      const bk = `${fk}|${r.biome}`;
      realm[rk] = (realm[rk] || 0) + w;
      bfam[fk] = (bfam[fk] || 0) + w;
      biome[bk] = (biome[bk] || 0) + w;
    }
    return { realm, bfam, biome };
  };
  const A = agg(listA), B = agg(listB);
  const l1 = (m1, m2) => {
    const keys = new Set([...Object.keys(m1), ...Object.keys(m2)]);
    let s = 0;
    for (const k of keys) s += Math.abs((m1[k] || 0) - (m2[k] || 0));
    return 0.5 * s;
  };
  return 0.25 * l1(A.realm, B.realm) + 0.375 * l1(A.bfam, B.bfam) + 0.375 * l1(A.biome, B.biome);
}

// Flat Ecoregion Jaccard distance
export function wwfEcoJaccard(listA, listB) {
  const sA = new Set(listA.map(r => `${r.realm}|${r.ecoregion}`));
  const sB = new Set(listB.map(r => `${r.realm}|${r.ecoregion}`));
  let inter = 0;
  for (const x of sA) if (sB.has(x)) inter++;
  const uni = sA.size + sB.size - inter;
  return uni ? 1 - inter / uni : NaN;
}

// Run standalone audit when executed directly
if (process.argv[1] && process.argv[1].endsWith("08_audit_wwf_gd.mjs")) {
  const { header, records } = parseWwfXlsx();
  const A = JSON.parse(fs.readFileSync("paper/replication/data/atlas_53.json", "utf8"));
  const codes = A.R.map(r => r[0]);
  const N = codes.length;
  const profiles = buildWwfUnitProfiles(codes, records);

  console.log(`Parsed WWF XLSX: ${records.length} rows, header = [${header.join(", ")}]`);
  const missing = codes.filter(c => !profiles[c] || profiles[c].length === 0);
  console.log(`53-unit coverage: ${N - missing.length}/${N} (missing: ${missing.join(", ") || "none"})`);

  // Check ecoregion count extremes (country-size presence bias)
  const counts = codes.map(c => ({ c, nEco: profiles[c].length, nBio: new Set(profiles[c].map(r => r.biome)).size }))
    .sort((a, b) => b.nEco - a.nEco);
  console.log("\nTop 10 units by WWF ecoregion count (country-size presence effect):");
  counts.slice(0, 10).forEach(x => console.log(`  ${x.c}: ${x.nEco} ecoregions across ${x.nBio} biomes`));
  console.log("Bottom 6 units by WWF ecoregion count:");
  counts.slice(-6).forEach(x => console.log(`  ${x.c}: ${x.nEco} ecoregions across ${x.nBio} biomes`));

  // Build distance vectors (1,378 pairs) for: current gd, ERA5, flat Jaccard, WWF Tree EMD, WWF Biome EMD, ln(1+km)
  function pearson(x, y) {
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) { sx += x[i]; sy += y[i]; n++; }
    const mx = sx / n, my = sy / n;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) {
      const a = x[i] - mx, b = y[i] - my;
      num += a * b; dx += a * a; dy += b * b;
    }
    return num / Math.sqrt(dx * dy);
  }
  function gcKm(c1, c2) {
    const r = Math.PI / 180, x = A.POPC[c1], y = A.POPC[c2];
    const h = Math.sin((y[0] - x[0]) * r / 2) ** 2 + Math.cos(x[0] * r) * Math.cos(y[0] * r) * Math.sin((y[1] - x[1]) * r / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  // Standardize ERA5
  const e5m = [0, 1, 2, 3].map(k => codes.reduce((s, c) => s + A.DUAL.ERA5[c][k], 0) / N);
  const e5s = [0, 1, 2, 3].map(k => Math.sqrt(codes.reduce((s, c) => s + (A.DUAL.ERA5[c][k] - e5m[k]) ** 2, 0) / N));
  const e5z = Object.fromEntries(codes.map(c => [c, [0, 1, 2, 3].map(k => (A.DUAL.ERA5[c][k] - e5m[k]) / e5s[k])]));
  const maxE5 = (() => {
    let mx = 0;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      let s = 0; for (let k = 0; k < 4; k++) s += (e5z[codes[i]][k] - e5z[codes[j]][k]) ** 2;
      mx = Math.max(mx, Math.sqrt(s));
    }
    return mx;
  })();

  const dCur = [], dEra5 = [], dFlat = [], dTree = [], dBio = [], dGeo = [], dGen = [], dSizeDiff = [];
  const maxGen = Math.max(...A.GEN.F.map(v => Math.sqrt(Math.max(0, v))));
  let idx = 0;
  for (let i = 0; i < N; i++) {
    const ci = codes[i], gi = A.R[i][A.I.gd].split("|");
    for (let j = i + 1; j < N; j++) {
      const cj = codes[j], gj = A.R[j][A.I.gd].split("|");
      const db = gi[0] === gj[0] ? 0 : (A.BFAM[gi[0]] === A.BFAM[gj[0]] ? 0.5 : 1);
      dCur.push(0.75 * db + 0.25 * (gi[1] === gj[1] ? 0 : 1));
      let s = 0; for (let k = 0; k < 4; k++) s += (e5z[ci][k] - e5z[cj][k]) ** 2;
      dEra5.push(Math.sqrt(s) / maxE5);
      dFlat.push(wwfEcoJaccard(profiles[ci], profiles[cj]));
      dTree.push(wwfTreeEmd(profiles[ci], profiles[cj]));
      dBio.push(wwfBiomeEmd(profiles[ci], profiles[cj]));
      dGeo.push(Math.log(1 + gcKm(ci, cj)));
      dGen.push(Math.sqrt(Math.max(0, A.GEN.F[idx])) / maxGen);
      dSizeDiff.push(Math.abs(Math.log(1 + profiles[ci].length) - Math.log(1 + profiles[cj].length)));
      idx++;
    }
  }

  console.log("\n=== Head-to-Head Audit of Geographic Descent Metrics (53 Units, 1,378 Pairs) ===");
  const specs = [
    ["Current dominant biome+realm (5 bins)", dCur],
    ["WWF Flat Ecoregion Jaccard", dFlat],
    ["WWF Hierarchical Tree EMD (Realm->Biome->Eco)", dTree],
    ["WWF Multi-Biome EMD (Realm->Family->Biome)", dBio],
    ["Continuous ERA5 1991-2020 Climate (4 vars)", dEra5],
  ];
  for (const [name, vec] of specs) {
    const mean = vec.reduce((a, b) => a + b, 0) / vec.length;
    const sd = Math.sqrt(vec.reduce((a, b) => a + (b - mean) ** 2, 0) / vec.length);
    const pctZero = 100 * vec.filter(v => v === 0).length / vec.length;
    const pctOne = 100 * vec.filter(v => v >= 0.9999).length / vec.length;
    const rEra = pearson(vec, dEra5);
    const sbEra = (2 * rEra) / (1 + rEra);
    const rGeo = pearson(vec, dGeo);
    const rGen = pearson(vec, dGen);
    const rSize = pearson(vec, dSizeDiff);
    console.log(`${name.padEnd(47)} | mean=${mean.toFixed(3)} sd=${sd.toFixed(3)} %0=${pctZero.toFixed(1).padStart(4)}% %1=${pctOne.toFixed(1).padStart(4)}% | r_ERA5=${rEra.toFixed(3)} (SB=${sbEra.toFixed(3)}) | r_lnKm=${rGeo.toFixed(3)} r_Gen=${rGen.toFixed(3)} | r_size=${rSize.toFixed(3)}`);
  }
}
