import csv
import json
import math
import pandas as pd
from pathlib import Path

V5 = Path(r"C:\Users\bryce\.gemini\antigravity\brain\3f3501e0-e0ae-4b98-9fc2-82815eed6c69\scratch\datasets\v5")

langs = pd.read_csv(V5 / "asjp" / "languages.csv")
forms = pd.read_csv(V5 / "asjp" / "forms.csv", low_memory=False)

# Verify missing names by Name search
for nm in ["ESTONIAN", "SERBIAN", "CROATIAN", "BOSNIAN", "MONTENEGRIN", "SILESIAN", "SCOTTISH", "IRISH", "WELSH", "MOROCCAN", "LEVANTINE", "ARMENIAN", "GEORGIAN", "TURKISH"]:
    hits = langs[langs["Name"].str.contains(nm, case=False, na=False)][["ID", "Name", "ISO639P3code"]].head(4).to_dict("records")
    print(f"Search {nm:12s} -> {[(h['ID'], h['ISO639P3code']) for h in hits]}")

# Exact mapping from every LEX language name in index.html (+ outer-rim languages) to verified ASJP ID
LEX_TO_ASJP = {
    "Icelandic": "ICELANDIC",
    "Norwegian": "NORWEGIAN_BOKMAAL",
    "Swedish": "SWEDISH",
    "Finnish": "FINNISH",
    "Danish": "DANISH",
    "Estonian": "ESTONIAN",
    "Russian": "RUSSIAN",
    "Latvian": "LATVIAN",
    "Lithuanian": "LITHUANIAN",
    "Polish": "POLISH",
    "Tatar": "TATAR",
    "Belarusian": "BELARUSIAN",
    "Silesian": "POLISH",  # closely related West Slavic lect; check if SILESIAN exists in output above
    "English": "ENGLISH",
    "Dutch": "DUTCH",
    "French": "FRENCH",
    "Luxembourgish": "LUXEMBOURGISH",
    "Portuguese": "PORTUGUESE",
    "Italian": "ITALIAN",
    "German": "STANDARD_GERMAN",
    "Czech": "CZECH",
    "Slovak": "SLOVAK",
    "Hungarian": "HUNGARIAN",
    "Ukrainian": "UKRAINIAN",
    "Albanian": "STANDARD_ALBANIAN",
    "Serbo-Croatian": "SERBOCROATIAN",
    "Spanish": "SPANISH",
    "Romansh": "ROMANSH_GRISHUN",
    "Turkish": "TURKISH",
    "Serbian": "SERBIAN",
    "Croatian": "CROATIAN",
    "Romanian": "ROMANIAN",
    "Romanian/Moldovan": "ROMANIAN",
    "Gagauz": "GAGAUZ",
    "Catalan": "CATALAN",
    "Galician": "GALICIAN",
    "Basque": "BASQUE",
    "Slovene": "SLOVENIAN",
    "Bosnian": "BOSNIAN",
    "Montenegrin": "MONTENEGRIN",
    "Macedonian": "MACEDONIAN",
    "Bulgarian": "BULGARIAN",
    "Greek": "MODERN_GREEK",
    "Arabic": "STANDARD_ARABIC",
    "Hebrew": "MODERN_HEBREW",
    "Yiddish": "YIDDISH_EASTERN",
    # Outer-rim languages
    "Georgian": "GEORGIAN",
    "Armenian": "EASTERN_ARMENIAN",
    "Lebanese Arabic": "ARABIC_NORTH_LEVANTINE_SPOKEN",
    "Moroccan Arabic": "MOROCCAN_ARABIC",
}

# Fix any missing ASJP IDs dynamically from table
valid_ids = set(langs["ID"])
if "SERBIAN" not in valid_ids:
    LEX_TO_ASJP["Serbian"] = "SERBOCROATIAN"
if "MONTENEGRIN" not in valid_ids:
    LEX_TO_ASJP["Montenegrin"] = "SERBOCROATIAN"
for nm, aid in list(LEX_TO_ASJP.items()):
    if aid not in valid_ids:
        print("WARNING NOT FOUND:", nm, aid)

# Check how many Swadesh-40 concepts each selected ASJP ID has
need_ids = sorted(set(LEX_TO_ASJP.values()))
fsub = forms[forms["Language_ID"].isin(need_ids)]
wl = {}
for aid in need_ids:
    sub = fsub[fsub["Language_ID"] == aid]
    d = {}
    for _, r in sub.iterrows():
        c = str(r["Parameter_ID"])
        w = str(r["Form"]) if pd.notna(r["Form"]) else ""
        if w and w != "XXX":
            d.setdefault(c, []).append(w)
    wl[aid] = d
    if len(d) < 35:
        print(f"LOW CONCEPTS {aid}: {len(d)}")
print(f"Loaded wordlists for {len(wl)} ASJP languages.")

def lev(a, b):
    if a == b: return 0
    la, lb = len(a), len(b)
    if la == 0: return lb
    if lb == 0: return la
    prev = list(range(lb + 1))
    for i, ca in enumerate(a, 1):
        curr = [i]
        for j, cb in enumerate(b, 1):
            curr.append(min(prev[j] + 1, curr[j-1] + 1, prev[j-1] + (0 if ca == cb else 1)))
        prev = curr
    return prev[lb]

def ldn_pair(w1, w2):
    # Min normalized Levenshtein across synonyms (standard ASJP definition)
    best = 1.0
    for a in w1:
        for b in w2:
            m = max(len(a), len(b))
            if m > 0:
                best = min(best, lev(a, b) / m)
    return best

# Compute LDN (same concept) and Gamma (off-concept background) -> LDND (Wichmann et al. 2010)
nL = len(need_ids)
ldnd_lang = {a: {a: 0.0} for a in need_ids}
for i in range(nL):
    a = need_ids[i]
    wa = wl[a]
    for j in range(i + 1, nL):
        b = need_ids[j]
        wb = wl[b]
        shared = sorted(set(wa.keys()) & set(wb.keys()))
        same_sum = 0.0
        diff_sum = 0.0
        diff_cnt = 0
        for ci, c1 in enumerate(shared):
            same_sum += ldn_pair(wa[c1], wb[c1])
            for cj, c2 in enumerate(shared):
                if ci != cj:
                    diff_sum += ldn_pair(wa[c1], wb[c2])
                    diff_cnt += 1
        ldn = same_sum / len(shared)
        gamma = diff_sum / diff_cnt if diff_cnt else 1.0
        val = min(1.0, ldn / gamma) if gamma > 0 else ldn
        ldnd_lang[a][b] = ldnd_lang[b][a] = round(val, 4)

# Sanity print sample LDND pairs
for p1, p2 in [
    ("ENGLISH", "STANDARD_GERMAN"), ("ENGLISH", "DUTCH"), ("FRENCH", "SPANISH"),
    ("SPANISH", "PORTUGUESE"), ("POLISH", "RUSSIAN"), ("CROATIAN", "SERBOCROATIAN"),
    ("FINNISH", "ESTONIAN"), ("FINNISH", "HUNGARIAN"), ("GREEK" if "GREEK" in wl else "MODERN_GREEK", "MODERN_HEBREW"),
    ("ENGLISH", "FINNISH"), ("TURKISH", "STANDARD_ARABIC"), ("GEORGIAN", "EASTERN_ARMENIAN"),
]:
    if p1 in ldnd_lang and p2 in ldnd_lang[p1]:
        print(f"  LDND({p1}, {p2}) = {ldnd_lang[p1][p2]:.4f}")

# Exact LEX from index.html + 5 outer-rim units + CON/BRA/AND
LEX_REG = {
    "ISL":[["Icelandic"]], "NOR":[["Norwegian"]], "SWE":[["Swedish"]],
    "FIN":[["Finnish",85.9],["Swedish",5.2],["Russian",1.7]], "DEN":[["Danish"]],
    "EST":[["Estonian",67.2],["Russian",28.5]], "LAT":[["Latvian",56.3],["Russian",33.8]],
    "LIT":[["Lithuanian",85.3],["Russian",6.8],["Polish",5.1]],
    "RUS":[["Russian",85.7],["Tatar",3.2]], "BLR":[["Russian",71.4],["Belarusian",26]],
    "POL":[["Polish",98.2],["Silesian",1.4]], "IRL":[["English"]], "ULS":[["English"]],
    "SCO":[["English"]], "ENG":[["English"]], "NLD":[["Dutch"]],
    "BEL":[["Dutch",60],["French",40]],
    "LUX":[["Luxembourgish",48.9],["Portuguese",15.4],["French",14.9],["English",3.6],["Italian",3.6],["German",2.9]],
    "NGR":[["German"]], "RHI":[["German"]], "SWA":[["German"]], "BAV":[["German"]],
    "BOH":[["Czech"]], "SLK":[["Slovak",81.8],["Hungarian",8.5]],
    "GAL":[["Ukrainian"]], "UKR":[["Ukrainian",67.5],["Russian",29.6]], "FRA":[["French"]],
    "SUI":[["German",62.1],["French",22.8],["Italian",8],["English",5.7],["Portuguese",3.5],["Albanian",3.3],["Serbo-Croatian",2.3],["Spanish",2.3],["Romansh",.5]],
    "AUT":[["German",88.6],["Turkish",2.3],["Serbian",2.2],["Croatian",1.6]],
    "HUN":[["Hungarian"]], "ROM":[["Romanian",91.6],["Hungarian",6.3]],
    "MOL":[["Romanian/Moldovan",80.2],["Russian",9.7],["Gagauz",4.2],["Ukrainian",3.9],["Bulgarian",1.5]],
    "POR":[["Portuguese"]], "ESP":[["Spanish",74],["Catalan",17],["Galician",7],["Basque",2]],
    "NIT":[["Italian"]], "MEZ":[["Italian"]], "SAR":[["Italian"]],
    "SLO":[["Slovene",91.1],["Serbo-Croatian",4.5]], "CRO":[["Croatian",95.6],["Serbian",1.2]],
    "BOS":[["Bosnian",52.9],["Serbian",30.8],["Croatian",14.6]],
    "SRB":[["Serbian",88.1],["Hungarian",3.4],["Bosnian",1.9]],
    "MNE":[["Serbian",42.9],["Montenegrin",37],["Bosnian",5.3],["Albanian",5.3],["Serbo-Croatian",2]],
    "MAC":[["Macedonian",61.4],["Albanian",24.3],["Turkish",3.4]], "ALB":[["Albanian"]],
    "BUL":[["Bulgarian",77.3],["Turkish",7.9]], "GRE":[["Greek"]],
    "USA":[["English",78.2],["Spanish",13.4]], "CAN":[["English",69.3],["French",3.7]],
    "QUE":[["French",75.6],["English",15.3]], "AUS":[["English",72],["Arabic",1.4]],
    "NZL":[["English"]],
    "ISR":[["Hebrew",49],["Arabic",18],["Russian",15],["Yiddish",2],["English",2],["French",2],["Spanish",1.6]],
    "IBA":[["Spanish",58.8],["Portuguese",41.2]], "ASH":[["Yiddish"]],
    # 3 Ibero-American sub-regions
    "CON":[["Spanish"]], "BRA":[["Portuguese"]], "AND":[["Spanish"]],
    # 5 Outer-rim states
    "TUR":[["Turkish"]], "GEO":[["Georgian"]], "ARM":[["Armenian"]],
    "LBN":[["Lebanese Arabic"]], "MAR":[["Moroccan Arabic"]],
}

def norm_dist(items):
    d = {}
    for x in items:
        aid = LEX_TO_ASJP[x[0]]
        w = x[1] if len(x) > 1 else 100.0
        d[aid] = d.get(aid, 0.0) + w
    tot = sum(d.values())
    return [(k, v / tot) for k, v in d.items()]

# Exact optimal transport (Earth Mover's Distance) via SPFA min-cost max-flow on tiny bipartite graph
def emd(p, q):
    if p == q:
        return 0.0
    m, n = len(p), len(q)
    if m == 1 and n == 1:
        return ldnd_lang[p[0][0]][q[0][0]]
    # Node 0 = source, 1..m = p, m+1..m+n = q, m+n+1 = sink
    N = m + n + 2
    SRC, SNK = 0, N - 1
    edges = []  # [to, rev, cap, cost]
    adj = [[] for _ in range(N)]
    def add_edge(u, v, cap, cost):
        adj[u].append(len(edges))
        edges.append([v, len(edges) + 1, cap, cost])
        adj[v].append(len(edges))
        edges.append([u, len(edges) - 1, 0, -cost])

    for i, (la, wa) in enumerate(p):
        add_edge(SRC, 1 + i, wa, 0.0)
    for j, (lb, wb) in enumerate(q):
        add_edge(1 + m + j, SNK, wb, 0.0)
    for i, (la, _) in enumerate(p):
        for j, (lb, _) in enumerate(q):
            add_edge(1 + i, 1 + m + j, 1.0, ldnd_lang[la][lb])

    total_cost = 0.0
    INF = 1e18
    while True:
        dist = [INF] * N
        parent = [None] * N
        inq = [False] * N
        dist[SRC] = 0.0
        queue = [SRC]
        inq[SRC] = True
        head = 0
        while head < len(queue):
            u = queue[head]; head += 1
            inq[u] = False
            for ei in adj[u]:
                v, rev, cap, cost = edges[ei]
                if cap > 1e-12 and dist[u] + cost < dist[v] - 1e-12:
                    dist[v] = dist[u] + cost
                    parent[v] = (u, ei)
                    if not inq[v]:
                        queue.append(v)
                        inq[v] = True
        if parent[SNK] is None:
            break
        flow = INF
        v = SNK
        while v != SRC:
            u, ei = parent[v]
            flow = min(flow, edges[ei][2])
            v = u
        v = SNK
        while v != SRC:
            u, ei = parent[v]
            rev = edges[ei][1]
            edges[ei][2] -= flow
            edges[rev][2] += flow
            v = u
        total_cost += flow * dist[SNK]
    return round(total_cost, 4)

reg_dists = {k: norm_dist(v) for k, v in LEX_REG.items()}
codes = list(LEX_REG.keys())
mat = {}
for i, c1 in enumerate(codes):
    mat[c1] = {}
    for c2 in codes:
        if c1 == c2:
            mat[c1][c2] = 0.0
        elif c2 in mat:
            mat[c1][c2] = mat[c2][c1]
        else:
            mat[c1][c2] = emd(reg_dists[c1], reg_dists[c2])

# Save compact ASJP language-level LDND table (we only need ~42x42 language LDND table inside index.html to compute EMD live!)
out = {"lex_to_asjp": LEX_TO_ASJP, "lang_ids": need_ids, "ldnd_lang": ldnd_lang, "reg_emd_preview": mat}
(V5 / "asjp_lang_matrix.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print("Saved asjp_lang_matrix.json! Size of compact lang LDND:", len(json.dumps(ldnd_lang)), "bytes")
