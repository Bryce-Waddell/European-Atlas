import json
import math
import time
import urllib.request
from pathlib import Path

RAW_DIR = Path(
    r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets\v5\era5"
)
RAW_DIR.mkdir(parents=True, exist_ok=True)

POPC = {
    "ISL": (64.1, -21.9), "NOR": (60.5, 10.0), "SWE": (59.0, 16.0), "FIN": (61.5, 25.0),
    "DEN": (55.7, 10.5), "EST": (59.0, 25.5), "LAT": (56.9, 24.3), "LIT": (55.0, 24.0),
    "RUS": (55.5, 45.0), "BLR": (53.7, 27.9), "POL": (52.0, 19.5), "IRL": (53.2, -7.5),
    "ULS": (54.6, -6.3), "SCO": (56.0, -3.9), "ENG": (52.5, -1.5), "NLD": (52.1, 5.2),
    "BEL": (50.8, 4.4), "LUX": (49.7, 6.1), "NGR": (52.5, 10.0), "RHI": (50.8, 7.0),
    "SWA": (48.7, 9.3), "BAV": (48.9, 11.5), "BOH": (50.0, 14.8), "SLK": (48.7, 19.5),
    "GAL": (49.5, 24.5), "UKR": (49.0, 32.0), "FRA": (47.0, 2.5), "SUI": (47.1, 8.0),
    "AUT": (47.8, 14.5), "HUN": (47.3, 19.3), "ROM": (45.5, 25.0), "MOL": (47.0, 28.7),
    "POR": (39.8, -8.3), "ESP": (40.2, -3.7), "NIT": (45.2, 10.0), "MEZ": (40.8, 15.5),
    "SAR": (40.0, 9.0), "SLO": (46.1, 14.8), "CRO": (45.5, 16.0), "BOS": (44.2, 17.9),
    "SRB": (44.2, 20.8), "MNE": (42.6, 19.3), "MAC": (41.7, 21.6), "ALB": (41.2, 19.9),
    "BUL": (42.6, 24.8), "GRE": (38.8, 23.3), "USA": (37.4, -92.2), "CAN": (47.0, -88.0),
    "QUE": (46.5, -72.5), "AUS": (-32.5, 147.5), "NZL": (-38.5, 175.5), "ISR": (32.0, 34.9),
    "ASH": (53.0, 27.0),
    # 5 Outer-rim neighbours (population centers / capitals)
    "TUR": (39.9, 32.9), "GEO": (41.7, 44.8), "ARM": (40.2, 44.5), "LBN": (33.9, 35.5),
    "MAR": (34.0, -6.8),
}

IBA_CENTERS = {
    "Brazil": (-23.55, -46.63, 213),
    "Mexico": (19.43, -99.13, 128),
    "Colombia": (4.71, -74.07, 51),
    "Argentina": (-34.60, -58.38, 45),
    "Peru": (-12.05, -77.04, 33),
    "Venezuela": (10.48, -66.90, 28),
    "Chile": (-33.45, -70.67, 19),
}


def fetch_batch(items):
    missing = [(k, lat, lon) for (k, lat, lon) in items if not (RAW_DIR / f"{k}.json").exists()]
    if not missing:
        return False
    lats = ",".join(str(x[1]) for x in missing)
    lons = ",".join(str(x[2]) for x in missing)
    url = (
        f"https://archive-api.open-meteo.com/v1/archive"
        f"?latitude={lats}&longitude={lons}"
        f"&start_date=1991-01-01&end_date=2020-12-31"
        f"&daily=temperature_2m_mean,precipitation_sum&timezone=UTC"
    )
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "EuropeanCollectiveAtlas/5.0"})
            with urllib.request.urlopen(req, timeout=90) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            if isinstance(payload, dict):
                payload = [payload]
            assert len(payload) == len(missing), f"Expected {len(missing)}, got {len(payload)}"
            for (k, _, _), item_data in zip(missing, payload):
                (RAW_DIR / f"{k}.json").write_text(json.dumps(item_data), encoding="utf-8")
            return True
        except Exception as e:
            wait = 65 if "429" in str(e) else 15 * (attempt + 1)
            print(f"[batch retry {attempt+1}, sleep {wait}s] {[x[0] for x in missing]}: {e}")
            time.sleep(wait)
    raise RuntimeError(f"Failed batch {[x[0] for x in missing]}")


def compute_normals(data: dict, lat: float):
    times = data["daily"]["time"]
    temps = data["daily"]["temperature_2m_mean"]
    precs = data["daily"]["precipitation_sum"]
    month_temp_sum = [0.0] * 12
    month_temp_cnt = [0] * 12
    month_prec_sum = [0.0] * 12
    years = set()
    for t_str, tm, pr in zip(times, temps, precs):
        y = int(t_str[0:4])
        m = int(t_str[5:7]) - 1
        years.add(y)
        if tm is not None:
            month_temp_sum[m] += tm
            month_temp_cnt[m] += 1
        if pr is not None:
            month_prec_sum[m] += pr
    n_years = len(years) or 30
    month_t = [month_temp_sum[m] / month_temp_cnt[m] for m in range(12)]
    month_p = [month_prec_sum[m] / n_years for m in range(12)]
    t_cold = min(month_t)
    t_warm = max(month_t)
    ann_p = sum(month_p)
    warm_p = sum(month_p[3:9]) if lat >= 0 else sum(month_p[9:12]) + sum(month_p[0:3])
    s_rain = warm_p / ann_p if ann_p > 0 else 0.5
    return {
        "tCold": round(t_cold, 2),
        "tWarm": round(t_warm, 2),
        "annP": round(ann_p, 1),
        "logP": round(math.log10(max(1.0, ann_p)), 4),
        "sRain": round(s_rain, 4),
    }


def main():
    all_items = [(k, lat, lon) for k, (lat, lon) in POPC.items()]
    all_items += [(f"IBA_{cname}", lat, lon) for cname, (lat, lon, _) in IBA_CENTERS.items()]

    # Filter only missing items so batching doesn't waste slots on already-cached ones
    missing = [(k, lat, lon) for (k, lat, lon) in all_items if not (RAW_DIR / f"{k}.json").exists()]
    print(f"Total points: {len(all_items)}, cached: {len(all_items) - len(missing)}, missing: {len(missing)}")
    for i in range(0, len(missing), 4):
        batch = missing[i : i + 4]
        did_fetch = fetch_batch(batch)
        print(f"Fetched batch {i//4 + 1}/{(len(missing)+3)//4}: {[x[0] for x in batch]}")
        if did_fetch and i + 4 < len(missing):
            time.sleep(15.0)

    out = {}
    for k, (lat, lon) in POPC.items():
        data = json.loads((RAW_DIR / f"{k}.json").read_text(encoding="utf-8"))
        out[k] = compute_normals(data, lat)

    iba_norms = {}
    for cname, (lat, lon, w) in IBA_CENTERS.items():
        data = json.loads((RAW_DIR / f"IBA_{cname}.json").read_text(encoding="utf-8"))
        iba_norms[cname] = compute_normals(data, lat)

    def mix_group(names):
        tot_w = sum(IBA_CENTERS[c][2] for c in names)
        acc = {"tCold": 0.0, "tWarm": 0.0, "annP": 0.0, "sRain": 0.0}
        for c in names:
            w = IBA_CENTERS[c][2] / tot_w
            for col in acc:
                acc[col] += iba_norms[c][col] * w
        return {
            "tCold": round(acc["tCold"], 2),
            "tWarm": round(acc["tWarm"], 2),
            "annP": round(acc["annP"], 1),
            "logP": round(math.log10(max(1.0, acc["annP"])), 4),
            "sRain": round(acc["sRain"], 4),
        }

    out["IBA"] = mix_group(list(IBA_CENTERS.keys()))
    out["CON"] = mix_group(["Argentina", "Chile"])
    out["BRA"] = mix_group(["Brazil"])
    out["AND"] = mix_group(["Mexico", "Colombia", "Peru", "Venezuela"])

    summary_path = RAW_DIR / "era5_normals.json"
    summary_path.write_text(json.dumps({"regions": out, "iba_countries": iba_norms}, indent=2), encoding="utf-8")
    print(f"Saved {len(out)} regions to {summary_path}")


if __name__ == "__main__":
    main()
