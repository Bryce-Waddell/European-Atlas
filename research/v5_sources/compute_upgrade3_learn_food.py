import json
import pandas as pd
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

RAW = Path(r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets")
V5 = RAW / "v5"

STATES = {
    "Iceland": "ISL", "Norway": "NOR", "Sweden": "SWE", "Finland": "FIN", "Denmark": "DNK",
    "Estonia": "EST", "Latvia": "LVA", "Lithuania": "LTU", "Russia": "RUS", "Belarus": "BLR",
    "Poland": "POL", "Ireland": "IRL", "United Kingdom": "GBR", "Netherlands": "NLD", "Belgium": "BEL",
    "Luxembourg": "LUX", "Germany": "DEU", "Czechia": "CZE", "Slovakia": "SVK", "Ukraine": "UKR",
    "France": "FRA", "Switzerland": "CHE", "Austria": "AUT", "Hungary": "HUN", "Romania": "ROU",
    "Moldova": "MDA", "Portugal": "PRT", "Spain": "ESP", "Italy": "ITA", "Slovenia": "SVN",
    "Croatia": "HRV", "Bosnia": "BIH", "Serbia": "SRB", "Montenegro": "MNE", "North Macedonia": "MKD",
    "Albania": "ALB", "Bulgaria": "BGR", "Greece": "GRC", "USA": "USA", "Canada": "CAN",
    "Australia": "AUS", "New Zealand": "NZL", "Israel": "ISR", "Mexico": "MEX", "Brazil": "BRA",
    "Argentina": "ARG", "Colombia": "COL", "Peru": "PER", "Venezuela": "VEN", "Chile": "CHL",
    "Turkey": "TUR", "Georgia": "GEO", "Armenia": "ARM", "Lebanon": "LBN", "Morocco": "MAR",
}
ISO_TO_NAME = {v: k for k, v in STATES.items()}

# 1. Inspect owid_literacy.csv around 1880-1925
lit = pd.read_csv(RAW / "owid_literacy.csv")
lit_sub = lit[lit["Code"].isin(ISO_TO_NAME.keys())]
print("=== HISTORICAL LITERACY COVERAGE (nearest to 1910 in 1880-1935) ===")
lit_res = {}
for iso3, name in ISO_TO_NAME.items():
    sub = lit_sub[(lit_sub["Code"] == iso3) & (lit_sub["Year"] >= 1875) & (lit_sub["Year"] <= 1939)].copy()
    if len(sub):
        sub["dist"] = (sub["Year"] - 1910).abs()
        best = sub.sort_values("dist").iloc[0]
        lit_res[name] = {"yr": int(best["Year"]), "val": round(float(best["Literacy rate"]), 1)}
    else:
        lit_res[name] = None
found_n = sum(1 for v in lit_res.values() if v is not None)
print(f"Found historical literacy (1875-1939) for {found_n}/55 states:")
for nm, v in lit_res.items():
    if v is not None:
        print(f"  {nm:16s}: {v['val']:5.1f}% ({v['yr']})")
    else:
        print(f"  {nm:16s}: MISSING in 1875-1939")

# 2. Check Barro-Lee / OWID 1910 schooling for 5 outer-rim states too
sch = pd.read_csv(RAW / "owid_schooling_lr.csv")
print("\n=== OWID 1910 SCHOOLING OUTER-RIM & MISSING EUROPE ===")
for iso3, nm in ISO_TO_NAME.items():
    sub = sch[(sch["Code"] == iso3) & (sch["Year"] == 1910)]
    if len(sub) and nm in ["Turkey", "Georgia", "Armenia", "Lebanon", "Morocco", "Estonia", "Latvia", "Lithuania", "Belarus", "Moldova", "Ukraine", "Slovakia", "Slovenia", "Croatia", "Bosnia", "Montenegro", "North Macedonia"]:
        print(f"  {nm:16s}: {float(sub['Average years of schooling'].iloc[0]):.2f}y (1910)")

# 3. Inspect Clio Infra Average Years of Education xlsx
def read_clio_xlsx(path):
    with zipfile.ZipFile(path) as zf:
        ss = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root:
                ss.append("".join(t.text or "" for t in si.iter() if t.tag.endswith("}t")))
        # List sheets
        wb = ET.fromstring(zf.read("xl/workbook.xml"))
        sheets = [s.attrib.get("name") for s in wb.iter() if s.tag.endswith("}sheet")]
        print(path.name, "sheets:", sheets)
        for sname in ["xl/worksheets/sheet2.xml", "xl/worksheets/sheet1.xml"]:
            if sname in zf.namelist():
                sr = ET.fromstring(zf.read(sname))
                rows = []
                for row in list(sr.iter())[:]:
                    if row.tag.endswith("}row"):
                        vals = []
                        for c in row:
                            t = c.attrib.get("t")
                            v_el = next((ch for ch in c if ch.tag.endswith("}v")), None)
                            if v_el is None:
                                vals.append("")
                            elif t == "s":
                                vals.append(ss[int(v_el.text)])
                            else:
                                vals.append(v_el.text)
                        rows.append(vals)
                        if len(rows) >= 8:
                            break
                print(" ", sname, "sample:", rows[:4])

read_clio_xlsx(RAW / "clio_edu.xlsx")

# 4. Process OWID Protein Sources (latest available 2021-2023 mean per country)
prot = pd.read_csv(V5 / "food" / "owid_protein_sources.csv")
print("\n=== OWID PROTEIN SOURCES (2020-2023) ===")
p_sub = prot[(prot["Code"].isin(ISO_TO_NAME.keys())) & (prot["Year"] >= 2020)]
prot_out = {}
for iso3, nm in ISO_TO_NAME.items():
    s = p_sub[p_sub["Code"] == iso3].sort_values("Year")
    if len(s):
        last = s.iloc[-1]
        meat = float(last["Meat"])
        dairy_eggs = float(last["Dairy"]) + float(last["Eggs"])
        fish = float(last["Fish and seafood"])
        plant = float(last["Plant protein"])
        tot = meat + dairy_eggs + fish + plant
        prot_out[nm] = {
            "yr": int(last["Year"]),
            "vec": [round(100 * meat / tot, 1), round(100 * dairy_eggs / tot, 1), round(100 * fish / tot, 1), round(100 * plant / tot, 1)],
        }
print(f"Protein coverage: {len(prot_out)}/55 states")
missing_prot = [nm for nm in STATES if nm not in prot_out]
if missing_prot:
    print("Missing protein:", missing_prot)
for nm in ["Iceland", "Norway", "Portugal", "Spain", "France", "Germany", "Poland", "Russia", "Greece", "USA", "Argentina", "Brazil", "Turkey", "Georgia", "Armenia", "Lebanon", "Morocco"]:
    if nm in prot_out:
        print(f"  {nm:16s} ({prot_out[nm]['yr']}): meat={prot_out[nm]['vec'][0]:4.1f} dairy+egg={prot_out[nm]['vec'][1]:4.1f} fish={prot_out[nm]['vec'][2]:4.1f} plant={prot_out[nm]['vec'][3]:4.1f}")

# 5. Also check owid_olive_oil.csv, owid_fat.csv, owid_trust.csv, owid_cpi.csv, idv_prepared.csv, Schwartz.json, alldata.csv for the 5 outer-rim states!
print("\n=== OUTER-RIM COVERAGE IN EXISTING CACHED DATASETS ===")
outer_iso = ["TUR", "GEO", "ARM", "LBN", "MAR"]
outer_names = ["Turkey", "Georgia", "Armenia", "Lebanon", "Morocco"]
tr_df = pd.read_csv(RAW / "owid_trust.csv")
print("Trust outer:", tr_df[tr_df["Code"].isin(outer_iso)].sort_values("Year").groupby("Entity").tail(1).to_dict("records"))
cpi_df = pd.read_csv(RAW / "owid_cpi.csv")
print("CPI 2024 outer:", cpi_df[(cpi_df["Code"].isin(outer_iso)) & (cpi_df["Year"] == 2024)].to_dict("records"))
idv_df = pd.read_csv(RAW / "idv_prepared.csv")
print("IDV outer:", idv_df[idv_df["Code"].isin(outer_iso)].to_dict("records") if "Code" in idv_df.columns else idv_df[idv_df.iloc[:,0].isin(outer_names)].to_dict("records"))
sch_data = json.loads((RAW / "Schwartz.json").read_text(encoding="utf-8"))
print("Schwartz sample keys/type:", type(sch_data), len(sch_data))
alld = pd.read_csv(RAW / "alldata.csv")
if "isocode" in alld.columns or "wbcode" in alld.columns:
    cc = "isocode" if "isocode" in alld.columns else "wbcode"
    cols = [c for c in ["country", cc, "kii", "consang", "bit_consang"] if c in alld.columns]
    print("Schulz alldata outer:", alld[alld[cc].isin(outer_iso)][cols].to_dict("records"))

oo_df = pd.read_csv(RAW / "owid_olive_oil.csv")
print("Olive oil outer (2013):", oo_df[(oo_df["Code"].isin(outer_iso)) & (oo_df["Year"] == 2013)].to_dict("records"))
fat_df = pd.read_csv(RAW / "owid_fat.csv")
print("Fat outer (2013):", fat_df[(fat_df["Code"].isin(outer_iso)) & (fat_df["Year"] == 2013)].to_dict("records"))

out = {"lit_hist": lit_res, "protein": prot_out}
(V5 / "upgrade3_learn_food.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
