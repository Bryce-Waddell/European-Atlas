import json
import math
import pandas as pd
from pathlib import Path

V5 = Path(r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets\v5")

pop = pd.read_csv(V5 / "ibd" / "ibd-pop-info.csv")
id_to_country = pop.set_index("SUBJID")["COUNTRY_SELF"].to_dict()
cnt_n = pop["COUNTRY_SELF"].value_counts().to_dict()
print("EuroIBD POPRES counts per COUNTRY_SELF (len={}):".format(len(cnt_n)))
for c in sorted(cnt_n):
    print(f"  {c:26s}: {cnt_n[c]}")

# Sum shared maplen per unordered individual pair across all 22 autosomes
# Then aggregate mean cM shared per country pair (normalized by N_A * N_B, or N_A*(N_A-1)/2 for same country)
blk = pd.read_csv(V5 / "ibd" / "ibd-blocklens.csv")
blk["c1"] = blk["id1"].map(id_to_country)
blk["c2"] = blk["id2"].map(id_to_country)
blk = blk.dropna(subset=["c1", "c2"])

# Order pair alphabetically
a = blk["c1"].where(blk["c1"] <= blk["c2"], blk["c2"])
b = blk["c2"].where(blk["c1"] <= blk["c2"], blk["c1"])
blk["ca"] = a
blk["cb"] = b

# Exclude close relatives (> 50 cM total between a pair of individuals, or see total per pair)
pair_sum = blk.groupby(["id1", "id2", "ca", "cb"], as_index=False)["maplen"].sum()
print("Total ind pairs with >=1 IBD block:", len(pair_sum), "pairs > 50 cM (close rels):", int((pair_sum["maplen"] > 50).sum()))
pair_sum = pair_sum[pair_sum["maplen"] <= 50.0]

grp = pair_sum.groupby(["ca", "cb"])["maplen"].agg(["sum", "count"]).reset_index()

mean_ibd = {}
countries = sorted(cnt_n.keys())
for _, r in grp.iterrows():
    ca, cb, s, cnt = r["ca"], r["cb"], float(r["sum"]), int(r["count"])
    if ca == cb:
        tot_pairs = cnt_n[ca] * (cnt_n[ca] - 1) / 2.0
    else:
        tot_pairs = cnt_n[ca] * cnt_n[cb]
    m = s / tot_pairs if tot_pairs > 0 else 0.0
    mean_ibd.setdefault(ca, {})[cb] = m
    mean_ibd.setdefault(cb, {})[ca] = m

# Print key sample pairs
for c1, c2 in [
    ("Germany", "France"), ("Germany", "Poland"), ("Germany", "United Kingdom"),
    ("Italy", "Spain"), ("Italy", "Greece"), ("Italy", "Switzerland"),
    ("Poland", "Russia"), ("Poland", "Ukraine"), ("Serbia", "Croatia"),
    ("Ireland", "United Kingdom"), ("Portugal", "Spain"), ("Finland", "Sweden"),
]:
    if c1 in mean_ibd and c2 in mean_ibd[c1]:
        print(f"  Mean IBD({c1:15s}, {c2:15s}) = {mean_ibd[c1][c2]:.4f} cM/pair")

out = {"counts": cnt_n, "mean_ibd_cm": mean_ibd}
(V5 / "ibd" / "euroibd_country_matrix.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print("Saved euroibd_country_matrix.json!")
