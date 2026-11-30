"""
Emit compact JS data payload (v5_payload.js) from v5_all_data.json + v4_extracted.json
for surgical embedding into atlas-taxonomy/index.html.
"""
import json
from pathlib import Path

RAW = Path(r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets")
V5 = RAW / "v5"
D = json.loads((V5 / "v5_all_data.json").read_text(encoding="utf-8"))
V4 = json.loads((V5 / "v4_extracted.json").read_text(encoding="utf-8"))

CORE = D["CORE_CODES"]
OUTER = D["OUTER_CODES"]
ALL = D["ALL_CODES"]
fst = D["FST_61"]
fst_idx = {c: i for i, c in enumerate(fst["codes"])}
N_fst = len(fst["codes"])

def fst_pair_int(a, b):
    i, j = fst_idx[a], fst_idx[b]
    if i > j: i, j = j, i
    idx = i * N_fst - (i * (i + 1)) // 2 + (j - i - 1)
    return int(fst["fstUpper"][idx]), int(fst["seUpper"][idx])

# 1. Core 56 GEN.F and GEN.E upper triangles
F_56, E_56 = [], []
for i in range(len(CORE)):
    for j in range(i + 1, len(CORE)):
        f, e = fst_pair_int(CORE[i], CORE[j])
        F_56.append(f); E_56.append(e)

# Check GEN.M provenance metadata from index.html or v4_extracted? Let's reconstruct GEN.M cleanly from v4's index.html line 2310!
import re
html = Path(r"c:\Users\bryce\GitHub\European Collective Atlas\atlas-taxonomy\index.html").read_text(encoding="utf-8")
m_gen = re.search(r"var GEN=(\{.*?\});\n", html)
gen_v4 = json.loads(m_gen.group(1))
GEN_M = dict(gen_v4["M"])
del GEN_M["IBA"]
GEN_M["CON"] = [0, 0, "Southern Cone weighted by population (Argentina 45M, Chile 19M): published autosomal ~72% European, ~24% Indigenous, ~4% African ancestry"]
GEN_M["BRA"] = [0, 0, "Brazil (213M): published autosomal mixture (~62% European, ~21% African, ~17% Indigenous ancestry)"]
GEN_M["AND"] = [0, 0, "Mesoamerica & Andes weighted by population (Mexico 128M, Colombia 51M, Peru 33M, Venezuela 28M): direct AADR admixed 1000G MXL/CLM/PEL plus published Venezuela admixture"]

GEN_56 = {
    "scale": fst["scale"],
    "snps": 276725,
    "nInd": fst["totalUniqueInd"],
    "nDirect": 26,
    "relFst": fst["reliability"]["sbFst"],
    "relSqrt": fst["reliability"]["sbSqrtFst"],
    "medSE": fst["reliability"]["medianSE"],
    "F": F_56,
    "E": E_56,
    "M": GEN_M,
}

# 2. Sub-national & blend infrastructure
BLEND = {
    "CON": {"Argentina": 45, "Chile": 19},
    "BRA": {"Brazil": 213},
    "AND": {"Mexico": 128, "Colombia": 51, "Peru": 33, "Venezuela": 28},
}

# Region-level overrides from Upgrade #2 (ESS + QoG EQI 2024 + Cavalli-Sforza ItalyData)
# Note v4 already had IDVOV for QUE etc.; preserve QUE and add ESS DE/IT/GB/UA overrides!
TRUSTOV = {c: D["TRUST_REG"][c] for c in ["NGR","RHI","SWA","BAV","NIT","MEZ","SAR","ENG","SCO","ULS","GAL","UKR"]}
CPIOV   = {c: D["CPI24_REG"][c] for c in ["NGR","RHI","SWA","BAV","NIT","MEZ","SAR"]}
IDVOV   = {c: D["IDV_REG"][c] for c in ["NGR","RHI","SWA","BAV","NIT","MEZ","SAR","ENG","SCO","ULS","GAL","UKR"] if D["IDV_REG"][c] is not None}
for k, v in V4.get("IDVOV", {}).items():
    if k not in IDVOV: IDVOV[k] = v
IDVMKOV = {c: D["IDVMK_REG"][c] for c in ["NGR","RHI","SWA","BAV","NIT","MEZ","SAR","ENG","SCO","ULS","GAL","UKR"] if D["IDVMK_REG"][c] is not None}
COUSOV  = {c: D["COUS_REG"][c] for c in ["NIT","MEZ","SAR"]}

# 3. PROTEIN24 & WDI_GERT & Clio/SCH1910
import pandas as pd
prot_df = pd.read_csv(V5 / "food" / "owid_protein_sources.csv")
NAME_TO_ISO3 = {
    "Iceland": "ISL", "Norway": "NOR", "Sweden": "SWE", "Finland": "FIN", "Denmark": "DNK",
    "Estonia": "EST", "Latvia": "LVA", "Lithuania": "LTU", "Russia": "RUS", "Belarus": "BLR",
    "Poland": "POL", "Ireland": "IRL", "United Kingdom": "GBR", "Netherlands": "NLD", "Belgium": "BEL",
    "Luxembourg": "LUX", "Germany": "DEU", "Czechia": "CZE", "Slovakia": "SVK", "Ukraine": "UKR",
    "France": "FRA", "Switzerland": "CHE", "Austria": "AUT", "Hungary": "HUN", "Romania": "ROU",
    "Moldova": "MDA", "Portugal": "PRT", "Spain": "ESP", "Italy": "ITA", "Slovenia": "SVN",
    "Croatia": "HRV", "Bosnia": "BIH", "Serbia": "SRB", "Montenegro": "MNE", "North Macedonia": "MKD",
    "Albania": "ALB", "Bulgaria": "BGR", "Greece": "GRC", "USA": "USA", "Canada": "CAN",
    "Australia": "AUS", "New Zealand": "NZL", "Israel": "ISR",
    "Argentina": "ARG", "Chile": "CHL", "Brazil": "BRA", "Mexico": "MEX", "Colombia": "COL", "Peru": "PER", "Venezuela": "VEN",
    "Turkey": "TUR", "Georgia": "GEO", "Armenia": "ARM", "Lebanon": "LBN", "Morocco": "MAR",
}
PROTEIN24 = {}
for cname, iso3 in NAME_TO_ISO3.items():
    s = prot_df[prot_df["Code"] == iso3].sort_values("Year").iloc[-1]
    vec = [float(s["Meat"]), float(s["Dairy"]) + float(s["Eggs"]), float(s["Fish and seafood"]), float(s["Plant protein"])]
    tot = sum(vec)
    PROTEIN24[cname] = [round(100 * x / tot, 1) for x in vec]

qog = pd.read_csv(RAW / "qog_std_cs_jan25.csv", low_memory=False)
WDI_GERT = {}
for cname, iso3 in NAME_TO_ISO3.items():
    s = qog[qog["ccodealp"] == iso3]
    if len(s) and pd.notna(s.iloc[0]["wdi_gert"]):
        WDI_GERT[cname] = round(float(s.iloc[0]["wdi_gert"]), 1)

# 4. ASJP 56x56 upper triangle (scaled * 10000 int) + dual sources
all_idx = {c: i for i, c in enumerate(ALL)}
ASJP56_U = []
for i in range(len(CORE)):
    for j in range(i + 1, len(CORE)):
        v = D["ASJP_MAT"][all_idx[CORE[i]]][all_idx[CORE[j]]]
        ASJP56_U.append(int(round(v * 10000)))

LEGLP_56 = {c: D["LEGLP"][c] for c in CORE}
RELWRP_56 = {c: {k: round(v, 4) for k, v in D["REL_WRP"][c].items()} if D["REL_WRP"][c] else None for c in CORE}
SCRCLDR_56 = {c: {k: round(v, 4) for k, v in D["SCR_CLDR"][c].items()} if D["SCR_CLDR"][c] else None for c in CORE}
ERA5_56 = {c: [round(D["ERA5_61"][c][k], 3) for k in ["tCold", "tWarm", "logP", "sRain"]] for c in CORE}
ARTWD_56 = {c: [round(x, 4) for x in D["ART_WD"][c]] if D["ART_WD"][c] else None for c in CORE}

# 5. EUROIBD (31 matched POPRES countries, upper triangle of mean_ibd_cm * 100 as int)
pop_labels = sorted(D["POPRES_TO_ATLAS"].keys())
pop_atlas = [D["POPRES_TO_ATLAS"][p] for p in pop_labels]
ibd_mat = D["EUROIBD"]["mean_ibd_cm"]
ibd_u = []
for i in range(len(pop_labels)):
    for j in range(i + 1, len(pop_labels)):
        cm = ibd_mat.get(pop_labels[i], {}).get(pop_labels[j])
        ibd_u.append(int(round(cm * 100)) if cm is not None and cm > 0 else 0)
EUROIBD_OBJ = {
    "codes": pop_atlas,
    "scale": 100,
    "mix": sorted([c for c in ["POL","SWE","DEN","IRL","NLD","BEL","POR","AUT","SLK","SLO","MAC","SCO","ULS"] if c in pop_atlas]),
    "u": ibd_u,
}

# 6. OUTER5 compact object (5 outer-rim units + fst/asjp cross-rows vs all 61)
OUTER5_ROWS = [r for r in D["R"] if r[0] in OUTER]
outer_fst = {}
outer_asjp = {}
for oc in OUTER:
    outer_fst[oc] = [0 if oc == ac else fst_pair_int(oc, ac)[0] for ac in ALL]
    outer_asjp[oc] = [0 if oc == ac else int(round(D["ASJP_MAT"][all_idx[oc]][all_idx[ac]] * 10000)) for ac in ALL]

OUTER5_OBJ = {
    "R": OUTER5_ROWS,
    "LEGC": {c: D["LEG_SUB"][c] for c in OUTER},
    "LEGLP": {c: D["LEGLP"][c] for c in OUTER},
    "REL": {c: {k: round(v, 4) for k, v in D["REL"][c].items()} for c in OUTER},
    "REL_WRP": {c: {k: round(v, 4) for k, v in D["REL_WRP"][c].items()} for c in OUTER},
    "LANG": {c: D["LANG_EXT"][c] for c in OUTER},
    "SCR_CLDR": {c: {k: round(v, 4) for k, v in D["SCR_CLDR"][c].items()} for c in OUTER},
    "ERA5": {c: [round(D["ERA5_61"][c][k], 3) for k in ["tCold", "tWarm", "logP", "sRain"]] for c in OUTER},
    "ART_WD": {c: [round(x, 4) for x in D["ART_WD"][c]] for c in OUTER},
    "HOL": {c: D["HOL_61"][c] for c in OUTER},
    "CAL": {c: D["CAL_61"][c] for c in OUTER},
    "UNIV": {c: D["UNIV_61"][c] for c in OUTER},
    "SCH1910": {c: D["SCH1910_61"][c] for c in OUTER if D["SCH1910_61"][c] is not None},
    "WDI_GERT": {c: D["TERT_61"][c] for c in OUTER if D["TERT_61"][c] is not None},
    "TRUST": {c: D["TRUST_REG"][c] for c in OUTER},
    "CPI24": {c: D["CPI24_REG"][c] for c in OUTER},
    "IDV": {c: D["IDV_REG"][c] for c in OUTER if D["IDV_REG"][c] is not None},
    "IDVMK": {c: D["IDVMK_REG"][c] for c in OUTER if D["IDVMK_REG"][c] is not None},
    "AUTSCH": {c: D["AUTSCH_REG"][c] for c in OUTER if D["AUTSCH_REG"][c] is not None},
    "KII19": {c: D["KII19_REG"][c] for c in OUTER},
    "COUS": {c: D["COUS_REG"][c] for c in OUTER if D["COUS_REG"][c] is not None},
    "FOOD": {c: D["FOOD_61"][c] for c in OUTER},
    "fst": outer_fst,
    "asjp": outer_asjp,
}

# 7. Updated FOODOF, BIOMES, POPC, CIT, HOL, CAL, UNIV, LEGC, LEGI, REL, LANG, LEX, LEXN, LMOFF, POPC
R_56 = [r for r in D["R"] if r[0] in CORE]
LEGC_56 = {c: D["LEG_SUB"][c] for c in CORE}
LEGI_56 = dict(V4["LEGI"])
del LEGI_56["IBA"]
LEGI_56["CON"] = ["civF", "Argentine Civil & Commercial Code 2015 (on Vélez Sarsfield 1869) and Chilean Código Civil 1855 (Bello), French-Spanish tradition"]
LEGI_56["BRA"] = ["civF", "Código Civil 2002, on Beviláqua's 1916 code (Portuguese-French-German synthesis)"]
LEGI_56["AND"] = ["civF", "Civil codes on the French, Spanish and Chilean (Bello) models (Mexico 1928, Colombia 1873, Peru 1984)"]
# Update civ -> civF/civG/civS tag inside existing LEGI descriptions:
for k in LEGI_56:
    dom = list(LEGC_56[k].keys())[0] if len(LEGC_56[k]) == 1 else "mixed"
    LEGI_56[k] = [dom, LEGI_56[k][1]]

BIOMES_56 = dict(V4["BIOMES"])
del BIOMES_56["IBA"]
BIOMES_56["CON"] = ["Patagonian steppe", "Pampas", "temperate broadleaf & mixed forests"]
BIOMES_56["BRA"] = ["Atlantic forests", "Cerrado", "Amazon"]
BIOMES_56["AND"] = ["Central American pine-oak & tropical moist", "Northern Andes"]

HOL_56 = {c: D["HOL_61"][c] for c in CORE}
CAL_56 = {c: D["CAL_61"][c] for c in CORE}
UNIV_56 = {c: D["UNIV_61"][c] for c in CORE if c in D["UNIV_61"]}

payload = {
    "R": R_56,
    "BLEND": BLEND,
    "BIOMES": BIOMES_56,
    "PROTEIN24": PROTEIN24,
    "WDI_GERT": WDI_GERT,
    "TRUSTOV": TRUSTOV,
    "CPIOV": CPIOV,
    "IDVOV": IDVOV,
    "IDVMKOV": IDVMKOV,
    "COUSOV": COUSOV,
    "LEGC": LEGC_56,
    "LEGI": LEGI_56,
    "HOL": HOL_56,
    "CAL": CAL_56,
    "UNIV": UNIV_56,
    "GEN": GEN_56,
    "DUAL": {
        "LEGLP": LEGLP_56,
        "REL_WRP": RELWRP_56,
        "SCR_CLDR": SCRCLDR_56,
        "ASJP_U": ASJP56_U,
        "ERA5": ERA5_56,
        "ART_WD": ARTWD_56,
    },
    "EUROIBD": EUROIBD_OBJ,
    "OUTER5": OUTER5_OBJ,
}

out_path = V5 / "v5_payload.json"
out_path.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
print(f"Wrote {out_path.name}: {out_path.stat().st_size:,} bytes")
