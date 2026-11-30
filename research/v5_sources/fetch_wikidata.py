import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

RAW_DIR = Path(
    r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets\v5\wikidata"
)

COUNTRIES = {
    "Iceland": "Q189", "Norway": "Q20", "Sweden": "Q34", "Finland": "Q33", "Denmark": "Q35",
    "Estonia": "Q191", "Latvia": "Q211", "Lithuania": "Q37", "Russia": "Q159", "Belarus": "Q184",
    "Poland": "Q36", "Ireland": "Q27", "United Kingdom": "Q145", "Netherlands": "Q55",
    "Belgium": "Q31", "Luxembourg": "Q32", "Germany": "Q183", "Czechia": "Q213",
    "Slovakia": "Q214", "Ukraine": "Q212", "France": "Q142", "Switzerland": "Q39",
    "Austria": "Q40", "Hungary": "Q28", "Romania": "Q218", "Moldova": "Q217",
    "Portugal": "Q45", "Spain": "Q29", "Italy": "Q38", "Slovenia": "Q215",
    "Croatia": "Q224", "Bosnia": "Q225", "Serbia": "Q403", "Montenegro": "Q236",
    "North Macedonia": "Q221", "Albania": "Q222", "Bulgaria": "Q219", "Greece": "Q41",
    "USA": "Q30", "Canada": "Q16", "Australia": "Q408", "New Zealand": "Q664",
    "Israel": "Q801", "Mexico": "Q96", "Brazil": "Q155", "Argentina": "Q414",
    "Colombia": "Q739", "Peru": "Q419", "Venezuela": "Q717", "Chile": "Q298",
    "Turkey": "Q43", "Georgia": "Q230", "Armenia": "Q399", "Lebanon": "Q822", "Morocco": "Q1028",
}
QID_TO_COUNTRY = {v: k for k, v in COUNTRIES.items()}

SUB_QIDS = {
    "ENG": ["Q21", "Q25"],  # England + Wales
    "SCO": ["Q22"],         # Scotland
    "ULS": ["Q26"],         # Northern Ireland
    "QUE": ["Q176"],        # Quebec
    "BAV": ["Q980"],        # Bavaria
    "SWA": ["Q985"],        # Baden-Wuerttemberg
    "SAR": ["Q1462"],       # Sardinia
}
SUB_REV = {q: code for code, qs in SUB_QIDS.items() for q in qs}


def run_sparql(query: str):
    url = "https://query.wikidata.org/sparql"
    body = urllib.parse.urlencode({"query": query, "format": "json"}).encode("utf-8")
    for attempt in range(4):
        try:
            req = urllib.request.Request(
                url,
                data=body,
                headers={
                    "Accept": "application/sparql-results+json",
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": "EuropeanCollectiveAtlas/5.0 (https://europeanatlas.net; research)",
                },
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            print(f"[SPARQL retry {attempt+1}] {e}")
            time.sleep(3 * (attempt + 1))
    raise RuntimeError("SPARQL query failed")


def fetch_style(qid: str):
    cache_fn = RAW_DIR / f"stylev2_{qid}.json"
    if cache_fn.exists() and cache_fn.stat().st_size > 0:
        return json.loads(cache_fn.read_text(encoding="utf-8"))
    q = f"""
    SELECT ?loc (COUNT(DISTINCT ?item) AS ?cnt) WHERE {{
      ?item wdt:P149 wd:{qid} ;
            wdt:P17 ?loc .
    }}
    GROUP BY ?loc
    """
    res = run_sparql(q)
    counts = {}
    for row in res["results"]["bindings"]:
        loc_qid = row["loc"]["value"].rsplit("/", 1)[-1]
        if loc_qid in QID_TO_COUNTRY:
            counts[QID_TO_COUNTRY[loc_qid]] = int(row["cnt"]["value"])
    cache_fn.write_text(json.dumps(counts, indent=2), encoding="utf-8")
    return counts


def main():
    vq = json.loads((RAW_DIR / "verified_qids.json").read_text(encoding="utf-8"))
    # Drop Q65197983 (topic article) if present
    EXCLUDE = {"Q65197983"}
    by_country = {c: {b: 0 for b in vq} for c in COUNTRIES}
    raw_by_style = {}
    for bucket, entries in vq.items():
        for qid, label in entries:
            if qid in EXCLUDE:
                continue
            cnts = fetch_style(qid)
            raw_by_style[qid] = {"bucket": bucket, "label": label, "counts": cnts}
            tot = sum(cnts.values())
            print(f"Style {bucket:8s} {qid:10s} ({label[:34]:34s}) -> {tot:6d} across {len(cnts):2d} countries")
            for c, v in cnts.items():
                by_country[c][bucket] += v
            time.sleep(0.25)

    print("\n--- Country totals (55 countries) ---")
    for c in COUNTRIES:
        cnts = by_country[c]
        tot = sum(cnts.values())
        print(f"WD {c:16s} N={tot:5d} | " + " ".join(f"{b}:{cnts[b]}" for b in vq))

    out_path = RAW_DIR / "wikidata_verified_55.json"
    out_path.write_text(json.dumps({"raw_by_style": raw_by_style, "countries": by_country}, indent=2), encoding="utf-8")
    print(f"Saved {out_path}")


if __name__ == "__main__":
    main()
