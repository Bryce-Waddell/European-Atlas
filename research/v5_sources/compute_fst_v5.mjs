import fs from 'fs';
import path from 'path';

const GENO = 'AADR/v66.p1_compatibility_HO.aadr.patch.PUB.geno';
const IND  = 'AADR/v66.p1_compatibility_HO.aadr.patch.PUB.ind';
const ANNO = 'AADR/v66.p1_compatibility_HO.aadr.PUB.anno';
const SNP  = 'AADR/v66.p1_compatibility_HO.aadr.patch.PUB.snp';
const OUT  = 'C:/Users/bryce/.gemini/antigravity/brain/3f3501e0-e0ae-4b98-9fc2-82815eed6c69/scratch/datasets/v5/fst_61x61.json';

const N_IND = 27594, N_SNP = 276725, REC_LEN = Math.ceil(N_SNP / 4), HDR_LEN = 48;
const fd = fs.openSync(GENO, 'r');

const indLines = fs.readFileSync(IND, 'utf8').trim().split(/\r?\n/).map(l => l.trim().split(/\s+/));
const annoLines = fs.readFileSync(ANNO, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map(l => l.split('\t'));
const chrArr = new Uint8Array(N_SNP);
fs.readFileSync(SNP, 'utf8').trim().split(/\r?\n/).forEach((l, i) => {
  chrArr[i] = parseInt(l.trim().split(/\s+/)[1], 10);
});

const genoCache = new Map();
function readInd(idx) {
  let g = genoCache.get(idx);
  if (g) return g;
  const buf = Buffer.allocUnsafe(REC_LEN);
  fs.readSync(fd, buf, 0, REC_LEN, HDR_LEN + idx * REC_LEN);
  g = new Uint8Array(N_SNP);
  let k = 0;
  for (let b = 0; b < REC_LEN; b++) {
    const v = buf[b];
    if (k < N_SNP) g[k++] = (v >> 6) & 3;
    if (k < N_SNP) g[k++] = (v >> 4) & 3;
    if (k < N_SNP) g[k++] = (v >> 2) & 3;
    if (k < N_SNP) g[k++] = v & 3;
  }
  genoCache.set(idx, g);
  return g;
}

function selectClean(pred) {
  const byIID = new Map();
  for (let i = 0; i < N_IND; i++) {
    const gid = indLines[i][0];
    if (!(gid.endsWith('.HO') || gid.endsWith('.DG'))) continue;
    if (!(annoLines[i][10] === '0' || annoLines[i][10] === '0.0' || annoLines[i][9].includes('Modern'))) continue;
    if (!pred(i, indLines[i], annoLines[i])) continue;
    const iid = annoLines[i][2];
    const snps = parseInt(annoLines[i][29], 10) || 0;
    if (snps < 150000) continue;
    const prev = byIID.get(iid);
    if (!prev || snps > prev.snps) byIID.set(iid, { idx: i, snps, gid });
  }
  const cand = Array.from(byIID.values()).sort((a, b) => b.snps - a.snps);
  const kept = [];
  for (const c of cand) {
    const g = readInd(c.idx);
    let het = 0, cal = 0;
    for (let s = 0; s < 30000; s++) if (g[s] !== 3) { cal++; if (g[s] === 1) het++; }
    if (het / cal < 0.05) continue;
    let rel = false;
    for (const prev of kept) {
      const gp = readInd(prev.idx);
      let ibs0 = 0, tot = 0;
      for (let s = 0; s < 30000; s++) if (g[s] !== 3 && gp[s] !== 3) { tot++; if (Math.abs(g[s] - gp[s]) === 2) ibs0++; }
      if (ibs0 / tot < 0.012) { rel = true; break; }
    }
    if (!rel) kept.push(c);
  }
  const nHO = kept.filter(x => x.gid.endsWith('.HO')).length;
  const nDG = kept.filter(x => x.gid.endsWith('.DG')).length;
  return { idxs: kept.map(x => x.idx), nHO, nDG, droppedRel: cand.length - kept.length };
}

const POOL_DEFS = {
  Icelandic:      ['Icelandic', (i,ind) => ind[2]==='Icelandic'],
  Norwegian:      ['Norwegian (Bergen)', (i,ind) => ind[2]==='Norwegian'],
  Finnish:        ['Finnish (1000G FIN + HO)', (i,ind) => ind[2]==='FIN' || ind[2]==='Finnish'],
  Estonian:       ['Estonian', (i,ind) => ind[2]==='Estonian'],
  Lithuanian:     ['Lithuanian (Kaunas)', (i,ind) => ind[2]==='Lithuanian'],
  Russian:        ['Russian (10 European oblasts)', (i,ind) => ind[2]==='Russian'],
  Belarusian:     ['Belarusian', (i,ind) => ind[2]==='Belarusian'],
  Scottish:       ['Scottish (Argyll)', (i,ind) => ind[2]==='Scottish'],
  Orcadian:       ['Orcadian (Orkney)', (i,ind,a) => ind[2]==='Orcadian' || (ind[2]==='GBR' && a[15].includes('Orkney'))],
  English:        ['English (1000G GBR England + HO)', (i,ind,a) => ind[2]==='English' || (ind[2]==='GBR' && !a[15].includes('Orkney'))],
  CEU:            ['NW European-American (1000G CEU)', (i,ind) => ind[2]==='CEU'],
  Czech:          ['Czech', (i,ind) => ind[2]==='Czech'],
  Ukrainian:      ['Ukrainian (HO + North)', (i,ind) => ind[2]==='Ukrainian' || ind[2]==='Ukrainian_North'],
  French:         ['French (HGDP + regional HO)', (i,ind) => ind[2]==='French'],
  Hungarian:      ['Hungarian', (i,ind) => ind[2]==='Hungarian'],
  Romanian:       ['Romanian (Apuseni & Gorj)', (i,ind) => ind[2]==='Romanian'],
  Moldavian:      ['Moldovan (Kaplani)', (i,ind) => ind[2]==='Moldavian'],
  Spanish:        ['Mainland Spanish (1000G IBS + HO, excl. Balearics)', (i,ind,a) => (ind[2]==='IBS' || ind[2]==='Spanish') && !a[15].includes('Eivissa') && !a[15].includes('Balear')],
  Italian_North:  ['North Italian (Piedmont–Veneto–Emilia–Lombardy)', (i,ind) => ind[2]==='Italian_North'],
  Italian_South:  ['South Italian & Sicilian (Campania–Apulia–Calabria–Sicily)', (i,ind) => ind[2]==='Italian_South' || ind[2]==='Sicilian'],
  Sardinian:      ['Sardinian', (i,ind) => ind[2]==='Sardinian'],
  Croatian:       ['Croatian (Split)', (i,ind) => ind[2]==='Croatian'],
  Bosnian:        ['Bosnia-Herzegovina (HO)', (i,ind) => ind[2]==='Bosnian_Serb'],
  Serbian:        ['Serbian', (i,ind) => ind[2]==='Serbian_Serb'],
  Montenegrin:    ['Montenegrin', (i,ind) => ind[2]==='Montenegrin_Serb'],
  Albanian:       ['Albanian (Tirana)', (i,ind) => ind[2]==='Albanian'],
  Bulgarian:      ['Bulgarian (Plovdiv)', (i,ind) => ind[2]==='Bulgarian'],
  Greek:          ['Greek (Thessaloniki, Athens & Crete)', (i,ind) => ind[2]==='Greek' || ind[2]==='Greek_WGA' || ind[2]==='Greek_Crete'],
  Ashkenazi:      ['Ashkenazi Jewish', (i,ind) => ind[2]==='Jew_Ashkenazi'],
  SephardiMizrahi:['Sephardic & Mizrahi Jewish (8 AADR groups)', (i,ind) => ['Jew_Moroccan','Jew_Libyan','Jew_Tunisian','Jew_Turkish','Jew_Iraqi','Jew_Iranian','Jew_Yemenite','Jew_Georgian'].includes(ind[2])],
  Palestinian:    ['Palestinian', (i,ind) => ind[2]==='Palestinian'],
  Bedouin:        ['BedouinA', (i,ind) => ind[2]==='BedouinA'],
  Druze:          ['Druze', (i,ind) => ind[2]==='Druze'],
  Lebanese:       ['Lebanese (HO)', (i,ind) => ind[2]==='Lebanese' || ind[2]==='Lebanese_Christian' || ind[2]==='Lebanese_Muslim'],
  Moroccan:       ['Moroccan (HO)', (i,ind) => ind[2]==='Moroccan' || ind[2]==='Berber'],
  Turkish:        ['Turkish (HO)', (i,ind) => ind[2]==='Turkish'],
  Georgian:       ['Georgian (HO)', (i,ind) => ind[2]==='Georgian'],
  Armenian:       ['Armenian (HO)', (i,ind) => ind[2]==='Armenian'],
  MXL:            ['Mexican-ancestry (1000G MXL)', (i,ind) => ind[2]==='MXL'],
  CLM:            ['Colombian (1000G CLM)', (i,ind) => ind[2]==='CLM'],
  PEL:            ['Peruvian (1000G PEL)', (i,ind) => ind[2]==='PEL'],
  PUR:            ['Puerto Rican (1000G PUR)', (i,ind) => ind[2]==='PUR'],
  ASW:            ['African-American (1000G ASW + HO)', (i,ind) => ind[2]==='ASW' || ind[2]==='AfricanAmericans'],
  ACB:            ['Afro-Caribbean (1000G ACB)', (i,ind) => ind[2]==='ACB'],
  YRI:            ['West African (1000G YRI)', (i,ind) => ind[2]==='YRI'],
  Amerindian:     ['Indigenous Americas', (i,ind) => ['Mayan','Zapotec','Mixe','Quechua','Karitiana','Piapoco','Pima'].includes(ind[2])],
  EastAsian:      ['East Asian (1000G CHB + CHS)', (i,ind) => ind[2]==='CHB' || ind[2]==='CHS'],
  SouthAsian:     ['South Asian (1000G GIH + PJL)', (i,ind) => ind[2]==='GIH' || ind[2]==='PJL'],
  AboriginalAus:  ['Indigenous Australian', (i,ind) => ind[2]==='Australian'],
  Austronesian:   ['Austronesian (Ami + Atayal)', (i,ind) => ind[2]==='Ami' || ind[2]==='Atayal'],
  Papuan:         ['Papuan', (i,ind) => ind[2]==='Papuan'],
};

const pools = {};
for (const [k, [label, pred]] of Object.entries(POOL_DEFS)) {
  const sel = selectClean(pred);
  const p = new Float64Array(N_SNP);
  const v = new Float64Array(N_SNP);
  const nArr = new Int32Array(N_SNP);
  const cArr = new Float64Array(N_SNP);
  for (const idx of sel.idxs) {
    const g = readInd(idx);
    for (let s = 0; s < N_SNP; s++) { const x = g[s]; if (x !== 3) { cArr[s] += x; nArr[s] += 2; } }
  }
  for (let s = 0; s < N_SNP; s++) {
    const n = nArr[s];
    if (n >= 2) { const pf = cArr[s] / n; p[s] = pf; v[s] = pf * (1 - pf) / (n - 1); }
    else { p[s] = NaN; v[s] = NaN; }
  }
  pools[k] = { label, nInd: sel.idxs.length, nHO: sel.nHO, nDG: sel.nDG, droppedRel: sel.droppedRel, p, v };
  if (['Turkish','Georgian','Armenian','Lebanese','Moroccan'].includes(k)) {
    console.log('Outer pool', k, 'nInd=', sel.idxs.length, 'nHO=', sel.nHO, 'nDG=', sel.nDG, 'droppedRel=', sel.droppedRel);
  }
}

const BRA_W = { Spanish: 0.68, YRI: 0.21, Amerindian: 0.11 };
const CON_W = (function(){
  const w = {}, add = (k, v) => { w[k] = (w[k]||0) + v; }, tot = 64;
  add('Italian_North', 45/tot*.40); add('Spanish', 45/tot*.39); add('Amerindian', 45/tot*.18); add('YRI', 45/tot*.03);
  add('Spanish', 19/tot*.53); add('Amerindian', 19/tot*.44); add('YRI', 19/tot*.03);
  return w;
})();
const AND_W = (function(){
  const w = {}, add = (k, v) => { w[k] = (w[k]||0) + v; }, tot = 240;
  add('MXL', 128/tot); add('CLM', 51/tot); add('PEL', 33/tot);
  add('Spanish', 28/tot*.55); add('Amerindian', 28/tot*.28); add('YRI', 28/tot*.17);
  return w;
})();

const REGION_SPECS = [
  ['ISL', true,  {Icelandic:1}, 'Direct AADR sample: Icelandic'],
  ['NOR', true,  {Norwegian:1}, 'Direct AADR sample: Norwegian (Bergen)'],
  ['SWE', false, {Norwegian:.75, CEU:.15, Estonian:.10}, 'Stated mixture: 75% Norwegian, 15% CEU, 10% Estonian'],
  ['FIN', true,  {Finnish:1}, 'Direct AADR sample: Finnish (1000G FIN + HO)'],
  ['DEN', false, {Norwegian:.55, CEU:.45}, 'Stated mixture: 55% Norwegian, 45% CEU'],
  ['EST', true,  {Estonian:1}, 'Direct AADR sample: Estonian'],
  ['LAT', false, {Lithuanian:.50, Estonian:.50}, 'Stated mixture: 50% Lithuanian, 50% Estonian'],
  ['LIT', true,  {Lithuanian:1}, 'Direct AADR sample: Lithuanian (Kaunas)'],
  ['RUS', true,  {Russian:1}, 'Direct AADR sample: Russian across 10 European oblasts'],
  ['BLR', true,  {Belarusian:1}, 'Direct AADR sample: Belarusian'],
  ['POL', false, {Czech:.40, Belarusian:.35, Ukrainian:.25}, 'Stated mixture: 40% Czech, 35% Belarusian, 25% Ukrainian'],
  ['IRL', false, {English:.55, Orcadian:.25, Scottish:.20}, 'Stated mixture: 55% English, 25% Orcadian, 20% Scottish (Argyll)'],
  ['ULS', false, {English:.45, Orcadian:.30, Scottish:.25}, 'Stated mixture: 45% English, 30% Orcadian, 25% Scottish (Argyll)'],
  ['SCO', false, {Orcadian:.40, Scottish:.30, English:.30}, 'Stated mixture: 40% Orcadian, 30% Scottish (Argyll), 30% English'],
  ['ENG', true,  {English:1}, 'Direct AADR sample: English'],
  ['NLD', false, {CEU:.65, Norwegian:.20, English:.15}, 'Stated mixture: 65% CEU, 20% Norwegian, 15% English'],
  ['BEL', false, {French:.55, CEU:.45}, 'Stated mixture: 55% French, 45% CEU'],
  ['LUX', false, {French:.50, CEU:.35, Czech:.15}, 'Stated mixture: 50% French, 35% CEU, 15% Czech'],
  ['NGR', false, {CEU:.55, Norwegian:.25, Czech:.20}, 'Stated mixture: 55% CEU, 25% Norwegian, 20% Czech'],
  ['RHI', false, {CEU:.50, French:.35, Czech:.15}, 'Stated mixture: 50% CEU, 35% French, 15% Czech'],
  ['SWA', false, {French:.35, CEU:.30, Czech:.20, Italian_North:.15}, 'Stated mixture: 35% French, 30% CEU, 20% Czech, 15% North Italian'],
  ['BAV', false, {Czech:.35, CEU:.30, French:.20, Italian_North:.15}, 'Stated mixture: 35% Czech, 30% CEU, 20% French, 15% North Italian'],
  ['BOH', true,  {Czech:1}, 'Direct AADR sample: Czech'],
  ['SLK', false, {Czech:.45, Hungarian:.30, Ukrainian:.25}, 'Stated mixture: 45% Czech, 30% Hungarian, 25% Ukrainian'],
  ['GAL', false, {Ukrainian:.70, Czech:.20, Hungarian:.10}, 'Stated mixture: 70% Ukrainian, 20% Czech, 10% Hungarian'],
  ['UKR', true,  {Ukrainian:1}, 'Direct AADR sample: Ukrainian'],
  ['FRA', true,  {French:1}, 'Direct AADR sample: French'],
  ['SUI', false, {French:.45, Italian_North:.30, CEU:.25}, 'Stated mixture: 45% French, 30% North Italian, 25% CEU'],
  ['AUT', false, {Czech:.35, CEU:.25, Hungarian:.20, Italian_North:.20}, 'Stated mixture: 35% Czech, 25% CEU, 20% Hungarian, 20% North Italian'],
  ['HUN', true,  {Hungarian:1}, 'Direct AADR sample: Hungarian'],
  ['ROM', true,  {Romanian:1}, 'Direct AADR sample: Romanian'],
  ['MOL', true,  {Moldavian:1}, 'Direct AADR sample: Moldovan'],
  ['POR', false, {Spanish:.95, Moroccan:.05}, 'Stated mixture: 95% Spanish, 5% Moroccan'],
  ['ESP', true,  {Spanish:1}, 'Direct AADR sample: Spanish'],
  ['NIT', true,  {Italian_North:1}, 'Direct AADR sample: North Italian'],
  ['MEZ', true,  {Italian_South:1}, 'Direct AADR sample: South Italian & Sicilian'],
  ['SAR', true,  {Sardinian:1}, 'Direct AADR sample: Sardinian'],
  ['SLO', false, {Croatian:.50, Czech:.30, Italian_North:.20}, 'Stated mixture: 50% Croatian, 30% Czech, 20% North Italian'],
  ['CRO', true,  {Croatian:1}, 'Direct AADR sample: Croatian'],
  ['BOS', true,  {Bosnian:1}, 'Direct AADR sample: Bosnia-Herzegovina'],
  ['SRB', true,  {Serbian:1}, 'Direct AADR sample: Serbian'],
  ['MNE', true,  {Montenegrin:1}, 'Direct AADR sample: Montenegrin'],
  ['MAC', false, {Bulgarian:.45, Greek:.25, Serbian:.20, Albanian:.10}, 'Stated mixture'],
  ['ALB', true,  {Albanian:1}, 'Direct AADR sample: Albanian'],
  ['BUL', true,  {Bulgarian:1}, 'Direct AADR sample: Bulgarian'],
  ['GRE', true,  {Greek:1}, 'Direct AADR sample: Greek'],
  ['USA', false, {CEU:.52, Italian_North:.04, Czech:.03, MXL:.14, PUR:.05, ASW:.13, EastAsian:.03, SouthAsian:.03, Amerindian:.02, Lebanese:.01}, 'US 2020 Census'],
  ['CAN', false, {CEU:.45, English:.15, Ukrainian:.04, Italian_North:.03, SouthAsian:.09, EastAsian:.09, Amerindian:.05, ACB:.05, Lebanese:.025, CLM:.025}, 'English Canada 2021 Census'],
  ['QUE', false, {French:.76, English:.06, Moroccan:.03, Lebanese:.03, ACB:.05, EastAsian:.04, CLM:.03}, 'Québec 2021 Census'],
  ['AUS', false, {English:.55, CEU:.10, Italian_North:.04, Greek:.03, EastAsian:.10, SouthAsian:.08, Lebanese:.04, AboriginalAus:.04, Austronesian:.02}, 'Australia 2021 Census'],
  ['NZL', false, {English:.55, CEU:.12, EastAsian:.09, SouthAsian:.08, Austronesian:.12, Papuan:.04}, 'New Zealand 2023 Census'],
  ['ISR', false, {Ashkenazi:.36, SephardiMizrahi:.37, Palestinian:.17, Bedouin:.02, Druze:.02, Russian:.06}, 'Israel CBS 2024'],
  ['CON', false, CON_W, 'Southern Cone (Argentina + Chile, 64M): published autosomal mixtures'],
  ['BRA', false, BRA_W, 'Brazil (213M): published autosomal meta-analysis (Moura et al. 2015: 68% EUR, 21% AFR, 11% NAM)'],
  ['AND', false, AND_W, 'Mesoamerica & Andes (Mexico, Colombia, Peru, Venezuela, 240M): direct 1000G MXL/CLM/PEL + Castro de Guerra 2011'],
  ['ASH', true,  {Ashkenazi:1}, 'Direct AADR sample: Ashkenazi Jewish'],
  ['TUR', true,  {Turkish:1}, 'Direct AADR sample: Turkish'],
  ['GEO', true,  {Georgian:1}, 'Direct AADR sample: Georgian'],
  ['ARM', true,  {Armenian:1}, 'Direct AADR sample: Armenian'],
  ['LBN', true,  {Lebanese:1}, 'Direct AADR sample: Lebanese'],
  ['MAR', true,  {Moroccan:1}, 'Direct AADR sample: Moroccan + Berber'],
];

const CODES = REGION_SPECS.map(x => x[0]);
const N = CODES.length;
const regP = {};
for (const [u, direct, wMap] of REGION_SPECS) {
  const sum = Object.values(wMap).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-9) throw new Error('Weights do not sum to 1 for ' + u + ': ' + sum);
  const arr = new Float64Array(N_SNP);
  const ents = Object.entries(wMap);
  for (let s = 0; s < N_SNP; s++) {
    let val = 0, ok = true;
    for (const [pk, w] of ents) {
      const pv = pools[pk].p[s];
      if (pv !== pv) { ok = false; break; }
      val += w * pv;
    }
    arr[s] = ok ? val : NaN;
  }
  regP[u] = arr;
}

const fstUpper = [], seUpper = [];
const oddVec = [], evenVec = [], oddSqrt = [], evenSqrt = [];

const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const ui = CODES[i], pi = regP[ui], wi = REGION_SPECS[i][2];
  for (let j = i + 1; j < N; j++) {
    const uj = CODES[j], pj = regP[uj], wj = REGION_SPECS[j][2];
    const pkSet = new Set([...Object.keys(wi), ...Object.keys(wj)]);
    const diffSq = [], prod2 = [], pVs = [];
    for (const pk of pkSet) {
      const a = wi[pk] || 0, b = wj[pk] || 0;
      diffSq.push((a - b) * (a - b));
      prod2.push(2 * a * b);
      pVs.push(pools[pk].v);
    }
    const np = pVs.length;
    const numC = new Float64Array(23), denC = new Float64Array(23);
    for (let s = 0; s < N_SNP; s++) {
      const pa = pi[s], pb = pj[s];
      if (pa !== pa || pb !== pb) continue;
      let vSub = 0, vAdd = 0;
      for (let q = 0; q < np; q++) {
        const vk = pVs[q][s];
        vSub += diffSq[q] * vk;
        vAdd += prod2[q] * vk;
      }
      const d = pa * (1 - pb) + pb * (1 - pa) + vAdd;
      if (d <= 0) continue;
      const num = (pa - pb) * (pa - pb) - vSub;
      const ch = chrArr[s];
      numC[ch] += num; denC[ch] += d;
    }
    let NN = 0, D = 0, nO = 0, dO = 0, nE = 0, dE = 0;
    for (let c = 1; c <= 22; c++) {
      NN += numC[c]; D += denC[c];
      if (c & 1) { nO += numC[c]; dO += denC[c]; }
      else { nE += numC[c]; dE += denC[c]; }
    }
    const est = Math.max(0, NN / D);
    let jkVar = 0;
    for (let c = 1; c <= 22; c++) {
      const hj = D / denC[c];
      const est_j = (NN - numC[c]) / (D - denC[c]);
      const pseudo = hj * (NN / D) - (hj - 1) * est_j;
      jkVar += (pseudo - NN / D) * (pseudo - NN / D) / (hj - 1);
    }
    const se = Math.sqrt(jkVar / 22);
    fstUpper.push(Math.round(est * 1e5));
    seUpper.push(Math.max(1, Math.round(se * 1e5)));
    const fO = Math.max(0, nO / dO), fE = Math.max(0, nE / dE);
    oddVec.push(fO); evenVec.push(fE);
    oddSqrt.push(Math.sqrt(fO)); evenSqrt.push(Math.sqrt(fE));
  }
}

function corr(a, b) {
  let ma = 0, mb = 0; for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length; mb /= a.length;
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < a.length; i++) { x += (a[i]-ma)*(b[i]-mb); y += (a[i]-ma)**2; z += (b[i]-mb)**2; }
  return x / Math.sqrt(y * z);
}

const rFst = corr(oddVec, evenVec), rSqrt = corr(oddSqrt, evenSqrt);
const poolSummary = {};
let totalUniqueInd = 0;
for (const [k, v] of Object.entries(pools)) {
  poolSummary[k] = { label: v.label, n: v.nInd, nHO: v.nHO, nDG: v.nDG, droppedRel: v.droppedRel };
  totalUniqueInd += v.nInd;
}
const regionMeta = {};
for (const [u, direct, wMap, note] of REGION_SPECS) {
  const n = direct ? pools[Object.keys(wMap)[0]].nInd : 0;
  regionMeta[u] = { direct, n, note };
}

const outObj = {
  source: 'AADR v66.p1 compatibility_HO (276,725 autosomal SNPs)',
  nRegions: N,
  totalUniqueInd,
  reliability: {
    oddEvenFst: +rFst.toFixed(5),
    sbFst: +(2*rFst/(1+rFst)).toFixed(5),
    oddEvenSqrtFst: +rSqrt.toFixed(5),
    sbSqrtFst: +(2*rSqrt/(1+rSqrt)).toFixed(5),
    medianSE: seUpper.slice().sort((a,b)=>a-b)[Math.floor(seUpper.length/2)] / 1e5,
  },
  codes: CODES,
  scale: 1e5,
  fstUpper,
  seUpper,
  regions: regionMeta,
  pools: poolSummary
};
fs.writeFileSync(OUT, JSON.stringify(outObj));
fs.closeSync(fd);
console.log('Wrote', OUT, 'in', ((Date.now() - t0) / 1000).toFixed(2), 's');
console.log('Reliability:', outObj.reliability);
