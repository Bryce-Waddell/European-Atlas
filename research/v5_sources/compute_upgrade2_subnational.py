import json
import pandas as pd
from pathlib import Path

RAW = Path(r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets")
V5 = RAW / "v5"
ER_PATH = RAW / "schulz2019" / "Z_ReplicationData" / "02_EuropeanRegions" / "EuropeanRegions.dta"
IT_PATH = RAW / "schulz2019" / "Z_ReplicationData" / "03_ItalianRegions" / "ItalyData.dta"

er = pd.read_stata(ER_PATH, columns=["cntry", "region_name", "FirstCousin", "ppltrst", "individualism", "essround"], convert_categoricals=False)
for col in ["FirstCousin", "ppltrst", "individualism"]:
    er[col] = pd.to_numeric(er[col], errors="coerce")
print("Loaded ESS EuropeanRegions:", er.shape)

DE_MAP = {
    "NGR": {"Schleswig-Holstein", "Hamburg", "Bremen", "Niedersachsen", "Hessen", "Mecklenburg-Vorpommern", "Brandenburg", "Berlin", "Sachsen-Anhalt", "Thueringen", "Sachsen"},
    "RHI": {"Nordrhein-Westfalen", "Rheinland-Pfalz", "Saarland"},
    "SWA": {"Baden-Wuerttemberg"},
    "BAV": {"Bayern"},
}
IT_MAP = {
    "NIT": {"Piemonte", "Valle d'Aosta", "Liguria", "Lombardia", "Provincia autonoma di Bolzano", "Provincia autonoma di Trento", "Veneto", "Friulia Venezia Giulia", "Emilia Romagna", "Toscana", "Umbria", "Marche"},
    "MEZ": {"Lazio", "Abruzzo", "Molise", "Campania", "Puglia", "Basilicata", "Calabria", "Sicilia"},
    "SAR": {"Sardegna"},
}
GB_MAP = {
    "ENG": {"North East (England)", "North West (England)", "Yorkshire & the Humber", "East Midlands (England)", "West Midlands (England)", "East of England (England)", "London (England)", "South East", "South West", "Wales"},
    "SCO": {"Scotland"},
    "ULS": {"Northern Ireland"},
}
UA_GAL = {"Lvivska oblast", "Ternopilska oblast", "Ivano-Frankivska oblast"}

out = {"ess_subnational": {}, "eqi": {}, "italy_cousin": {}}

def agg_sub(df, reg_dict):
    nat_tr = df["ppltrst"].mean()
    nat_ind = df["individualism"].mean()
    nat_fc = df["FirstCousin"].mean()
    res = {"_national": {"n": int(len(df)), "ppltrst": round(float(nat_tr), 3), "ind": round(float(nat_ind), 3), "fc": round(float(nat_fc), 4) if pd.notna(nat_fc) else None}}
    for code, rset in reg_dict.items():
        sub = df[df["region_name"].isin(rset)]
        tr = sub["ppltrst"].mean()
        ind = sub["individualism"].mean()
        fc = sub["FirstCousin"].mean()
        res[code] = {
            "n_tr": int(sub["ppltrst"].notna().sum()),
            "ppltrst": round(float(tr), 3) if pd.notna(tr) else None,
            "delta_tr": round(float(tr - nat_tr), 3) if pd.notna(tr) else None,
            "n_ind": int(sub["individualism"].notna().sum()),
            "ind": round(float(ind), 3) if pd.notna(ind) else None,
            "delta_ind": round(float(ind - nat_ind), 3) if pd.notna(ind) else None,
            "fc": round(float(fc), 4) if pd.notna(fc) else None,
        }
    return res

out["ess_subnational"]["DE"] = agg_sub(er[er["cntry"] == "DE"], DE_MAP)
out["ess_subnational"]["IT"] = agg_sub(er[er["cntry"] == "IT"], IT_MAP)
out["ess_subnational"]["GB"] = agg_sub(er[er["cntry"] == "GB"], GB_MAP)
ua_df = er[er["cntry"] == "UA"]
UA_MAP = {"GAL": UA_GAL, "UKR": set(ua_df["region_name"].dropna().unique()) - UA_GAL}
out["ess_subnational"]["UA"] = agg_sub(ua_df, UA_MAP)

# Also check TR outer-rim in ESS
tr_df = er[er["cntry"] == "TR"]
out["ess_subnational"]["TR"] = {
    "n": int(len(tr_df)),
    "ppltrst": round(float(tr_df["ppltrst"].mean()), 3),
    "ind": round(float(tr_df["individualism"].mean()), 3),
}

print("=== ESS SUB-NATIONAL ===")
print(json.dumps(out["ess_subnational"], indent=2))

# Also inspect ItalyData.dta (Cavalli-Sforza provincial consanguinity)
it = pd.read_stata(IT_PATH)
print("\n=== ITALYDATA (Cavalli-Sforza FirstCousin %) ===")
print(it.groupby(["north", "south", "regions"], observed=True)["FirstCousin"].agg(["count", "mean"]).head(25))
# Check NUTS2Code prefixes for NIT, MEZ, SAR
it["nuts2"] = it["Nuts2Code"].astype(str)
for lbl, pref in [("NIT", ("ITC", "ITH", "ITI1", "ITI2", "ITI3")), ("MEZ", ("ITI4", "ITF")), ("SAR_SIC", ("ITG",))]:
    s = it[it["nuts2"].str.startswith(pref)]
    print(f"  {lbl}: n={len(s)}, mean_FirstCousin={s['FirstCousin'].mean():.4f}")
for gcode, name in [("ITG1", "Sicily"), ("ITG2", "Sardinia")]:
    s = it[it["nuts2"] == gcode]
    print(f"  {name} ({gcode}): n={len(s)}, mean_FirstCousin={s['FirstCousin'].mean():.4f}")

# Now QoG EQI 2024 (Italy & Germany NUTS1/NUTS2 corruptionp & EQI)
eqi = pd.read_csv(V5 / "eqi" / "qog_eqi_long_24.csv")
e24 = eqi[eqi["year"] == 2024]
print("\n=== QoG EQI 2024 DE & IT ===")
de24 = e24[e24["cname"] == "Germany"]
print(de24[["region_code", "name", "EQI", "corruptionp", "impartialityp", "qualityp"]].to_string())
it24 = e24[e24["cname"] == "Italy"]
print(it24[["region_code", "name", "EQI", "corruptionp", "impartialityp", "qualityp"]].to_string())

# Check all EQI 2024 countries for regional differentials on EQI / corruptionp
EQI_DE = {
    "NGR": {"DEF", "DE6", "DE5", "DE9", "DE7", "DE8", "DE4", "DE3", "DEE", "DEG", "DED"},
    "RHI": {"DEA", "DEB", "DEC"},
    "SWA": {"DE1"},
    "BAV": {"DE2"},
}
EQI_IT = {
    "NIT": {"ITC1", "ITC2", "ITC3", "ITC4", "ITH1", "ITH2", "ITH3", "ITH4", "ITH5", "ITI1", "ITI2", "ITI3"},
    "MEZ": {"ITI4", "ITF1", "ITF2", "ITF3", "ITF4", "ITF5", "ITF6", "ITG1"},
    "SAR": {"ITG2"},
}
for cname, df, rmap in [("Germany", de24, EQI_DE), ("Italy", it24, EQI_IT)]:
    nat_eqi = df["EQI"].mean()
    nat_cor = df["corruptionp"].mean()
    out["eqi"][cname] = {"nat_eqi": round(float(nat_eqi), 3), "nat_cor": round(float(nat_cor), 3)}
    for k, codes in rmap.items():
        s = df[df["region_code"].isin(codes)]
        out["eqi"][cname][k] = {
            "n_nuts": int(len(s)),
            "eqi": round(float(s["EQI"].mean()), 3),
            "delta_eqi": round(float(s["EQI"].mean() - nat_eqi), 3),
            "cor": round(float(s["corruptionp"].mean()), 3),
            "delta_cor": round(float(s["corruptionp"].mean() - nat_cor), 3),
        }

(V5 / "subnational_scores.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print("Saved subnational_scores.json")
