import fs from "fs";

const RES = JSON.parse(fs.readFileSync("paper/replication/results_all.json", "utf8"));
const GEO = JSON.parse(fs.readFileSync("paper/replication/data/geo_paths.json", "utf8"));

// =========================================================================
// Minimal Zero-Dependency Vector PDF 1.4 Writer (Type 1 Helvetica + Bold)
// =========================================================================
class PDFCanvas {
  constructor(wIn, hIn) {
    this.w = Math.round(wIn * 72);
    this.h = Math.round(hIn * 72);
    this.ops = [];
  }
  py(y) { return +(this.h - y).toFixed(2); }
  px(x) { return +x.toFixed(2); }
  esc(s) {
    return String(s)
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)")
      .replace(/é/g, "\\351")
      .replace(/–/g, "-")
      .replace(/—/g, "--")
      .replace(/×/g, "x")
      .replace(/−/g, "-")
      .replace(/[^\x20-\x7e\\]/g, "");
  }
  save() { this.ops.push("q"); }
  restore() { this.ops.push("Q"); }
  strokeRGB(r, g, b) { this.ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`); }
  fillRGB(r, g, b) { this.ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`); }
  lineWidth(w) { this.ops.push(`${w.toFixed(2)} w`); }
  dash(arr = []) { this.ops.push(`[${arr.join(" ")}] 0 d`); }
  line(x1, y1, x2, y2) { this.ops.push(`${this.px(x1)} ${this.py(y1)} m ${this.px(x2)} ${this.py(y2)} l S`); }
  rect(x, y, w, h, mode = "S") { this.ops.push(`${this.px(x)} ${this.py(y + h)} ${this.px(w)} ${this.px(h)} re ${mode}`); }
  circle(cx, cy, r, mode = "f") {
    const k = 0.55228475 * r;
    const x = cx, y = this.h - cy;
    const f = v => v.toFixed(2);
    this.ops.push(
      `${f(x + r)} ${f(y)} m ` +
      `${f(x + r)} ${f(y + k)} ${f(x + k)} ${f(y + r)} ${f(x)} ${f(y + r)} c ` +
      `${f(x - k)} ${f(y + r)} ${f(x - r)} ${f(y + k)} ${f(x - r)} ${f(y)} c ` +
      `${f(x - r)} ${f(y - k)} ${f(x - k)} ${f(y - r)} ${f(x)} ${f(y - r)} c ` +
      `${f(x + k)} ${f(y - r)} ${f(x + r)} ${f(y - k)} ${f(x + r)} ${f(y)} c ${mode}`
    );
  }
  diamond(cx, cy, r, mode = "f") {
    this.ops.push(
      `${this.px(cx)} ${this.py(cy - r)} m ` +
      `${this.px(cx + r)} ${this.py(cy)} l ` +
      `${this.px(cx)} ${this.py(cy + r)} l ` +
      `${this.px(cx - r)} ${this.py(cy)} l h ${mode}`
    );
  }
  triangle(cx, cy, r, mode = "S") {
    this.ops.push(
      `${this.px(cx)} ${this.py(cy - r)} m ` +
      `${this.px(cx + r * 0.9)} ${this.py(cy + r * 0.75)} l ` +
      `${this.px(cx - r * 0.9)} ${this.py(cy + r * 0.75)} l h ${mode}`
    );
  }
  // Approximate Helvetica string width for alignment
  approxWidth(str, size, bold = false) {
    let w = 0;
    for (const ch of String(str)) {
      if ("ilI1.,:;|! ".includes(ch)) w += 0.28;
      else if ("mwMW%".includes(ch)) w += 0.85;
      else if (/[A-Z]/.test(ch)) w += 0.67;
      else w += 0.53;
    }
    return w * size * (bold ? 1.05 : 1.0);
  }
  text(str, x, y, size = 8, opts = {}) {
    const font = opts.bold ? "/F2" : "/F1";
    const clean = this.esc(str);
    let tx = x;
    if (opts.align === "center") tx = x - this.approxWidth(str, size, opts.bold) / 2;
    else if (opts.align === "right") tx = x - this.approxWidth(str, size, opts.bold);
    const ty = this.py(y);
    if (opts.rotate) {
      const rad = (opts.rotate * Math.PI) / 180;
      const c = Math.cos(rad).toFixed(4), s = Math.sin(rad).toFixed(4), ns = (-Math.sin(rad)).toFixed(4);
      this.ops.push(`BT ${font} ${size.toFixed(1)} Tf ${c} ${s} ${ns} ${c} ${this.px(tx)} ${ty} Tm (${clean}) Tj ET`);
    } else {
      this.ops.push(`BT ${font} ${size.toFixed(1)} Tf ${this.px(tx)} ${ty} Td (${clean}) Tj ET`);
    }
  }
  // Parse simple SVG path (M/L/H/V/Z absolute) into transformed PDF path
  svgPath(d, scale, ox, oy, mode = "B") {
    const tokens = d.match(/[MLHVZmlhvz]|-?\d*\.?\d+(?:e[+-]?\d+)?/g);
    if (!tokens) return;
    let i = 0, cmd = "", cx = 0, cy = 0;
    const parts = [];
    while (i < tokens.length) {
      if (/^[MLHVZmlhvz]$/.test(tokens[i])) { cmd = tokens[i++]; }
      if (cmd === "Z" || cmd === "z") { parts.push("h"); cmd = ""; continue; }
      if (cmd === "M" || cmd === "L") {
        const x = parseFloat(tokens[i++]), y = parseFloat(tokens[i++]);
        cx = x; cy = y;
        parts.push(`${this.px(ox + x * scale)} ${this.py(oy + y * scale)} ${cmd === "M" ? "m" : "l"}`);
        if (cmd === "M") cmd = "L";
      } else if (cmd === "m" || cmd === "l") {
        const x = parseFloat(tokens[i++]), y = parseFloat(tokens[i++]);
        cx += x; cy += y;
        parts.push(`${this.px(ox + cx * scale)} ${this.py(oy + cy * scale)} ${cmd === "m" ? "m" : "l"}`);
        if (cmd === "m") cmd = "l";
      } else if (cmd === "H") {
        cx = parseFloat(tokens[i++]);
        parts.push(`${this.px(ox + cx * scale)} ${this.py(oy + cy * scale)} l`);
      } else if (cmd === "V") {
        cy = parseFloat(tokens[i++]);
        parts.push(`${this.px(ox + cx * scale)} ${this.py(oy + cy * scale)} l`);
      } else { i++; }
    }
    if (parts.length) this.ops.push(parts.join(" ") + " " + mode);
  }
  savePDF(filePath) {
    const stream = this.ops.join("\n") + "\n";
    const objs = [
      `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`,
      `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`,
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
      `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`,
      `5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`,
      `6 0 obj\n<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream\nendobj\n`,
    ];
    let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const offsets = [0];
    for (const o of objs) { offsets.push(Buffer.byteLength(pdf, "latin1")); pdf += o; }
    const xrefPos = Buffer.byteLength(pdf, "latin1");
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let k = 1; k <= objs.length; k++) pdf += `${String(offsets[k]).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    fs.writeFileSync(filePath, pdf, "latin1");
    console.log(`Generated ${filePath} (${(Buffer.byteLength(pdf, "latin1") / 1024).toFixed(1)} KB)`);
  }
}

// Grayscale-safe cluster styles
const CW_FILL = {
  0: [0.81, 0.87, 0.93], // Latin/Roman West (light cool slate, lum ~0.86)
  1: [0.43, 0.50, 0.57], // Byzantine East (medium-dark steel, lum ~0.49)
  2: [0.16, 0.16, 0.18], // Hebraic Outliers (deep charcoal, lum ~0.16)
};
const CW_STROKE = {
  0: [0.22, 0.34, 0.48],
  1: [0.18, 0.23, 0.28],
  2: [0.05, 0.05, 0.05],
};
const unitMap = Object.fromEntries(RES.M3a.units.map(u => [u.code, u]));

// =========================================================================
// FIGURE 1: Consensus UPGMA Dendrogram with Bootstrap Support (M3a)
// =========================================================================
{
  const pdf = new PDFCanvas(6.8, 8.2);
  const ml = 36, mr = 165, mt = 54, mb = 42;
  const pw = pdf.w - ml - mr, ph = pdf.h - mt - mb;

  // Assign leaf y-positions via in-order traversal
  const leaves = [];
  (function walk(nd) {
    if (!nd.l) { leaves.push(nd); return; }
    // Order larger or West-heavy subtree consistently
    walk(nd.l); walk(nd.r);
  })(RES.M3a.tree);
  const nL = leaves.length;
  const dy = ph / (nL - 1);
  const maxH = RES.M3a.tree.h * 1.04;
  const xOf = h => ml + pw * (1 - h / maxH); // root on left, leaves on right

  // Title & subtitle
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Average-Consensus UPGMA Dendrogram (53 Units, 14 Facets, M3a)", ml, 20, 10, { bold: true });
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text("300 facet-resampling bootstrap draws; leaf badges show per-unit cluster support (%); branch labels show clade support.", ml, 32, 7.5);

  // Subtle horizontal grid & height axis at bottom
  pdf.strokeRGB(0.88, 0.88, 0.88); pdf.lineWidth(0.5);
  for (let t = 0; t <= 0.50; t += 0.05) {
    if (t > maxH) break;
    const x = xOf(t);
    pdf.line(x, mt - 4, x, mt + ph + 6);
    pdf.fillRGB(0.3, 0.3, 0.3);
    pdf.text(t.toFixed(2), x, mt + ph + 17, 7, { align: "center" });
  }
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("Mean Bootstrap Merge Height (Gower Distance)", ml + pw / 2, mt + ph + 30, 8, { align: "center", bold: true });

  // Draw dashed vertical cut line at KA=4 merge height
  // Find 3rd and 4th highest merges
  const heights = [];
  (function collectH(nd) { if (!nd.l) return; heights.push(nd.h); collectH(nd.l); collectH(nd.r); })(RES.M3a.tree);
  heights.sort((a, b) => b - a);
  const cutH = (heights[2] + heights[3]) / 2;
  pdf.save();
  pdf.strokeRGB(0.45, 0.15, 0.15); pdf.lineWidth(0.9); pdf.dash([4, 3]);
  pdf.line(xOf(cutH), mt - 6, xOf(cutH), mt + ph + 6);
  pdf.restore();
  pdf.fillRGB(0.45, 0.15, 0.15);
  pdf.text(`Macro-cut (k=4, h=${cutH.toFixed(2)})`, xOf(cutH) + 3, mt - 7, 6.8, { bold: true });

  // Recursive dendrogram draw
  let leafCursor = 0;
  function drawNode(nd) {
    if (!nd.l) {
      const y = mt + leafCursor * dy;
      leafCursor++;
      const u = unitMap[nd.code];
      const cw = u.cw;
      const xLeaf = xOf(0);
      // Marker shape by cluster (grayscale-distinct!)
      pdf.strokeRGB(...CW_STROKE[cw]); pdf.fillRGB(...CW_FILL[cw]); pdf.lineWidth(0.7);
      if (cw === 0) { pdf.circle(xLeaf + 5, y, 2.5, "B"); }
      else if (cw === 1) { pdf.rect(xLeaf + 2.5, y - 2.5, 5, 5, "B"); }
      else { pdf.diamond(xLeaf + 5, y, 3.0, "B"); }
      // Label + support
      pdf.fillRGB(0.1, 0.1, 0.1);
      const suppTxt = cw === 2 ? `z=${u.z.toFixed(2)}` : `${Math.round(100 * u.supp)}%`;
      pdf.text(`${nd.code}  ${nd.name}`, xLeaf + 11, y + 2.5, 6.8, { bold: cw === 2 });
      pdf.fillRGB(0.4, 0.4, 0.4);
      pdf.text(suppTxt, pdf.w - 14, y + 2.5, 6.5, { align: "right" });
      return { y, cw };
    }
    const L = drawNode(nd.l), R = drawNode(nd.r);
    const yMid = (L.y + R.y) / 2;
    const xCur = xOf(nd.h), xL = xOf(nd.l.h), xR = xOf(nd.r.h);
    const sameCW = L.cw === R.cw && L.cw >= 0;
    const col = sameCW ? CW_STROKE[L.cw] : [0.35, 0.35, 0.35];
    pdf.strokeRGB(...col); pdf.lineWidth(sameCW ? 0.9 : 0.75);
    pdf.line(xCur, L.y, xL, L.y);
    pdf.line(xCur, R.y, xR, R.y);
    pdf.line(xCur, L.y, xCur, R.y);
    // Annotate clade support for major internal nodes (n >= 4 and supp >= 0.45)
    if (nd.n >= 4 && nd.supp !== null && nd.supp >= 0.45) {
      pdf.fillRGB(0.2, 0.2, 0.2);
      pdf.text(`${Math.round(100 * nd.supp)}`, xCur - 2, yMid - 2, 6.0, { align: "right", bold: nd.supp >= 0.80 });
    }
    return { y: yMid, cw: sameCW ? L.cw : -1 };
  }
  drawNode(RES.M3a.tree);

  // Legend in open lower-left white space (well clear of all tree branches)
  const lx = ml + 8, ly = mt + ph - 108;
  pdf.fillRGB(1, 1, 1); pdf.strokeRGB(0.75, 0.75, 0.75); pdf.lineWidth(0.5);
  pdf.rect(lx, ly, 122, 44, "B");
  const legItems = [
    [0, "Latin/Roman West (n=38)"],
    [1, "Byzantine East (n=13)"],
    [2, "Hebraic Outliers (n=2)"],
  ];
  legItems.forEach(([cw, lbl], idx) => {
    const yy = ly + 11 + idx * 12;
    pdf.strokeRGB(...CW_STROKE[cw]); pdf.fillRGB(...CW_FILL[cw]); pdf.lineWidth(0.7);
    if (cw === 0) pdf.circle(lx + 10, yy - 2, 2.7, "B");
    else if (cw === 1) pdf.rect(lx + 7.5, yy - 4.5, 5, 5, "B");
    else pdf.diamond(lx + 10, yy - 2, 3.1, "B");
    pdf.fillRGB(0.12, 0.12, 0.12);
    pdf.text(lbl, lx + 18, yy + 0.5, 7.0);
  });

  pdf.savePDF("paper/manuscript/figures/fig1_dendrogram.pdf");
}

// =========================================================================
// FIGURE 2: Geographic Cluster Map (Europe + NA / OC / IL+ASH Insets)
// =========================================================================
{
  const pdf = new PDFCanvas(7.0, 4.9);
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Geographic Distribution of Macro-Clusters (53 Units, M3a)", 18, 18, 10, { bold: true });
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text("Grayscale-distinct fills show the three macro-clusters; dotted borders mark leaning borderland units (50-80% bootstrap support).", 18, 29, 7.4);

  function drawMapPanel(panelKey, bx, by, bw, bh, title) {
    const g = GEO[panelKey];
    pdf.fillRGB(0.97, 0.98, 0.99); pdf.strokeRGB(0.65, 0.65, 0.65); pdf.lineWidth(0.6);
    pdf.rect(bx, by, bw, bh, "B");
    const pad = 6;
    const sc = Math.min((bw - 2 * pad) / g.W, (bh - 18) / g.H);
    const ox = bx + (bw - g.W * sc) / 2;
    const oy = by + 13 + (bh - 16 - g.H * sc) / 2;

    pdf.save();
    pdf.ops.push(`${pdf.px(bx + 1)} ${pdf.py(by + bh - 1)} ${pdf.px(bw - 2)} ${pdf.px(bh - 2)} re W n`);
    for (const [code, dPath] of Object.entries(g.units)) {
      const u = unitMap[code];
      if (!u) continue;
      pdf.fillRGB(...CW_FILL[u.cw]);
      const leaning = u.cw < 2 && u.supp < 0.80;
      pdf.strokeRGB(leaning ? 0.1 : 0.96, leaning ? 0.1 : 0.96, leaning ? 0.1 : 0.96);
      pdf.lineWidth(leaning ? 0.8 : 0.45);
      pdf.dash(leaning ? [2, 1.5] : []);
      pdf.svgPath(dPath, sc, ox, oy, "B");
    }
    pdf.restore();
    pdf.fillRGB(0.15, 0.15, 0.15);
    pdf.text(title, bx + 5, by + 10, 7.3, { bold: true });
  }

  // Main Europe panel on left
  drawMapPanel("EU", 18, 38, 324, 290, "A. Europe (46 core units)");
  // Three insets on right
  drawMapPanel("NA", 352, 38, 134, 98, "B. North America (USA, CAN, QUE)");
  drawMapPanel("OC", 352, 144, 134, 90, "C. Oceania (AUS, NZL)");
  drawMapPanel("IL", 352, 242, 66, 86, "D. Israel");

  // Ashkenazi Diaspora card next to Israel
  pdf.fillRGB(0.97, 0.98, 0.99); pdf.strokeRGB(0.65, 0.65, 0.65); pdf.lineWidth(0.6);
  pdf.rect(424, 242, 62, 86, "B");
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("E. Diaspora", 429, 252, 7.3, { bold: true });
  pdf.fillRGB(...CW_FILL[2]); pdf.strokeRGB(0.05, 0.05, 0.05); pdf.lineWidth(0.6);
  pdf.diamond(455, 280, 10, "B");
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Ashkenazim", 455, 301, 6.8, { align: "center", bold: true });
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text("Outlier (z=7.95)", 455, 311, 6.2, { align: "center" });
  pdf.text("(non-territorial)", 455, 320, 6.0, { align: "center" });

  // Legend bar at bottom
  const ly = 342;
  const items = [
    [0, "Latin/Roman West (n=38)", 18],
    [1, "Byzantine East (n=13)", 148],
    [2, "Hebraic Outliers: ISR, ASH (n=2)", 268],
  ];
  for (const [cw, lbl, x] of items) {
    pdf.fillRGB(...CW_FILL[cw]); pdf.strokeRGB(...CW_STROKE[cw]); pdf.lineWidth(0.6);
    pdf.rect(x, ly - 6, 10, 7, "B");
    pdf.fillRGB(0.12, 0.12, 0.12);
    pdf.text(lbl, x + 14, ly, 7.4);
  }
  // Dashed border legend item
  pdf.save(); pdf.strokeRGB(0.1, 0.1, 0.1); pdf.lineWidth(0.8); pdf.dash([2, 1.5]);
  pdf.rect(406, ly - 6, 10, 7, "S"); pdf.restore();
  pdf.fillRGB(0.12, 0.12, 0.12);
  pdf.text("Support 50-80%", 420, ly, 7.4);

  pdf.savePDF("paper/manuscript/figures/fig2_cluster_map.pdf");
}

// =========================================================================
// FIGURE 3: Panel A (INF vs RED bars) + Panel B (14x14 Correlation Heatmap)
// =========================================================================
{
  const pdf = new PDFCanvas(7.2, 3.8);
  const FAC_LABELS = {
    leg: "Legal family", gen: "Genetic descent", scr: "Script", cal: "Festive calendar",
    con: "Confession", art: "Architecture", gd: "Geographic desc.", lang: "Language",
    civ: "Civic trust", fam: "Family & kinship", learn: "Learning", ind: "Individualism",
    food: "Foodways", ea_mar: "EA Marriage/Res.",
  };
  const order = [...RES.meta.facList].sort((a, b) => RES.M3a.INF[b] - RES.M3a.INF[a]);

  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Facet Variance Share (INF) vs. Redundancy Voice (RED) and Inter-Facet Correlations", 16, 17, 9.5, { bold: true });

  // Panel A: Horizontal bars (left half)
  const ax = 90, ay = 42, aw = 148, ah = 204;
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("A. Realized Influence (INF) vs. Voice (RED)", 16, 32, 8, { bold: true });
  const maxPct = 16;
  const rowH = ah / order.length;
  // Vertical grid
  pdf.strokeRGB(0.88, 0.88, 0.88); pdf.lineWidth(0.5);
  for (let p = 0; p <= maxPct; p += 4) {
    const x = ax + (p / maxPct) * aw;
    pdf.line(x, ay, x, ay + ah);
    pdf.fillRGB(0.35, 0.35, 0.35);
    pdf.text(`${p}%`, x, ay + ah + 11, 6.8, { align: "center" });
  }
  order.forEach((f, idx) => {
    const y = ay + idx * rowH;
    const infP = 100 * RES.M3a.INF[f], redP = 100 * RES.M3a.RED[f];
    const isCh = ["con", "scr", "art", "cal"].includes(f);
    pdf.fillRGB(0.12, 0.12, 0.12);
    pdf.text(FAC_LABELS[f] + (isCh ? "*" : ""), ax - 4, y + rowH * 0.65, 6.8, { align: "right", bold: f === "ea_mar" || isCh });
    // INF bar (dark)
    pdf.fillRGB(0.20, 0.27, 0.35);
    pdf.rect(ax, y + 1.8, (infP / maxPct) * aw, rowH * 0.42, "f");
    // RED bar (light outlined)
    pdf.fillRGB(0.84, 0.86, 0.89); pdf.strokeRGB(0.35, 0.35, 0.35); pdf.lineWidth(0.4);
    pdf.rect(ax, y + 1.8 + rowH * 0.42, (redP / maxPct) * aw, rowH * 0.34, "B");
    pdf.fillRGB(0.2, 0.2, 0.2);
    pdf.text(`${infP.toFixed(1)}%`, ax + (infP / maxPct) * aw + 3, y + rowH * 0.55, 6.0);
  });
  // Legend for Panel A
  pdf.fillRGB(0.20, 0.27, 0.35); pdf.rect(ax, ay + ah + 16, 8, 5, "f");
  pdf.fillRGB(0.15, 0.15, 0.15); pdf.text("INF (variance share)", ax + 11, ay + ah + 20.5, 6.5);
  pdf.fillRGB(0.84, 0.86, 0.89); pdf.strokeRGB(0.35, 0.35, 0.35); pdf.rect(ax + 84, ay + ah + 16, 8, 5, "B");
  pdf.fillRGB(0.15, 0.15, 0.15); pdf.text("RED voice (*Church block)", ax + 95, ay + ah + 20.5, 6.5);

  // Panel B: 14x14 Heatmap (right half, ordered by domain to highlight Church block!)
  const hmOrder = ["con", "scr", "cal", "art", "fam", "civ", "ind", "ea_mar", "lang", "food", "learn", "leg", "gen", "gd"];
  const hmShort = { con:"con", scr:"scr", cal:"cal", art:"art", fam:"fam", civ:"civ", ind:"ind", ea_mar:"mar", lang:"lng", food:"fod", learn:"lrn", leg:"leg", gen:"gen", gd:"gd" };
  const hx = 292, hy = 42, cell = 14.5;
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("B. Inter-Facet Mantel Correlations (r)", hx - 20, 32, 8, { bold: true });
  hmOrder.forEach((f, r) => {
    pdf.fillRGB(0.15, 0.15, 0.15);
    pdf.text(hmShort[f], hx - 3, hy + r * cell + 10, 6.2, { align: "right" });
    pdf.text(hmShort[f], hx + r * cell + 7.2, hy + hmOrder.length * cell + 9, 5.8, { align: "center" });
    hmOrder.forEach((g, c) => {
      const val = RES.M3a.C[f][g];
      const clamped = Math.max(0, Math.min(1, val));
      const lum = r === c ? 0.93 : 1 - 0.82 * clamped;
      pdf.fillRGB(lum, lum, lum);
      pdf.strokeRGB(0.85, 0.85, 0.85); pdf.lineWidth(0.3);
      pdf.rect(hx + c * cell, hy + r * cell, cell, cell, "B");
      if (r !== c && Math.abs(val) >= 0.35) {
        pdf.fillRGB(lum < 0.52 ? 0.98 : 0.10, lum < 0.52 ? 0.98 : 0.10, lum < 0.52 ? 0.98 : 0.10);
        pdf.text(Math.round(100 * val).toString(), hx + c * cell + cell / 2, hy + r * cell + 9.5, 5.4, { align: "center" });
      }
    });
  });
  // Highlight 4x4 Church block border
  pdf.strokeRGB(0.1, 0.1, 0.1); pdf.lineWidth(1.1);
  pdf.rect(hx, hy, 4 * cell, 4 * cell, "S");
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text("Labels = 100 x r (|r| >= 0.35); mar = EA Marriage/Res.; box = Church.", hx - 6, hy + hmOrder.length * cell + 21, 6.0);

  pdf.savePDF("paper/manuscript/figures/fig3_influence_corr.pdf");
}

// =========================================================================
// FIGURE 4: Null Permutation Histogram (1,000 draws) & Silhouette Profile
// =========================================================================
{
  const pdf = new PDFCanvas(7.0, 3.2);
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Null Permutation Validity Test (1,000 Draws) and Silhouette Profile Across Cut Levels", 16, 17, 9.5, { bold: true });

  // Panel A: Histogram of 1,000 null silhouettes
  const ax = 42, ay = 38, aw = 205, ah = 152;
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("A. Permutation Null Distribution of Silhouette Width", ax, 31, 8, { bold: true });
  const samples = RES.nullSummary.sil.samples;
  const obs = RES.nullSummary.sil.obs;
  const xMin = 0.0, xMax = 0.34, nBins = 26;
  const bw = (xMax - xMin) / nBins;
  const counts = new Array(nBins).fill(0);
  for (const s of samples) { const bi = Math.min(nBins - 1, Math.max(0, Math.floor((s - xMin) / bw))); counts[bi]++; }
  const maxC = Math.max(...counts) * 1.12;
  // Axes
  pdf.strokeRGB(0.25, 0.25, 0.25); pdf.lineWidth(0.7);
  pdf.line(ax, ay + ah, ax + aw, ay + ah);
  pdf.line(ax, ay, ax, ay + ah);
  // Bars
  for (let b = 0; b < nBins; b++) {
    if (!counts[b]) continue;
    const bx = ax + (b / nBins) * aw;
    const bh = (counts[b] / maxC) * ah;
    pdf.fillRGB(0.76, 0.78, 0.81); pdf.strokeRGB(0.35, 0.35, 0.35); pdf.lineWidth(0.4);
    pdf.rect(bx, ay + ah - bh, aw / nBins, bh, "B");
  }
  // 95th percentile dashed light line
  const x95 = ax + (RES.nullSummary.sil.p95 / xMax) * aw;
  pdf.save(); pdf.strokeRGB(0.45, 0.45, 0.45); pdf.lineWidth(0.7); pdf.dash([2, 2]);
  pdf.line(x95, ay, x95, ay + ah); pdf.restore();
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text(`95th pct (${RES.nullSummary.sil.p95.toFixed(3)})`, x95 + 2, ay + 24, 6.2);
  // Observed bold vertical line
  const xObs = ax + (obs / xMax) * aw;
  pdf.save(); pdf.strokeRGB(0.1, 0.1, 0.1); pdf.lineWidth(1.4); pdf.dash([4, 2]);
  pdf.line(xObs, ay, xObs, ay + ah); pdf.restore();
  pdf.fillRGB(0.05, 0.05, 0.05);
  pdf.text(`Observed = ${obs.toFixed(3)}`, xObs - 4, ay + 12, 7.0, { align: "right", bold: true });
  pdf.text(`(p = ${RES.nullSummary.sil.p.toFixed(3)})`, xObs - 4, ay + 22, 6.5, { align: "right" });
  // Ticks
  for (let v = 0; v <= 0.30; v += 0.05) {
    const x = ax + (v / xMax) * aw;
    pdf.strokeRGB(0.25, 0.25, 0.25); pdf.line(x, ay + ah, x, ay + ah + 3);
    pdf.fillRGB(0.25, 0.25, 0.25); pdf.text(v.toFixed(2), x, ay + ah + 11, 6.5, { align: "center" });
  }
  pdf.text("Average Silhouette Width", ax + aw / 2, ay + ah + 23, 7.3, { align: "center", bold: true });
  pdf.text("Frequency (1,000 draws)", 14, ay + ah / 2 + 25, 7.0, { rotate: 90 });

  // Panel B: Silhouette across k=2..15
  const bx = 288, by = 38, bWidth = 198, bh = 152;
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("B. Silhouette Width Across Tree Cuts (k = 2..15)", bx, 31, 8, { bold: true });
  const silk = RES.M3a.SILK;
  const yMaxS = 0.48;
  // Kaufman-Rousseeuw weak-structure threshold 0.25
  const y25 = by + bh * (1 - 0.25 / yMaxS);
  pdf.save(); pdf.strokeRGB(0.60, 0.60, 0.60); pdf.lineWidth(0.7); pdf.dash([3, 2]);
  pdf.line(bx, y25, bx + bWidth, y25); pdf.restore();
  pdf.fillRGB(0.45, 0.45, 0.45);
  pdf.text("Weak-structure threshold (0.25)", bx + bWidth - 2, y25 + 16, 6.0, { align: "right" });
  // Axes
  pdf.strokeRGB(0.25, 0.25, 0.25); pdf.lineWidth(0.7);
  pdf.line(bx, by + bh, bx + bWidth, by + bh);
  pdf.line(bx, by, bx, by + bh);
  for (let yv = 0; yv <= 0.45; yv += 0.10) {
    const yy = by + bh * (1 - yv / yMaxS);
    pdf.strokeRGB(0.88, 0.88, 0.88); pdf.lineWidth(0.4); pdf.line(bx, yy, bx + bWidth, yy);
    pdf.fillRGB(0.25, 0.25, 0.25); pdf.text(yv.toFixed(2), bx - 4, yy + 2.5, 6.5, { align: "right" });
  }
  const kx = k => bx + ((k - 2) / 13) * (bWidth - 10) + 5;
  const ky = v => by + bh * (1 - v / yMaxS);
  pdf.strokeRGB(0.15, 0.22, 0.30); pdf.lineWidth(1.1);
  for (let i = 0; i < silk.length - 1; i++) {
    pdf.line(kx(silk[i][0]), ky(silk[i][1]), kx(silk[i + 1][0]), ky(silk[i + 1][1]));
  }
  for (const [k, v] of silk) {
    const x = kx(k), y = ky(v);
    const hi = k === 4 || k === 9 || k === 13;
    pdf.fillRGB(hi ? 0.12 : 0.95, hi ? 0.12 : 0.95, hi ? 0.12 : 0.95);
    pdf.strokeRGB(0.15, 0.22, 0.30); pdf.lineWidth(0.8);
    pdf.circle(x, y, hi ? 3.0 : 2.2, "B");
    if (k % 2 === 0 || k === 9 || k === 13) {
      pdf.fillRGB(0.25, 0.25, 0.25); pdf.text(String(k), x, by + bh + 11, 6.5, { align: "center" });
    }
    if (hi) {
      pdf.fillRGB(0.1, 0.1, 0.1);
      pdf.text(`k=${k}`, x, y - 6, 6.3, { align: "center", bold: true });
    }
  }
  pdf.fillRGB(0.2, 0.2, 0.2);
  pdf.text("Number of Clusters (k)", bx + bWidth / 2, by + bh + 23, 7.3, { align: "center", bold: true });

  pdf.savePDF("paper/manuscript/figures/fig4_null_silhouette.pdf");
}

// =========================================================================
// FIGURE 5: Genetics vs. Nurture Scatter (Homeland Europe vs. Settler/Hebraic)
// =========================================================================
{
  const pdf = new PDFCanvas(6.8, 3.6);
  const ml = 46, mr = 24, mt = 38, mb = 40;
  const pw = pdf.w - ml - mr, ph = pdf.h - mt - mb;

  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Autosomal Genetic Distance vs. Composite Nurture Distance (1,378 Pairs, M3a)", ml, 18, 9.5, { bold: true });
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text("Controlling for log great-circle distance collapses genetic-cultural correlation within Europe (r|ln km = 0.094, p = 0.136).", ml, 29, 7.4);

  const xMax = 1.02, yMax = 0.94;
  const xOf = v => ml + (v / xMax) * pw;
  const yOf = v => mt + ph * (1 - v / yMax);

  // Grid & axes
  pdf.strokeRGB(0.90, 0.90, 0.90); pdf.lineWidth(0.45);
  for (let x = 0; x <= 1.01; x += 0.2) { pdf.line(xOf(x), mt, xOf(x), mt + ph); pdf.fillRGB(0.25, 0.25, 0.25); pdf.text(x.toFixed(1), xOf(x), mt + ph + 11, 6.8, { align: "center" }); }
  for (let y = 0; y <= 0.91; y += 0.2) { pdf.line(ml, yOf(y), ml + pw, yOf(y)); pdf.fillRGB(0.25, 0.25, 0.25); pdf.text(y.toFixed(1), ml - 5, yOf(y) + 2.5, 6.8, { align: "right" }); }
  pdf.strokeRGB(0.2, 0.2, 0.2); pdf.lineWidth(0.8);
  pdf.line(ml, mt + ph, ml + pw, mt + ph); pdf.line(ml, mt, ml, mt + ph);

  // Draw points in 3 layers (Europe homeland first, Anglosphere second, Hebraic on top)
  const euPts = RES.scatterPairs.filter(p => p.type === "europe");
  const anPts = RES.scatterPairs.filter(p => p.type === "anglo");
  const hbPts = RES.scatterPairs.filter(p => p.type === "hebraic");

  pdf.fillRGB(0.70, 0.74, 0.78);
  for (const p of euPts) pdf.circle(xOf(p.gen), yOf(p.nur), 1.45, "f");

  pdf.strokeRGB(0.28, 0.36, 0.44); pdf.lineWidth(0.55);
  for (const p of anPts) pdf.triangle(xOf(p.gen), yOf(p.nur), 2.1, "S");

  pdf.fillRGB(0.14, 0.14, 0.16);
  for (const p of hbPts) pdf.diamond(xOf(p.gen), yOf(p.nur), 2.2, "f");

  // OLS line for Europe homeland pairs (simple linear fit)
  const olsLine = (pts) => {
    const mx = pts.reduce((s, p) => s + p.gen, 0) / pts.length;
    const my = pts.reduce((s, p) => s + p.nur, 0) / pts.length;
    let num = 0, den = 0;
    for (const p of pts) { num += (p.gen - mx) * (p.nur - my); den += (p.gen - mx) ** 2; }
    const b1 = num / den, b0 = my - b1 * mx;
    return [b0, b1];
  };
  const [b0Eu, b1Eu] = olsLine(euPts);
  const [b0All, b1All] = olsLine(RES.scatterPairs);

  pdf.save(); pdf.strokeRGB(0.35, 0.35, 0.35); pdf.lineWidth(1.1); pdf.dash([4, 2]);
  pdf.line(xOf(0.05), yOf(b0Eu + b1Eu * 0.05), xOf(0.68), yOf(b0Eu + b1Eu * 0.68));
  pdf.restore();
  pdf.strokeRGB(0.08, 0.08, 0.08); pdf.lineWidth(1.2);
  pdf.line(xOf(0.05), yOf(b0All + b1All * 0.05), xOf(0.95), yOf(b0All + b1All * 0.95));

  // Annotation box (top-left)
  const bx = ml + 8, by = mt + 6;
  pdf.fillRGB(1, 1, 1); pdf.strokeRGB(0.7, 0.7, 0.7); pdf.lineWidth(0.5);
  pdf.rect(bx, by, 186, 62, "B");
  pdf.fillRGB(0.70, 0.74, 0.78); pdf.circle(bx + 9, by + 11, 2.3, "f");
  pdf.fillRGB(0.15, 0.15, 0.15); pdf.text("Within Europe (46 units, 1,035 pairs)", bx + 16, by + 13.5, 6.7);
  pdf.strokeRGB(0.28, 0.36, 0.44); pdf.lineWidth(0.7); pdf.triangle(bx + 9, by + 23, 2.5, "S");
  pdf.fillRGB(0.15, 0.15, 0.15); pdf.text("Overseas Anglosphere pairs (240 pairs)", bx + 16, by + 25.5, 6.7);
  pdf.fillRGB(0.14, 0.14, 0.16); pdf.diamond(bx + 9, by + 35, 2.6, "f");
  pdf.fillRGB(0.15, 0.15, 0.15); pdf.text("Hebraic (ISR / ASH) pairs (103 pairs)", bx + 16, by + 37.5, 6.7);
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text(`All 53: r = 0.490 (p=.001), r|ln km = 0.438 (p=.001)`, bx + 8, by + 49, 6.4, { bold: true });
  pdf.text(`Europe 46: r = 0.397 (p=.001), r|ln km = 0.094 (p=.136)`, bx + 8, by + 58, 6.4);

  pdf.fillRGB(0.12, 0.12, 0.12);
  pdf.text("Normalized Autosomal Genetic Distance (sqrt Hudson F_ST)", ml + pw / 2, mt + ph + 26, 7.6, { align: "center", bold: true });
  pdf.text("Composite Nurture Distance (12 facets, RED)", 15, mt + ph / 2 + 65, 7.6, { rotate: 90, bold: true });

  pdf.savePDF("paper/manuscript/figures/fig5_ibd_vs_culture.pdf");
}

// =========================================================================
// FIGURE 6: Classical Metric MDS / PCoA of 53-Unit Distance Space (M0)
// =========================================================================
{
  const BP = JSON.parse(fs.readFileSync("paper/replication/results_bulletproof.json", "utf8"));
  const pcoa = BP.pcoa.all53;
  const pam2 = BP.pam.k2_51;
  const pdf = new PDFCanvas(6.8, 3.9);
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Principal Coordinates Analysis (Classical MDS) of Composite Distance Matrix M0 (53 Units, M3a)", 18, 17, 9.6, { bold: true });
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text(`Top 3 axes capture ${(pcoa.varPct[0]+pcoa.varPct[1]+pcoa.varPct[2]).toFixed(1)}% of distance variance (2D Shepard r = ${pcoa.shepard2D.toFixed(3)}, 3D r = ${pcoa.shepard3D.toFixed(3)}); rings mark PAM k=2 medoids (NGR, SRB).`, 18, 28, 7.1);

  const ml = 50, mr = 22, mt = 42, mb = 38;
  const pw = pdf.w - ml - mr, ph = pdf.h - mt - mb;
  const pts = Object.entries(pcoa.coords).map(([code, v]) => ({ code, pc1: v.pc1, pc2: v.pc2, cw: v.cw }));
  // Orient PC1 so West is left (<0) and East/Hebraic is right (>0)
  const meanWest = pts.filter(p => p.cw === 0).reduce((s, p) => s + p.pc1, 0) / 38;
  const sign1 = meanWest > 0 ? -1 : 1;
  pts.forEach(p => { p.x = p.pc1 * sign1; p.y = p.pc2; });

  const minX = Math.min(...pts.map(p => p.x)) - 0.04;
  const maxX = Math.max(...pts.map(p => p.x)) + 0.05;
  const minY = Math.min(...pts.map(p => p.y)) - 0.05;
  const maxY = Math.max(...pts.map(p => p.y)) + 0.05;
  const xOf = x => ml + ((x - minX) / (maxX - minX)) * pw;
  const yOf = y => mt + ph - ((y - minY) / (maxY - minY)) * ph;

  // Light grid and zero crosshairs
  pdf.strokeRGB(0.91, 0.91, 0.91); pdf.lineWidth(0.45);
  for (let gx = -0.3; gx <= 0.51; gx += 0.1) {
    if (gx < minX || gx > maxX) continue;
    pdf.line(xOf(gx), mt, xOf(gx), mt + ph);
    pdf.fillRGB(0.3, 0.3, 0.3); pdf.text(gx.toFixed(1), xOf(gx), mt + ph + 11, 6.6, { align: "center" });
  }
  for (let gy = -0.3; gy <= 0.41; gy += 0.1) {
    if (gy < minY || gy > maxY) continue;
    pdf.line(ml, yOf(gy), ml + pw, yOf(gy));
    pdf.fillRGB(0.3, 0.3, 0.3); pdf.text(gy.toFixed(1), ml - 5, yOf(gy) + 2.3, 6.6, { align: "right" });
  }
  pdf.save(); pdf.strokeRGB(0.68, 0.68, 0.68); pdf.lineWidth(0.6); pdf.dash([3, 2]);
  if (minX < 0 && maxX > 0) pdf.line(xOf(0), mt, xOf(0), mt + ph);
  if (minY < 0 && maxY > 0) pdf.line(ml, yOf(0), ml + pw, yOf(0));
  pdf.restore();
  pdf.strokeRGB(0.2, 0.2, 0.2); pdf.lineWidth(0.8);
  pdf.line(ml, mt + ph, ml + pw, mt + ph); pdf.line(ml, mt, ml, mt + ph);

  // Draw markers
  for (const p of pts) {
    const px = xOf(p.x), py = yOf(p.y);
    pdf.strokeRGB(...CW_STROKE[p.cw]); pdf.fillRGB(...CW_FILL[p.cw]); pdf.lineWidth(0.75);
    if (p.cw === 0) pdf.circle(px, py, 3.0, "B");
    else if (p.cw === 1) pdf.rect(px - 2.8, py - 2.8, 5.6, 5.6, "B");
    else pdf.diamond(px, py, 3.8, "B");
    // Highlight PAM k=2 medoids with outer ring
    if (pam2.medoids.includes(p.code)) {
      pdf.strokeRGB(0.08, 0.08, 0.08); pdf.lineWidth(1.0);
      pdf.circle(px, py, 5.6, "S");
    }
  }

  // Selective crisp non-overlapping labels for key anchors, borderlands, medoids, and outliers
  const labelOffsets = {
    ASH: [6, 3, "left"], ISR: [6, 3, "left"],
    RUS: [-5, -6, "right"], SRB: [7, -6, "left"], GRE: [-5, 11, "right"], ALB: [5, -5, "left"], ROM: [5, 8, "left"],
    SLO: [4, -6, "left"], CRO: [5, 7, "left"], POL: [0, -7, "center"], HUN: [0, 10, "center"], EST: [4, -6, "left"],
    FIN: [-5, -5, "right"], SWE: [-5, 8, "right"],
    NGR: [-8, -6, "right"], ENG: [-6, -4, "right"], USA: [5, -3, "left"], AUS: [0, 10, "center"], QUE: [5, -5, "left"],
    ESP: [0, -7, "center"], MEZ: [5, 7, "left"],
  };
  for (const p of pts) {
    if (!labelOffsets[p.code]) continue;
    const [dx, dy, align] = labelOffsets[p.code];
    const bold = p.cw === 2 || pam2.medoids.includes(p.code);
    pdf.fillRGB(bold ? 0.06 : 0.22, bold ? 0.06 : 0.22, bold ? 0.06 : 0.22);
    pdf.text(p.code, xOf(p.x) + dx, yOf(p.y) + dy, bold ? 6.5 : 5.9, { align, bold });
  }

  // Legend box in open bottom-left white space (completely clear of all points including ASH)
  const lx = ml + 10, ly = mt + ph - 53;
  pdf.fillRGB(1, 1, 1); pdf.strokeRGB(0.75, 0.75, 0.75); pdf.lineWidth(0.5);
  pdf.rect(lx, ly, 144, 47, "B");
  const leg = [
    [0, "Latin/Roman West (n=38)"],
    [1, "Byzantine East (n=13)"],
    [2, "Hebraic Outliers (n=2)"],
  ];
  leg.forEach(([cw, txt], idx) => {
    const yy = ly + 11 + idx * 12;
    pdf.strokeRGB(...CW_STROKE[cw]); pdf.fillRGB(...CW_FILL[cw]); pdf.lineWidth(0.7);
    if (cw === 0) pdf.circle(lx + 10, yy - 2, 2.6, "B");
    else if (cw === 1) pdf.rect(lx + 7.5, yy - 4.5, 5, 5, "B");
    else pdf.diamond(lx + 10, yy - 2, 3.1, "B");
    pdf.fillRGB(0.12, 0.12, 0.12); pdf.text(txt, lx + 18, yy + 0.5, 6.6);
  });
  pdf.fillRGB(0.32, 0.32, 0.32);
  pdf.text("Ring = PAM k=2 medoid (ARI=0.841)", lx + 7, ly + 43, 6.0);

  pdf.fillRGB(0.12, 0.12, 0.12);
  pdf.text(`PCoA Axis 1 (${pcoa.varPct[0].toFixed(1)}% variance; Latin West vs. Byzantine East / Hebraic)`, ml + pw / 2, mt + ph + 26, 7.4, { align: "center", bold: true });
  pdf.text(`PCoA Axis 2 (${pcoa.varPct[1].toFixed(1)}% variance)`, 15, mt + ph / 2 + 34, 7.4, { rotate: 90, bold: true });

  pdf.savePDF("paper/manuscript/figures/fig6_pcoa_space.pdf");
}

// =========================================================================
// FIGURE 7: Broader 58-Unit Circum-Mediterranean & Caucasus Map + z-Score Shift
// =========================================================================
{
  const pdf = new PDFCanvas(7.0, 4.75);
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Broader 58-Unit Frame: Circum-Mediterranean & Caucasus Map (k=4) and Outlier Shift", 18, 17, 9.8, { bold: true });
  pdf.fillRGB(0.35, 0.35, 0.35);
  pdf.text("Adding 5 outer-rim neighbours (TUR, GEO, ARM, LBN, MAR) yields 4 branches (sil=0.287, coph=0.849) and drops Israel below z=3.5 (4.35 -> 2.73).", 18, 28, 7.1);

  // Assign 58-unit k=4 branch class: 0=Latin West (38), 1=Byzantine-Caucasus East (14), 2=Med/Levantine Rim (5), 3=ASH Outlier (1)
  const k4Map = {};
  RES.M58.sub4.forEach(g => {
    let cls = 0;
    if (g.codes.includes("ASH")) cls = 3;
    else if (g.codes.includes("TUR")) cls = 2;
    else if (g.codes.includes("RUS")) cls = 1;
    else cls = 0;
    g.codes.forEach(c => { k4Map[c] = cls; });
  });
  const FILL58 = {
    0: [0.82, 0.88, 0.94], // Latin/Roman West (38)
    1: [0.47, 0.54, 0.61], // Byzantine-Caucasus East (14)
    2: [0.23, 0.25, 0.29], // Med/Anatolian/Levantine Rim (5)
    3: [0.08, 0.08, 0.10], // ASH Outlier (1)
  };
  const TEXT58 = { 0: [0.1, 0.1, 0.1], 1: [0.98, 0.98, 0.98], 2: [0.98, 0.98, 0.98], 3: [0.98, 0.98, 0.98] };

  // Panel A: Expanded Europe + Circum-Mediterranean Rim Map
  const ax = 18, ay = 38, aw = 312, ah = 276;
  pdf.fillRGB(0.97, 0.98, 0.99); pdf.strokeRGB(0.65, 0.65, 0.65); pdf.lineWidth(0.6);
  pdf.rect(ax, ay, aw, ah, "B");
  const gEU = GEO.EU;
  // Slightly smaller scale shifted upper-left so bottom-right & bottom-left hold clean outer-rim nodes
  const sc = Math.min((aw - 46) / gEU.W, (ah - 48) / gEU.H);
  const ox = ax + 8;
  const oy = ay + 14;
  pdf.save();
  pdf.ops.push(`${pdf.px(ax + 1)} ${pdf.py(ay + ah - 1)} ${pdf.px(aw - 2)} ${pdf.px(ah - 2)} re W n`);
  for (const [code, dPath] of Object.entries(gEU.units)) {
    const cls = k4Map[code];
    if (cls === undefined) continue;
    pdf.fillRGB(...FILL58[cls]);
    pdf.strokeRGB(0.96, 0.96, 0.96); pdf.lineWidth(0.45);
    pdf.svgPath(dPath, sc, ox, oy, "B");
  }

  // Subtle nearest-neighbour geodesic connectors for outer-rim units
  const rimNodes = [
    { code: "MAR", lbl: "MAR", sub: "z=3.88", x: ax + 48,  y: ay + ah - 22, cls: 2, isOut: true },
    { code: "TUR", lbl: "TUR", sub: "z=2.32", x: ax + 216, y: ay + ah - 40, cls: 2 },
    { code: "GEO", lbl: "GEO", sub: "z=2.26", x: ax + 278, y: ay + ah - 86, cls: 1 },
    { code: "ARM", lbl: "ARM", sub: "z=2.40", x: ax + 282, y: ay + ah - 58, cls: 1 },
    { code: "LBN", lbl: "LBN", sub: "z=3.03", x: ax + 242, y: ay + ah - 18, cls: 2 },
    { code: "ISR", lbl: "ISR", sub: "z=2.73", x: ax + 284, y: ay + ah - 18, cls: 2 },
  ];
  const rnBy = Object.fromEntries(rimNodes.map(n => [n.code, n]));
  pdf.save(); pdf.strokeRGB(0.35, 0.35, 0.35); pdf.lineWidth(0.7); pdf.dash([2, 1.5]);
  // Key nearest-neighbour links
  pdf.line(rnBy.GEO.x, rnBy.GEO.y, rnBy.ARM.x, rnBy.ARM.y);
  pdf.line(rnBy.LBN.x, rnBy.LBN.y, rnBy.ISR.x, rnBy.ISR.y);
  pdf.line(rnBy.TUR.x, rnBy.TUR.y, rnBy.LBN.x, rnBy.LBN.y);
  pdf.line(rnBy.GEO.x - 16, rnBy.GEO.y - 4, ax + 206, ay + ah - 96); // toward Moldova/Ukraine
  pdf.line(rnBy.TUR.x - 15, rnBy.TUR.y - 4, ax + 166, ay + ah - 56); // toward ALB/GRE
  pdf.restore();

  // Draw crisp rounded/rectangular geographic callout badges for outer rim
  for (const n of rimNodes) {
    const bw = 34, bh = 18;
    pdf.fillRGB(...FILL58[n.cls]);
    pdf.strokeRGB(n.isOut ? 0.05 : 0.95, n.isOut ? 0.05 : 0.95, n.isOut ? 0.05 : 0.95);
    pdf.lineWidth(n.isOut ? 1.1 : 0.65);
    pdf.rect(n.x - bw / 2, n.y - bh / 2, bw, bh, "B");
    pdf.fillRGB(...TEXT58[n.cls]);
    pdf.text(n.lbl, n.x, n.y - 1.2, 6.2, { align: "center", bold: true });
    pdf.text(n.sub, n.x, n.y + 6.2, 5.1, { align: "center" });
  }
  // Compact top-left badges for Overseas West (5) & Ashkenazi Diaspora (1)
  pdf.fillRGB(...FILL58[0]); pdf.strokeRGB(0.4, 0.45, 0.5); pdf.lineWidth(0.5);
  pdf.rect(ax + 6, ay + 20, 92, 18, "B");
  pdf.fillRGB(0.1, 0.1, 0.1);
  pdf.text("Overseas West (n=5)", ax + 52, ay + 27.5, 5.8, { align: "center", bold: true });
  pdf.text("USA, CAN, QUE, AUS, NZL", ax + 52, ay + 34.8, 5.0, { align: "center" });

  pdf.fillRGB(...FILL58[3]); pdf.strokeRGB(0.1, 0.1, 0.1); pdf.lineWidth(0.6);
  pdf.rect(ax + 6, ay + 42, 74, 18, "B");
  pdf.fillRGB(0.98, 0.98, 0.98);
  pdf.text("ASH Diaspora", ax + 43, ay + 49.5, 5.8, { align: "center", bold: true });
  pdf.text("Outlier (z=6.87)", ax + 43, ay + 56.8, 5.0, { align: "center" });

  pdf.restore();
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("A. Expanded 58-Unit Circum-Mediterranean & Caucasus Frame (k=4)", ax + 5, ay + 11, 7.1, { bold: true });

  // Panel B: Outlier z-Score Shift Dumbbell Plot (z_53 -> z_58)
  const bx = 340, by = 38, bw = 146, bh = 276;
  pdf.fillRGB(1, 1, 1); pdf.strokeRGB(0.65, 0.65, 0.65); pdf.lineWidth(0.6);
  pdf.rect(bx, by, bw, bh, "B");
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("B. Outlier Score Shift (z53 -> z58)", bx + 6, by + 11, 7.1, { bold: true });

  const bml = bx + 30, bmr = bx + bw - 12, bmt = by + 28, bmb = by + bh - 34;
  const bpw = bmr - bml, bph = bmb - bmt;
  const maxZ = 8.6;
  const xz = z => bml + (z / maxZ) * bpw;

  // Grid + z=3.5 threshold
  pdf.strokeRGB(0.92, 0.92, 0.92); pdf.lineWidth(0.45);
  for (let zv = 0; zv <= 8; zv += 2) {
    pdf.line(xz(zv), bmt, xz(zv), bmb);
    pdf.fillRGB(0.3, 0.3, 0.3); pdf.text(String(zv), xz(zv), bmb + 10, 6.2, { align: "center" });
  }
  pdf.save(); pdf.strokeRGB(0.2, 0.2, 0.2); pdf.lineWidth(0.9); pdf.dash([3, 2]);
  pdf.line(xz(3.5), bmt - 4, xz(3.5), bmb);
  pdf.restore();
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("z=3.5", xz(3.5), bmt - 6, 5.6, { align: "center", bold: true });

  const rowsB = [...RES.outerTable].sort((a, b) => Math.max(b.z53 ?? 0, b.z58) - Math.max(a.z53 ?? 0, a.z58));
  const rowStep = bph / rowsB.length;
  rowsB.forEach((r, idx) => {
    const yy = bmt + (idx + 0.5) * rowStep;
    const isISR = r.code === "ISR";
    pdf.fillRGB(isISR ? 0.05 : 0.2, isISR ? 0.05 : 0.2, isISR ? 0.05 : 0.2);
    pdf.text(r.code, bml - 5, yy + 2.2, 6.4, { align: "right", bold: isISR || r.code === "ASH" || r.code === "MAR" });
    if (r.z53 !== null) {
      pdf.strokeRGB(isISR ? 0.1 : 0.45, isISR ? 0.1 : 0.45, isISR ? 0.1 : 0.45);
      pdf.lineWidth(isISR ? 1.5 : 0.9);
      pdf.line(xz(r.z53), yy, xz(r.z58), yy);
      // Open circle for z53
      pdf.fillRGB(1, 1, 1); pdf.strokeRGB(0.3, 0.3, 0.3); pdf.lineWidth(0.75);
      pdf.circle(xz(r.z53), yy, 2.6, "B");
    }
    // Filled circle for z58
    const out58 = r.z58 > 3.5;
    pdf.fillRGB(out58 ? 0.08 : 0.38, out58 ? 0.08 : 0.44, out58 ? 0.10 : 0.50);
    pdf.strokeRGB(0.08, 0.08, 0.08); pdf.lineWidth(0.6);
    pdf.circle(xz(r.z58), yy, isISR ? 3.2 : 2.7, "B");
    // Compact numeric label placed cleanly clear of open dots and the z=3.5 dashed line
    pdf.fillRGB(0.22, 0.22, 0.22);
    if (r.code === "ASH") {
      pdf.text(r.z58.toFixed(2), xz(r.z58) - 5, yy + 2.0, 5.4, { align: "right", bold: true });
    } else if (r.z53 === null && r.z58 < 3.5) {
      pdf.text(r.z58.toFixed(2), xz(r.z58) - 5, yy + 2.0, 5.4, { align: "right" });
    } else {
      const xLbl = Math.max(xz(r.z58), r.z53 !== null ? xz(r.z53) : 0) + 5;
      pdf.text(r.z58.toFixed(2), xLbl, yy + 2.0, 5.4, { bold: isISR });
    }
  });
  pdf.fillRGB(0.15, 0.15, 0.15);
  pdf.text("Robust MAD z-Score", bml + bpw / 2, bmb + 22, 6.5, { align: "center", bold: true });

  // Mini legend inside bottom of Panel B
  pdf.fillRGB(1, 1, 1); pdf.strokeRGB(0.3, 0.3, 0.3); pdf.lineWidth(0.7);
  pdf.circle(bml + 4, bmb + 30, 2.2, "B");
  pdf.fillRGB(0.2, 0.2, 0.2); pdf.text("z53 (53 units)", bml + 9, bmb + 32, 5.5);
  pdf.fillRGB(0.38, 0.44, 0.50); pdf.strokeRGB(0.1, 0.1, 0.1);
  pdf.circle(bml + 60, bmb + 30, 2.2, "B");
  pdf.fillRGB(0.2, 0.2, 0.2); pdf.text("z58 (58 units)", bml + 65, bmb + 32, 5.5);

  // Bottom full-width legend bar for Panel A
  const ly = ay + ah + 14;
  const legItems = [
    [0, "Latin/Roman West (n=38)", 18],
    [1, "Byzantine-Caucasus East (n=14: +GEO, ARM)", 128],
    [2, "Med.-Levantine Rim (n=5: TUR, LBN, ISR, ALB, MAR*)", 294],
    [3, "ASH (n=1)", 458],
  ];
  for (const [cls, txt, xx] of legItems) {
    pdf.fillRGB(...FILL58[cls]); pdf.strokeRGB(0.2, 0.2, 0.2); pdf.lineWidth(0.5);
    pdf.rect(xx, ly - 5.5, 8, 6.5, "B");
    pdf.fillRGB(0.12, 0.12, 0.12);
    pdf.text(txt, xx + 11, ly, 6.0);
  }
  pdf.fillRGB(0.4, 0.4, 0.4);
  pdf.text("*Note: At k=3, Christendom (52) separates from Rim (4) + Outliers (ASH z=6.87, MAR z=3.88); at k=4, West (38) and East+Caucasus (14) separate cleanly.", 18, ly + 11, 5.9);

  pdf.savePDF("paper/manuscript/figures/fig7_outer_rim_58.pdf");
}
