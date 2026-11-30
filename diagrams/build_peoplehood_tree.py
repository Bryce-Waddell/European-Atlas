"""Build the Peoplehood methodology diagram in three forms from one layout.

    py diagrams/build_peoplehood_tree.py

Writes, next to this script:
  peoplehood-taxonomy.drawio      editable in draw.io (light palette, Google fonts)
  peoplehood-taxonomy.svg         standalone SVG, follows light/dark like the site
  peoplehood-taxonomy.inline.svg  the figure in index.html's Methodology section;
                                  colours come from the page's CSS variables

The tree is mirrored about its centre: Nature branches left, Nurture right, each
family a row of cards running outward from the central spine; each card names how
its 0-1 distance is taken. Below it, the steps from distances to commonwealths.
Edit NATURE / NURTURE / REGIONS / STEPS and re-run; then paste the inline SVG over
the <svg> inside <figure class="txfig"> in index.html.
"""
from __future__ import annotations

import html
import os
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- theme ----
# Light values mirror :root in index.html; dark values mirror the dark block.
LIGHT = dict(paper="#F8F1E3", paper_deep="#EFE5CF", edge="#D6C9AE", ink="#141414",
             soft="#5A4A3A", madder="#9B1B1B", verdigris="#2F4F3E", gold="#D4AF37",
             nav="#0A2540", nav_ink="#F8F1E3", nav_soft="#B9C4D4")
DARK = dict(paper="#0D1526", paper_deep="#14203A", edge="#2B3B5A", ink="#F2EBDD",
            soft="#B5AC9A", madder="#E0796B", verdigris="#7FB096", gold="#D4AF37",
            nav="#060D1A", nav_ink="#F2EBDD", nav_soft="#A9B2C2")
CSSVAR = {k: "--" + k.replace("_", "-") for k in LIGHT}

TITLE = "'Grenze Gotisch','UnifrakturMaguntia',Georgia,serif"
ROMAN = "'EB Garamond',Garamond,Georgia,serif"
COND = "'Barlow Semi Condensed','Arial Narrow',Arial,sans-serif"
FONT_NAME = {TITLE: "Grenze Gotisch", ROMAN: "EB Garamond", COND: "Barlow Semi Condensed"}

# ---------------------------------------------------------------- content --
# Each group: (name, [(facet, how its 0-1 distance is taken)])
NATURE = [
    ("Ancestry", [("Genetic descent", "pairwise matrix · √FST")]),
    ("Setting", [("Geographic descent", "biome & realm · match")]),
]
NURTURE = [
    ("Word & learning", [
        ("Language", "shares on a tree · EMD"),
        ("Script", "category on a tree · EMD"),
        ("Learning", "composite · range-scaled"),
    ]),
    ("Faith & festival", [
        ("Confession", "shares on a tree · EMD"),
        ("Festive calendar", "holiday sets · Ruzicka"),
    ]),
    ("Law & society", [
        ("Legal family", "category on a tree · EMD"),
        ("Civic trust", "2 measures · range-scaled"),
        ("Individualism", "3 scales · range-scaled"),
    ]),
    ("Household", [
        ("Family & kinship", "composite · range-scaled"),
        ("Foodways", "4 compositions · Hellinger"),
    ]),
    ("Art", [("Architecture", "category · fixed table")]),
]

REGIONS = [
    "56 units, drawn by cultural region rather than by state:",
    "Bavaria, Swabia, the Rhineland and North Germany;",
    "North Italy, the Mezzogiorno and Sardinia; Bohemia;",
    "Galicia; Ulster; Québec; the settler societies; Israel",
    "and the Ashkenazi diaspora; and Latin America as",
    "Southern Cone, Brazil, and Mesoamerica & Andes.",
    "Every pair is compared: 1,540 pairs.",
]

STEPS = [
    ("One scale", "each pair of regions gets", "a distance from 0 to 1"),
    ("Equal spread", "each divided by its own", "standard deviation"),
    ("Shared voice", "correlated measures", "split one weight"),
    ("Combine", "weighted mean; gaps", "shared, never guessed"),
    ("Cluster", "average linkage, 300", "resamples → consensus"),
    ("Set apart & support", "units with z > 3.5 stand", "apart; support per region"),
]

# ---------------------------------------------------------------- layout ---
W, M = 1040, 17
CX = W / 2
INNER = 14            # gap between each half and the centre line
SPINE = 28            # spine distance from centre
BAND_IN = 42          # band inner edge distance from centre
BAND_W = CX - BAND_IN - M
CARD_W, CARD_GAP = 148, 8
CARD_H = 52
BAND_H, BAND_TO_CARD = 26, 8
ROW = BAND_H + BAND_TO_CARD + CARD_H + 16

Y_ROOT, H_ROOT = 18, 78
Y_BUS = 118
Y_L1, H_L1 = 140, 58
Y_ROWS = 226

nodes: list[dict] = []
edges: list[dict] = []
labels: list[dict] = []


def L(s, font, size, color, weight=400, italic=False, spacing=0.0, upper=False):
    return dict(s=s, font=font, size=size, color=color, weight=weight, italic=italic,
                spacing=spacing, upper=upper)


def node(id, x, y, w, h, shape, lines, align="middle", valign="middle", pad=13):
    nodes.append(dict(id=id, x=x, y=y, w=w, h=h, shape=shape, lines=lines, align=align,
                      valign=valign, pad=pad))


def edge(id, pts, color, width=1.6, dashed=False, arrow=False):
    edges.append(dict(id=id, pts=pts, color=color, width=width, dashed=dashed, arrow=arrow))


def text(id, x, y, s, font, size, color, weight=400, anchor="middle", italic=False,
         spacing=0.0, upper=False):
    labels.append(dict(id=id, x=x, y=y, s=s, font=font, size=size, color=color, weight=weight,
                       anchor=anchor, italic=italic, spacing=spacing, upper=upper))


# root and the two domains, mirrored about the centre
node("root", CX - 200, Y_ROOT, 400, H_ROOT, "root", [
    L("Peoplehood", TITLE, 36, "nav_ink", 600),
    L("what a population speaks, believes, builds, eats and keeps", COND, 14, "nav_soft"),
])
L1_W = 300
domains = [
    ("nature", -1, "verdigris", [
        L("Nature", ROMAN, 22, "verdigris", 600),
        L("received in body and land; settled at birth", COND, 13, "soft")]),
    ("nurture", +1, "madder", [
        L("Nurture", ROMAN, 22, "madder", 600),
        L("inherited by practice; can be taken up or lost", COND, 13, "soft")]),
]
row_bottom = {}
for did, side, accent, lines in domains:
    x = CX + INNER if side > 0 else CX - INNER - L1_W
    node(did, x, Y_L1, L1_W, H_L1, "kind_" + accent[0], lines)
    ncx = x + L1_W / 2
    edge(f"e_root_{did}", [(CX, Y_ROOT + H_ROOT), (CX, Y_BUS), (ncx, Y_BUS), (ncx, Y_L1)],
         accent, 2)

    groups = NATURE if did == "nature" else NURTURE
    spine_x = CX + side * SPINE
    band_x = CX + BAND_IN if side > 0 else M
    inner_x = CX + side * BAND_IN                      # where cards start
    last_y = Y_L1 + H_L1
    for gi, (gname, facets) in enumerate(groups):
        y0 = Y_ROWS + gi * ROW
        gid = f"{did}_{gi}"
        node(f"band_{gid}", band_x, y0, BAND_W, BAND_H, "band_" + accent[0],
             [L(gname, ROMAN, 17, "ink", 600)], align="start" if side > 0 else "end", pad=12)
        mid = y0 + BAND_H / 2
        edge(f"e_sp_{gid}", [(spine_x, last_y), (spine_x, mid), (inner_x, mid)], accent)
        last_y = mid
        cy = y0 + BAND_H + BAND_TO_CARD
        for k, (name, dtype) in enumerate(facets):
            x = (inner_x + k * (CARD_W + CARD_GAP)) if side > 0 else \
                (inner_x - CARD_W - k * (CARD_W + CARD_GAP))
            tick_x = x + CARD_W / 2
            node(f"f_{gid}_{k}", x, cy, CARD_W, CARD_H, "card_" + accent[0], [
                L(name, ROMAN, 16.5, "ink", 600), L(dtype, COND, 12, "soft")],
                align="start", valign="top")
            edge(f"e_t_{gid}_{k}", [(tick_x, y0 + BAND_H), (tick_x, cy)], accent, 1.4)
        row_bottom[did] = cy + CARD_H

# left-hand lower area: the regions being compared, aligned to Nurture's last row
Y_END = row_bottom["nurture"]
reg_y = row_bottom["nature"] + 34
node("regions", M, reg_y, BAND_W, Y_END - reg_y, "note",
     [L("Regions compared", ROMAN, 17, "ink", 600)]
     + [L(s, COND, 14, "soft") for s in REGIONS], align="start", valign="top", pad=16)

# pipeline band
Y_BAND = Y_END + 34
edge("band_rule", [(M, Y_BAND), (W - M, Y_BAND)], "ink", 2)
text("band_t", CX, Y_BAND + 32, "From distances to commonwealths", ROMAN, 21, "ink", 600)
text("band_s", CX, Y_BAND + 52, "the same steps for every pair of regions, then clustering",
     COND, 13.5, "soft")
NS = len(STEPS)
SG = 16
SW = (W - 2 * M - (NS - 1) * SG) / NS
Y_STEP, H_STEP = Y_BAND + 68, 74
for i, (t, a, b) in enumerate(STEPS):
    x = M + i * (SW + SG)
    node(f"step{i}", x, Y_STEP, SW, H_STEP, "step", [
        L(f"{i + 1}", ROMAN, 15, "madder", 600),
        L(t, ROMAN, 17, "ink", 600), L(a, COND, 12.5, "soft"), L(b, COND, 12.5, "soft")])
    if i:
        edge(f"e_step{i}", [(x - SG + 1, Y_STEP + H_STEP / 2), (x - 2, Y_STEP + H_STEP / 2)],
             "madder", 1.8, arrow=True)
H = Y_STEP + H_STEP + 18


# ---------------------------------------------------------- line metrics ---
def line_heights(lines):
    return [round(l["size"] * (1.22 if l["font"] != COND else 1.32)) for l in lines]


def baselines(n):
    hs = line_heights(n["lines"])
    top = (8 if n["shape"].startswith("card") else 14) if n["valign"] == "top" \
        else (n["h"] - sum(hs)) / 2
    out, y = [], top
    for h in hs:
        out.append(y + h * 0.78)
        y += h
    return out


# ---------------------------------------------------------------- SVG ------
ARIA = ("Diagram of the atlas's method, mirrored about its centre. Peoplehood divides into "
        "Nature and Nurture. Nature, on the left: Ancestry (Genetic descent) and Setting "
        "(Geographic descent). Nurture, on the right, in five families: Word and learning "
        "(Language, Script, Learning); Faith and festival (Confession, Festive calendar); Law "
        "and society (Legal family, Civic trust, Individualism); Household (Family and kinship, "
        "Foodways); and Art (Architecture). Each card names how its distance is taken. Fifty-six "
        "regions are compared pair by pair. Below, six steps: one 0 to 1 scale, equal spread, "
        "a shared voice for correlated measures, a weighted mean, average-linkage clustering "
        "over 300 resamples to a consensus tree, and extreme units (z above 3.5) set apart, with support shown.")


def v(k):
    return f"var({CSSVAR[k]})"


def svg(themed_inline: bool) -> str:
    out = [f'<svg viewBox="0 0 {W} {H:.0f}" xmlns="http://www.w3.org/2000/svg" role="img" '
           f'aria-label="{html.escape(ARIA)}"'
           + ('' if themed_inline else f' width="{W}" height="{H:.0f}"') + '>']
    if not themed_inline:
        light = ";".join(f"{CSSVAR[k]}:{val}" for k, val in LIGHT.items())
        dark = ";".join(f"{CSSVAR[k]}:{val}" for k, val in DARK.items())
        out.append("<style>@import url('https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;600"
                   "&amp;family=Grenze+Gotisch:wght@600&amp;family=Barlow+Semi+Condensed:ital,wght@0,400;"
                   "0,500;0,600;0,700;1,400&amp;display=swap');"
                   f":root{{{light}}}@media (prefers-color-scheme:dark){{:root{{{dark}}}}}</style>")
        out.append(f'<rect width="{W}" height="{H:.0f}" style="fill:var(--paper)"/>')
    out.append('<defs><marker id="txArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" '
               'markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" '
               'style="fill:var(--madder)"/></marker></defs>')

    for e in edges:
        d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in e["pts"])
        st = f"fill:none;stroke:{v(e['color'])};stroke-width:{e['width']}"
        if e["dashed"]:
            st += ";stroke-dasharray:4 3"
        mk = ' marker-end="url(#txArr)"' if e["arrow"] else ""
        out.append(f'<path d="{d}" style="{st}"{mk}/>')

    def rect(x, y, w, h, rx, style):
        out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
                   f'style="{style}"/>')

    for n in nodes:
        x, y, w, h, s = n["x"], n["y"], n["w"], n["h"], n["shape"]
        acc = {"v": "verdigris", "m": "madder"}.get(s[-1]) if s[-2:] in ("_v", "_m") else None
        if s == "root":
            rect(x, y, w, h, 4, f"fill:{v('nav')}")
            rect(x + 5, y + 5, w - 10, h - 10, 2, f"fill:none;stroke:{v('gold')};stroke-width:1.2")
        elif s.startswith("kind"):
            rect(x, y, w, h, 4, f"fill:{v('paper_deep')};stroke:{v(acc)};stroke-width:2")
        elif s.startswith("band"):
            rect(x, y, w, h, 3, f"fill:{v('paper')};stroke:{v(acc)};stroke-width:1.3")
            out.append(f'<path d="M{x + 6:.1f},{y + h - 4:.1f} H{x + w - 6:.1f}" '
                       f'style="stroke:{v("gold")};stroke-width:1.4;opacity:.8"/>')
        elif s.startswith("card"):
            rect(x, y, w, h, 3, f"fill:{v('paper_deep')};stroke:{v('edge')};stroke-width:1")
            rect(x, y, 4, h, 0, f"fill:{v(acc)}")
        elif s == "step":
            rect(x, y, w, h, 3, f"fill:{v('paper_deep')};stroke:{v('edge')};stroke-width:1")
        elif s == "note":
            rect(x, y, w, h, 3, f"fill:{v('paper')};stroke:{v('gold')};stroke-width:1.4")
            rect(x, y, 4, h, 0, f"fill:{v('gold')}")
        if not n["lines"]:
            continue
        anchor = n["align"]
        tx = {"start": x + n["pad"], "end": x + w - n["pad"], "middle": x + w / 2}[anchor]
        for l, by in zip(n["lines"], baselines(n)):
            out.append(_svg_text(tx, y + by, l, anchor))

    for t in labels:
        out.append(_svg_text(t["x"], t["y"], t, t["anchor"]))
    out.append("</svg>")
    return "\n".join(out)


def _svg_text(x, y, l, anchor):
    st = [f"font-family:{l['font']}", f"font-size:{l['size']}px", f"fill:{v(l['color'])}"]
    if l["weight"] != 400:
        st.append(f"font-weight:{l['weight']}")
    if l.get("italic"):
        st.append("font-style:italic")
    if l.get("spacing"):
        st.append(f"letter-spacing:{l['spacing']}px")
    s = l["s"].upper() if l.get("upper") else l["s"]
    st_s = ";".join(st).replace('"', "&quot;")
    return (f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" style="{st_s}">'
            f'{html.escape(s, quote=False)}</text>')


# ---------------------------------------------------------------- draw.io --
def gfont(font):
    name = FONT_NAME[font]
    return urllib.parse.quote(f"https://fonts.googleapis.com/css?family={name.replace(' ', '+')}",
                              safe="")


def drawio() -> str:
    P = LIGHT
    cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
    esc = lambda s: html.escape(s, quote=True)  # noqa: E731

    def label_html(lines):
        parts = []
        for l in lines:
            s = l["s"].upper() if l.get("upper") else l["s"]
            st = (f"font-family:{l['font'].replace(chr(39), '')};font-size:{l['size']}px;"
                  f"color:{P[l['color']]};font-weight:{l['weight']};line-height:1.22;")
            if l.get("italic"):
                st += "font-style:italic;"
            if l.get("spacing"):
                st += f"letter-spacing:{l['spacing']}px;"
            parts.append(f'<div style="{st}">{html.escape(s, quote=False)}</div>')
        return "".join(parts)

    def acc(s):
        return P["verdigris"] if s.endswith("_v") else P["madder"]

    def style_for(s):
        if s == "root":
            return f"rounded=1;arcSize=6;fillColor={P['nav']};strokeColor={P['gold']};strokeWidth=1.5;"
        if s.startswith("kind"):
            return f"rounded=1;arcSize=6;fillColor={P['paper_deep']};strokeColor={acc(s)};strokeWidth=2;"
        if s.startswith("band"):
            return f"rounded=1;arcSize=10;fillColor={P['paper']};strokeColor={acc(s)};strokeWidth=1.3;"
        if s.startswith("card") or s == "step":
            return f"rounded=1;arcSize=4;fillColor={P['paper_deep']};strokeColor={P['edge']};"
        if s == "note":
            return f"rounded=1;arcSize=2;fillColor={P['paper']};strokeColor={P['gold']};strokeWidth=1.4;"
        raise ValueError(s)

    for n in nodes:
        s = n["shape"]
        font = n["lines"][0]["font"] if n["lines"] else ROMAN
        st = style_for(s) + (f"whiteSpace=nowrap;html=1;fontFamily={FONT_NAME[font]};"
                             f"fontSource={gfont(font)};")
        st += {"start": f"align=left;spacingLeft={n['pad'] - 2};",
               "end": f"align=right;spacingRight={n['pad'] - 2};",
               "middle": "align=center;"}[n["align"]]
        st += ("verticalAlign=top;spacingTop=3;" if n["valign"] == "top" else "verticalAlign=middle;")
        cells.append(f'<mxCell id="{n["id"]}" value="{esc(label_html(n["lines"]))}" style="{st}" '
                     f'vertex="1" parent="1"><mxGeometry x="{n["x"]:.1f}" y="{n["y"]:.1f}" '
                     f'width="{n["w"]:.1f}" height="{n["h"]:.1f}" as="geometry"/></mxCell>')
        bar = acc(s) if s.startswith("card") else (P["gold"] if s == "note" else None)
        if bar:
            cells.append(f'<mxCell id="{n["id"]}_bar" value="" style="rounded=0;fillColor={bar};'
                         f'strokeColor=none;" vertex="1" parent="1"><mxGeometry x="{n["x"]:.1f}" '
                         f'y="{n["y"]:.1f}" width="4" height="{n["h"]:.1f}" as="geometry"/></mxCell>')

    for t in labels:
        align = {"start": "left", "middle": "center", "end": "right"}[t["anchor"]]
        w = 1000 if len(t["s"]) > 60 else (400 if len(t["s"]) > 14 else 60)
        x = {"left": t["x"], "center": t["x"] - w / 2, "right": t["x"] - w}[align]
        h = round(t["size"] * 1.5)
        y = t["y"] - t["size"] * 1.05
        st = (f"text;html=1;align={align};verticalAlign=middle;whiteSpace=nowrap;"
              f"fontFamily={FONT_NAME[t['font']]};fontSource={gfont(t['font'])};spacing=0;")
        cells.append(f'<mxCell id="{t["id"]}" value="{esc(label_html([t]))}" style="{st}" '
                     f'vertex="1" parent="1"><mxGeometry x="{x:.1f}" y="{y:.1f}" width="{w}" '
                     f'height="{h}" as="geometry"/></mxCell>')

    for e in edges:
        (sx, sy), (tx, ty) = e["pts"][0], e["pts"][-1]
        st = (f"endArrow={'block;endFill=1' if e['arrow'] else 'none'};html=1;rounded=0;"
              f"strokeColor={P[e['color']]};strokeWidth={e['width']};edgeStyle=none;")
        if e["dashed"]:
            st += "dashed=1;dashPattern=4 3;"
        pts = "".join(f'<mxPoint x="{x:.1f}" y="{y:.1f}"/>' for x, y in e["pts"][1:-1])
        arr = f'<Array as="points">{pts}</Array>' if pts else ""
        cells.append(
            f'<mxCell id="{e["id"]}" style="{st}" edge="1" parent="1">'
            f'<mxGeometry relative="1" as="geometry">'
            f'<mxPoint x="{sx:.1f}" y="{sy:.1f}" as="sourcePoint"/>'
            f'<mxPoint x="{tx:.1f}" y="{ty:.1f}" as="targetPoint"/>{arr}</mxGeometry></mxCell>')

    model = (f'<mxGraphModel dx="{W}" dy="{H:.0f}" grid="0" gridSize="10" guides="1" tooltips="1" '
             f'connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{W}" '
             f'pageHeight="{H:.0f}" background="{P["paper"]}" math="0" shadow="0"><root>'
             + "".join(cells) + "</root></mxGraphModel>")
    return ('<mxfile host="build_peoplehood_tree.py"><diagram id="peoplehood" '
            f'name="Peoplehood methodology">{model}</diagram></mxfile>')


if __name__ == "__main__":
    for name, body in [("peoplehood-taxonomy.svg", svg(False)),
                       ("peoplehood-taxonomy.inline.svg", svg(True)),
                       ("peoplehood-taxonomy.drawio", drawio())]:
        with open(os.path.join(HERE, name), "w", encoding="utf-8", newline="\n") as f:
            f.write(body + "\n")
        print("wrote", name)
