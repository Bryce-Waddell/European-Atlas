import fs from "fs";

// =========================================================================
// 1. Minimal RFC-4180 CSV parser for D-PLACE CLDF tables
// =========================================================================
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\r") { /* skip */ }
      else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
      else field += ch;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const hdr = rows[0];
  return rows.slice(1).filter(r => r.length === hdr.length).map(r => {
    const o = {};
    for (let k = 0; k < hdr.length; k++) o[hdr[k]] = r[k];
    return o;
  });
}

// =========================================================================
// 2. Stata 118 (.dta) parser (zero external dependencies)
// =========================================================================
function parseStata118(filePath) {
  const buf = fs.readFileSync(filePath);
  const findTag = (tag, start = 0) => buf.indexOf(Buffer.from(tag, "latin1"), start);
  const sliceTag = (openTag, closeTag, start = 0) => {
    const a = findTag(openTag, start);
    if (a < 0) throw new Error("Missing tag " + openTag);
    const b = findTag(closeTag, a + openTag.length);
    return buf.subarray(a + openTag.length, b);
  };

  const rel = sliceTag("<release>", "</release>").toString("ascii");
  const byteorder = sliceTag("<byteorder>", "</byteorder>").toString("ascii");
  const le = byteorder === "LSF";
  const K = le ? sliceTag("<K>", "</K>").readUInt16LE(0) : sliceTag("<K>", "</K>").readUInt16BE(0);
  const Nbuf = sliceTag("<N>", "</N>");
  const N = Number(le ? Nbuf.readBigUInt64LE(0) : Nbuf.readBigUInt64BE(0));

  // Variable types: K uint16 values
  const vtBuf = sliceTag("<variable_types>", "</variable_types>");
  const vtypes = [];
  for (let i = 0; i < K; i++) vtypes.push(le ? vtBuf.readUInt16LE(i * 2) : vtBuf.readUInt16BE(i * 2));

  // Variable names: K * 129 bytes (null-terminated UTF-8)
  const vnBuf = sliceTag("<varnames>", "</varnames>");
  const vnames = [];
  for (let i = 0; i < K; i++) {
    const raw = vnBuf.subarray(i * 129, (i + 1) * 129);
    const z = raw.indexOf(0);
    vnames.push(raw.subarray(0, z >= 0 ? z : 129).toString("utf8"));
  }

  // Variable labels: K * 321 bytes (null-terminated UTF-8)
  const vlBuf = sliceTag("<variable_labels>", "</variable_labels>");
  const vlabels = [];
  for (let i = 0; i < K; i++) {
    const raw = vlBuf.subarray(i * 321, (i + 1) * 321);
    const z = raw.indexOf(0);
    vlabels.push(raw.subarray(0, z >= 0 ? z : 321).toString("utf8"));
  }

  // Parse strL table if present (for type 32768)
  const strLMap = new Map();
  const strLStart = findTag("<strls>");
  if (strLStart >= 0) {
    const strLEnd = findTag("</strls>", strLStart);
    let p = strLStart + 7;
    while (p < strLEnd - 3) {
      if (buf[p] === 0x47 && buf[p + 1] === 0x53 && buf[p + 2] === 0x4f) { // "GSO"
        const v = le ? buf.readUInt32LE(p + 3) : buf.readUInt32BE(p + 3);
        const o = Number(le ? buf.readBigUInt64LE(p + 7) : buf.readBigUInt64BE(p + 7));
        const t = buf[p + 15];
        const len = le ? buf.readUInt32LE(p + 16) : buf.readUInt32BE(p + 16);
        const rawStr = buf.subarray(p + 20, p + 20 + len);
        const str = t === 129 ? rawStr.subarray(0, Math.max(0, rawStr.length - 1)).toString("utf8") : rawStr.toString("utf8");
        strLMap.set(`${v}:${o}`, str);
        p += 20 + len;
      } else p++;
    }
  }

  // Data section
  const dataStart = findTag("<data>") + 6;
  let pos = dataStart;
  const rows = [];
  for (let r = 0; r < N; r++) {
    const obj = {};
    for (let c = 0; c < K; c++) {
      const t = vtypes[c];
      let val = null;
      if (t >= 1 && t <= 2045) {
        const raw = buf.subarray(pos, pos + t);
        const z = raw.indexOf(0);
        val = raw.subarray(0, z >= 0 ? z : t).toString("utf8");
        pos += t;
      } else if (t === 32768) {
        // 8-byte strL reference: 2-byte v + 6-byte o (in Stata 118)
        const v = le ? buf.readUInt16LE(pos) : buf.readUInt16BE(pos);
        const o = le ? (buf.readUInt32LE(pos + 2) + buf.readUInt16LE(pos + 6) * 4294967296) : 0;
        val = strLMap.get(`${v}:${o}`) ?? "";
        pos += 8;
      } else if (t === 65530) { // byte (int8)
        const x = buf.readInt8(pos); pos += 1;
        val = x > 100 ? null : x;
      } else if (t === 65529) { // int (int16)
        const x = le ? buf.readInt16LE(pos) : buf.readInt16BE(pos); pos += 2;
        val = x > 32740 ? null : x;
      } else if (t === 65528) { // long (int32)
        const x = le ? buf.readInt32LE(pos) : buf.readInt32BE(pos); pos += 4;
        val = x > 2147483620 ? null : x;
      } else if (t === 65527) { // float (float32)
        const x = le ? buf.readFloatLE(pos) : buf.readFloatBE(pos); pos += 4;
        val = (!Number.isFinite(x) || x >= 1.7014117e38) ? null : Number(x.toPrecision(7));
      } else if (t === 65526) { // double (float64)
        const x = le ? buf.readDoubleLE(pos) : buf.readDoubleBE(pos); pos += 8;
        val = (!Number.isFinite(x) || x >= 8.988465674311579e307) ? null : x;
      } else {
        throw new Error(`Unknown Stata type ${t} at col ${c} (${vnames[c]})`);
      }
      obj[vnames[c]] = val;
    }
    rows.push(obj);
  }
  return { release: rel, K, N, vnames, vlabels, vtypes, rows };
}

// =========================================================================
// 3. Parse all 3 Giuliano & Nunn (2018) datasets and inspect structure
// =========================================================================
const gnBase = parseStata118("paper/replication/data/gn2018_baseline/Ancestral_Characteristics_Database_Baseline_Version_1_1.dta");
const gnEE = parseStata118("paper/replication/data/gn2018_ee_sib/Ancestral_Characteristics_Database_Extended_Eastern_Europe_and_Siberia_Version_1_1.dta");
const gnWES = parseStata118("paper/replication/data/gn2018_ee_sib_wes/Ancestral_Characteristics_Database_Extended_Eastern_Europe_Siberia_and_WES_Version_1_1.dta");

console.log(`GN2018 Baseline:     N=${gnBase.N} countries, K=${gnBase.K} vars`);
console.log(`GN2018 EE+Sib:       N=${gnEE.N} countries, K=${gnEE.K} vars`);
console.log(`GN2018 EE+Sib+WES:   N=${gnWES.N} countries, K=${gnWES.K} vars`);

console.log("\n=== GN2018 EE+Sib Variables (first 60 + summary) ===");
gnEE.vnames.forEach((vn, i) => {
  if (i < 120) console.log(`  [${i}] ${vn}: ${gnEE.vlabels[i]}`);
});
if (gnEE.K > 120) console.log(`  ... (${gnEE.K - 120} more variables)`);

// Save clean JSON versions for replication
fs.writeFileSync("paper/replication/data/gn2018_baseline.json", JSON.stringify({ vnames: gnBase.vnames, vlabels: gnBase.vlabels, rows: gnBase.rows }, null, 2));
fs.writeFileSync("paper/replication/data/gn2018_ee_sib.json", JSON.stringify({ vnames: gnEE.vnames, vlabels: gnEE.vlabels, rows: gnEE.rows }, null, 2));
fs.writeFileSync("paper/replication/data/gn2018_ee_sib_wes.json", JSON.stringify({ vnames: gnWES.vnames, vlabels: gnWES.vlabels, rows: gnWES.rows }, null, 2));

// =========================================================================
// 4. Parse D-PLACE EA v3.3 CLDF CSVs and list all European / Mediterranean societies
// =========================================================================
const eaSoc = parseCSV(fs.readFileSync("paper/replication/data/ea_societies.csv", "utf8"));
const eaVar = parseCSV(fs.readFileSync("paper/replication/data/ea_variables.csv", "utf8"));
console.log(`\nD-PLACE EA v3.3: ${eaSoc.length} societies, ${eaVar.length} variables`);

const euroSoc = eaSoc.filter(s => {
  const lat = parseFloat(s.Latitude), lon = parseFloat(s.Longitude);
  return (lat >= 28 && lat <= 72 && lon >= -25 && lon <= 50) || /Europe|Caucasus|West Asia/i.test(s.region || "");
});
console.log(`European / Circum-Mediterranean EA societies (lat 28..72, lon -25..50): ${euroSoc.length}`);
for (const s of euroSoc) {
  console.log(`  ${s.ID.padEnd(6)} ${s.Name.padEnd(28)} yr=${(s.main_focal_year||"?").padEnd(5)} lat=${Number(s.Latitude).toFixed(1).padStart(5)} lon=${Number(s.Longitude).toFixed(1).padStart(5)} reg=${s.region}`);
}
