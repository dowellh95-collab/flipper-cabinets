#!/usr/bin/env python3
"""Builds data/config.json from the supplier's framed price list (extracted text).

Hunter edits data/config.json afterwards (prices, weights, descriptions, upcharge...).
Re-running this script RESETS config.json, so only run it to start over.

    python3 tools/build_catalog.py /workspace/flipper-cabinets-src/catalog.txt
"""
import json, re, sys, pathlib

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/workspace/flipper-cabinets-src/catalog.txt")
ROOT = pathlib.Path(__file__).resolve().parent.parent
L = SRC.read_text().split("\n")
end = next(i for i, l in enumerate(L) if l.strip() == "Frameless" and i > 1000)   # framed section only
framed = L[:end]

# ---------- 1. SKU -> price straight from the text ----------
rx = re.compile(r'\b([0-9]?[A-Z]{1,6}[A-Z0-9/\.\-\(\)]*\d[A-Z0-9/\.\-\(\)]*)\s+\$?(\d{2,4})\b')
prices = {}
for l in framed:
    if ".com |" in l:
        continue
    for m in rx.finditer(l):
        code = m.group(1).rstrip("*")
        if re.match(r'^(LSW|LBW|LSLG|LBLG|LSG)-', code):
            prices[code] = int(m.group(2)); continue
        if re.search(r'\d', code) and code not in ("TP2484",):
            prices.setdefault(code, int(m.group(2)))
# the text has a few SKUs whose price sits on a different line / unusual token
manual = {
    "OC338424(2D)": 2132, "OC339024(2D)": 2228, "OC339624(2D)": 2324,
    "CM-31/2": 208, "CM-5": 296, "LBMF": 168, "SC": 28, "OCL": 60, "QR": 60, "BAM": 28,
    "SAMPLE-LSW": 60, "SAMPLE-LSG": 60, "SAMPLE-LSLG": 60, "SAMPLE-LBW": 60, "SAMPLE-LBLG": 60,
    "CUT-BASE": 280, "CUT-DBASE": 400, "CUT-WALL": 200, "CUT-TALL": 400,
    "REP1.596": 352, "REP396": 420, "REP9624-3/4": 400, "REP9630-3/4": 516, "REP9648-1/2": 544, "FP4896.75": 544, "BP3696.25": 216,
    "ST-31/2": 212, "ST-5": 300, "ICM": 56, "WAM": 140, "CORT": 384, "TUK": 116, "Spray": 120, "Putty": 120,
}
prices.update(manual)
# page-header artifacts that look like SKUs
for bad in ("WALL", "BASE", "TALL"):
    prices.pop(bad, None)
for k in list(prices):
    if not re.match(r'^[0-9]?[A-Za-z][A-Za-z0-9/\.\-\(\)]*$', k) or k in ("864", "2024.1"):
        prices.pop(k)

# ---------- 2. rules: SKU -> description, dims, art kind ----------
def inch(n): return f'{n:g}"'

def rule(code):
    """returns dict(name, cat, sub, w, h, d, kind, doors, drawers, assembled, approx)"""
    m = None
    R = dict(approx=False, assembled=True, doors=0, drawers=0)
    def done(**kw):
        R.update(kw); return R
    # ---- wall ----
    if m := re.fullmatch(r'W(\d{2})(\d{2})(GD)?', code):
        w, h = int(m[1]), int(m[2]); gd = bool(m[3])
        dr = 2 if (w >= 24 or h <= 24 and w >= 24) else 1
        return done(name=f'Wall Cabinet {w}"W x {h}"H' + (' - Glass Door' if gd else ''), cat="Wall Cabinets",
                    sub="Glass Door Wall" if gd else "Wall Cabinets", w=w, h=h, d=12, kind="wall-glass" if gd else "wall", doors=dr)
    if m := re.fullmatch(r'W(\d{2})(\d{2})24', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Refrigerator Wall Cabinet {w}"W x {h}"H x 24"D', cat="Wall Cabinets", sub="Refrigerator Wall",
                    w=w, h=h, d=24, kind="wall", doors=2)
    if m := re.fullmatch(r'WMO(\d{2})(\d{2})12', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Wall Microwave Cabinet {w}"W x {h}"H', cat="Wall Cabinets", sub="Wall Microwave", w=w, h=h, d=12, kind="wall-micro", doors=1)
    if m := re.fullmatch(r'WBC(\d{2})(\d{2})', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Wall Blind Corner Cabinet {w}"W x {h}"H', cat="Wall Cabinets", sub="Wall Blind Corner", w=w, h=h, d=12, kind="wall-blind", doors=1)
    if m := re.fullmatch(r'WDC(\d{2})(\d{2})(\d{2})?(GD)?', code):
        w = int(m[1]); h = int(m[2]); d = int(m[3]) if m[3] else 12; gd = bool(m[4])
        if m[3]:  # e.g. WDC273615 -> 27 x 36 x 15
            w, h, d = int(code[3:5]), int(code[5:7]), int(code[7:9])
        return done(name=f'Wall Diagonal Corner Cabinet {w}"W x {h}"H x {d}"D' + (' - Glass Door' if gd else ''),
                    cat="Wall Cabinets", sub="Wall Diagonal Corner", w=w, h=h, d=d, kind="wall-diag", doors=1)
    if m := re.fullmatch(r'SCW(\d{2})(\d{2})(GD)?', code):
        w, h = int(m[1]), int(m[2]); gd = bool(m[3])
        return done(name=f'Wall Pie-Cut Corner Cabinet {w}"W x {h}"H (bi-fold doors)' + (' - Glass Door' if gd else ''),
                    cat="Wall Cabinets", sub="Wall Pie Corner", w=w, h=h, d=12, kind="wall-diag", doors=2, approx=True)
    if m := re.fullmatch(r'WAE(\d{2})(GD)?', code):
        h = int(m[1])
        return done(name=f'Wall Angle End Cabinet {h}"H' + (' - Glass Door' if m[2] else ''), cat="Wall Cabinets", sub="Wall Angle End",
                    w=15.25, h=h, d=12, kind="wall-diag", doors=1, approx=True)
    if m := re.fullmatch(r'WOES(\d{2})(\d{2})', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Wall Open End Cabinet {w}"W x {h}"H', cat="Wall Cabinets", sub="Wall Open End", w=w, h=h, d=12, kind="wall-open", doors=0)
    if m := re.fullmatch(r'WCX(\d{2})(\d{2})', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Wine "X" Wall Cabinet {w}"W x {h}"H', cat="Wall Cabinets", sub="Wine & Display", w=w, h=h, d=12, kind="wall-x")
    if m := re.fullmatch(r'WR(\d{2})(\d{2})', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Wall Wine Rack {w}"W x {h}"H (holds 10 bottles)', cat="Wall Cabinets", sub="Wine & Display", w=w, h=h, d=12, kind="wall-open")
    if code == "WCW0630":
        return done(name='Wall Cubbies 6"W x 30"H (4 cubbies)', cat="Wall Cabinets", sub="Wine & Display", w=6, h=30, d=12, kind="wall-open")
    if m := re.fullmatch(r'SGH(\d{2})', code):
        return done(name=f'Stem Glass Holder {m[1]}"W', cat="Wall Cabinets", sub="Wine & Display", w=int(m[1]), h=12, d=12, kind="wall-open", approx=True)
    # ---- base ----
    if m := re.fullmatch(r'B(\d{2})(FH)?', code):
        w = int(m[1]); fh = bool(m[2])
        return done(name=f'Base Cabinet {w}"W' + (' - Full Height Door' if fh else ''), cat="Base Cabinets", sub="Full Height Base" if fh else "Base Cabinets",
                    w=w, h=34.5, d=24, kind="base-fh" if fh else "base", doors=2 if w >= 24 else 1, drawers=0 if fh else 1)
    if m := re.fullmatch(r'SB(\d{2})', code):
        return done(name=f'Sink Base {m[1]}"W', cat="Sink Bases", sub="Sink Base", w=int(m[1]), h=34.5, d=24, kind="sink", doors=2)
    if m := re.fullmatch(r'FS(\d{2})', code):
        return done(name=f'Farm Sink Base {m[1]}"W', cat="Sink Bases", sub="Farm Sink Base", w=int(m[1]), h=34.5, d=24, kind="farm", doors=2)
    if code == "DSB36":
        return done(name='Diagonal Sink Base 36"W', cat="Sink Bases", sub="Diagonal Sink Base", w=36, h=34.5, d=24, kind="base-diag", doors=2, approx=True)
    if code == "BMD30":
        return done(name='Base Microwave Drawer Cabinet 30"W', cat="Base Cabinets", sub="Specialty Base", w=30, h=34.5, d=24, kind="base-micro", drawers=2)
    if code == "B09SP":
        return done(name='Spice Pullout Base 9"W (3 shelves)', cat="Base Cabinets", sub="Specialty Base", w=9, h=34.5, d=24, kind="base-pull", doors=1)
    if code == "BWRC6":
        return done(name='Spice Drawers Base 6"W', cat="Base Cabinets", sub="Specialty Base", w=6, h=34.5, d=24, kind="base-spice", drawers=4)
    if m := re.fullmatch(r'LSB(\d{2})', code):
        return done(name=f'Lazy Susan Corner Base {m[1]}"W', cat="Base Cabinets", sub="Corner Base", w=int(m[1]), h=34.5, d=24, kind="base-ls", doors=2)
    if code == "BWB18":
        return done(name='Waste Bin Base 18"W (includes two white 35 qt bins)', cat="Base Cabinets", sub="Specialty Base", w=18, h=34.5, d=24, kind="base", doors=1, drawers=0)
    if m := re.fullmatch(r'BLB(\d{2})/(\d{2})', code):
        actual, w = int(m[1]), int(m[2])
        return done(name=f'Blind Corner Base {w}"W (actual width {actual}")', cat="Base Cabinets", sub="Corner Base", w=w, h=34.5, d=24, kind="base-blind", doors=1, drawers=1)
    if code == "BAE24":
        return done(name='Base Angle End Cabinet 24"W', cat="Base Cabinets", sub="Specialty Base", w=24, h=34.5, d=24, kind="base-diag", doors=2, approx=True)
    if m := re.fullmatch(r'BOES09([LR])', code):
        return done(name=f'Base Open End 9"W ({"left" if m[1]=="L" else "right"})', cat="Base Cabinets", sub="Specialty Base", w=9, h=34.5, d=24, kind="base-open")
    if m := re.fullmatch(r'([23])DB(\d{2})', code):
        n, w = int(m[1]), int(m[2])
        return done(name=f'{n}-Drawer Base {w}"W', cat="Drawer Bases", sub=f"{n}-Drawer Base", w=w, h=34.5, d=24, kind=f"drawer-base", drawers=n)
    # ---- vanity (height/depth not stated in the price list; assumed) ----
    if m := re.fullmatch(r'VB(\d{2})', code):
        return done(name=f'Vanity Base {m[1]}"W', cat="Vanity Cabinets", sub="Vanity Base", w=int(m[1]), h=34.5, d=21, kind="base", doors=1, drawers=1, approx=True)
    if m := re.fullmatch(r'VDB(\d{2})', code):
        return done(name=f'Vanity Drawer Base {m[1]}"W', cat="Vanity Cabinets", sub="Vanity Drawer Base", w=int(m[1]), h=34.5, d=21, kind="drawer-base", drawers=3, approx=True)
    if m := re.fullmatch(r'VSB(\d{2})', code):
        return done(name=f'Vanity Sink Base {m[1]}"W', cat="Vanity Cabinets", sub="Vanity Sink Base", w=int(m[1]), h=34.5, d=21, kind="sink", doors=2, approx=True)
    if m := re.fullmatch(r'VSBD(\d{2})([LR])', code):
        return done(name=f'Vanity Sink Drawer Base {m[1]}"W ({"left" if m[2]=="L" else "right"} drawers)', cat="Vanity Cabinets", sub="Vanity Sink Drawer",
                    w=int(m[1]), h=34.5, d=21, kind="vanity-sd-" + m[2].lower(), doors=1, drawers=3, approx=True)
    if m := re.fullmatch(r'VSD(\d{2})', code):
        return done(name=f'Vanity Sink Drawer Base {m[1]}"W', cat="Vanity Cabinets", sub="Vanity Sink Drawer", w=int(m[1]), h=34.5, d=21,
                    kind="vanity-sd-c", doors=2 if m[1] == "42" else 4, drawers=2, approx=True)
    # ---- tall ----
    if m := re.fullmatch(r'TP(\d{2})(\d{2})24', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Tall Pantry {w}"W x {h}"H', cat="Tall Cabinets", sub="Tall Pantry", w=w, h=h, d=24, kind="tall", doors=2 if w == 18 else 4)
    if m := re.fullmatch(r'OC(\d{2})(\d{2})24\(2D\)', code):
        w, h = int(m[1]), int(m[2])
        return done(name=f'Oven Cabinet {w}"W x {h}"H (single or double oven)', cat="Tall Cabinets", sub="Oven Cabinet", w=w, h=h, d=24, kind="oven", doors=2)
    # ---- samples and modifications (priced on page 2 of the framed price list) ----
    SAMPLES = {"LSW": "Liberty Shaker White", "LSG": "Liberty Shaker Gray", "LSLG": "Liberty Shaker Light Gray",
               "LBW": "Liberty Beveled White", "LBLG": "Liberty Beveled Light Gray"}
    if m := re.fullmatch(r'SAMPLE-(\w+)', code):
        return done(name=f'Sample Door: {SAMPLES[m[1]]}', cat="Options & Samples", sub="Sample Doors", w=12, h=16, d=0.75, kind="option", approx=True, assembled=False)
    MODS = {"CUT-BASE": "Cut Depth: Base Cabinet (per cabinet)", "CUT-DBASE": "Cut Depth: Drawer Base Cabinet (per cabinet)",
            "CUT-WALL": "Cut Depth: Wall Cabinet (per cabinet)", "CUT-TALL": "Cut Depth: Tall Cabinet (per cabinet)"}
    if code in MODS:
        return done(name=MODS[code], cat="Options & Samples", sub="Modifications", w=12, h=12, d=0.75, kind="option", approx=True, assembled=False)
    # ---- accessories ----
    A = dict(cat="Accessories", assembled=False)
    if code == "BEP3":
        return done(name='End Panel - Dishwasher', sub="End Panels", w=0.75, h=34.5, d=24, kind="panel", approx=True, **A)
    if m := re.fullmatch(r'REP(1\.5|3)96', code):
        return done(name=f'End Panel - Refrigerator ({m[1]}" thick, 96" long)', sub="End Panels", w=float(m[1]), h=96, d=24, kind="panel", approx=True, **A)
    if m := re.fullmatch(r'REP96(24|30)-3/4', code):
        return done(name=f'End Panel - Refrigerator ({m[1]}"W x 3/4" thick, 96" long)', sub="End Panels", w=int(m[1]), h=96, d=0.75, kind="panel", **A)
    if code == "REP9648-1/2":
        return done(name='Full Panel 48"W x 1/2" thick, 96" long', sub="End Panels", w=48, h=96, d=0.5, kind="panel", **A)
    if code == "FP4896.75":
        return done(name='Full Panel 48"W x 3/4" thick, 96" long', sub="End Panels", w=48, h=96, d=0.75, kind="panel", **A)
    if code == "BP3696.25":
        return done(name='Back Panel 36"W x 1/4" thick, 96" long', sub="End Panels", w=36, h=96, d=0.25, kind="panel", **A)
    if m := re.fullmatch(r'WS(\d{2})(\d{2})', code):
        return done(name=f'Wall Skin {m[1]}"W x {m[2]}"H (packaged separately)', sub="Skins", w=int(m[1]), h=int(m[2]), d=0.25, kind="panel", **A)
    if code == "BS24":
        return done(name='Base Skin 23.25"W x 34.5"H (packaged separately)', sub="Skins", w=23.25, h=34.5, d=0.25, kind="panel", **A)
    if code == "TS2496":
        return done(name='Tall Skin 24"W x 96"H (packaged separately)', sub="Skins", w=24, h=96, d=0.25, kind="panel", **A)
    if m := re.fullmatch(r'V(\d{2})B', code):
        return done(name=f'Arched Valance {m[1]}"W', sub="Valances", w=int(m[1]), h=6, d=0.75, kind="valance", approx=True, **A)
    if m := re.fullmatch(r'RPV(\d{2})A', code):
        return done(name=f'Raised Panel Valance {m[1]}"W', sub="Valances", w=int(m[1]), h=6, d=0.75, kind="valance-rp", approx=True, **A)
    if m := re.fullmatch(r'TF(1\.5|3|6)96', code):
        return done(name=f'Tall Filler {m[1]}"W x 96"H', sub="Fillers", w=float(m[1]), h=96, d=0.75, kind="filler", **A)
    if m := re.fullmatch(r'BF(\d)', code):
        return done(name=f'Base Filler {m[1]}"W', sub="Fillers", w=int(m[1]), h=34.5, d=0.75, kind="filler", approx=True, **A)
    if m := re.fullmatch(r'WF(\d)(\d{2})', code):
        return done(name=f'Wall Filler {m[1]}"W x {m[2]}"H', sub="Fillers", w=int(m[1]), h=int(m[2]), d=0.75, kind="filler", **A)
    mold = {
        "CM-31/2": ('Crown Molding 3-1/2" (96" long)', 3.5), "CM-5": ('Crown Molding 5" (96" long)', 5),
        "LBMF": ('Light Rail Molding (96" long)', 2.5), "SC": ('Scribe Molding (96" long)', 0.75),
        "OCL": ('Outside Corner Molding (96" long)', 1.5), "FBM8": ('Furniture Base Molding 8" (96" long)', 8),
        "TK96": ('Toe Kick 96"', 4.5), "QR": ('Quarter Round (96" long)', 0.75), "BAM": ('Batten Molding (96" long)', 1.5),
        "ST-31/2": ('Cove Molding 3-1/2" (96" long)', 3.5), "ST-5": ('Cove Molding 5" (96" long)', 5),
        "ICM": ('Inside Corner Molding (96" long)', 1.5), "WAM": ('Wood Angled Molding (96" long)', 3), "OBM8": ('Ogee Base Molding 8" (96" long)', 8)}
    if code in mold:
        n, hh = mold[code]
        return done(name=n, sub="Moldings", w=96, h=hh, d=1, kind="molding", approx=True, **A)
    decor = {
        "WPR3618": ('Wall Plate Rack 36"W x 18"H', 36, 18, 5, "wall-open", "Decor"), "CORT": ('Corbel', 4, 12, 4, "decor", "Decor"),
        "CS12": ('Sterling Corbel', 4, 12, 4, "decor", "Decor"), "SP34.5": ('Sterling Post 34.5"', 4, 34.5, 4, "decor", "Decor"),
        "BDD2430": ('Base Decorative Door 24"W x 30"H', 24, 30, 0.75, "deco-door", "Decorative Doors"),
        "WDD1230": ('Wall Decorative Door 12"W x 30"H', 12, 30, 0.75, "deco-door", "Decorative Doors"),
        "WDD1236": ('Wall Decorative Door 12"W x 36"H', 12, 36, 0.75, "deco-door", "Decorative Doors"),
        "WDD1242": ('Wall Decorative Door 12"W x 42"H', 12, 42, 0.75, "deco-door", "Decorative Doors"),
        "KD24/30": ('Knee Drawer (face frame 30"W x 7.5"H)', 30, 7.5, 3, "knee", "Specialty"),
        "TUK": ('Touch-Up Kit', 6, 6, 3, "kit", "Touch-Up"), "Spray": ('Touch-Up Spray Can', 3, 8, 3, "kit", "Touch-Up"),
        "Putty": ('Touch-Up Putty', 3, 3, 3, "kit", "Touch-Up")}
    if code in decor:
        n, w, h, d, k, sub = decor[code]
        return done(name=n, sub=sub, w=w, h=h, d=d, kind=k, approx=True, **A)
    if m := re.fullmatch(r'ROT(\d{2})', code):
        cab = int(m[1])
        return done(name=f'Roll-Out Tray for {cab}"W cabinets (price is per tray)', sub="Roll-Out Trays", w=cab - 4, h=6, d=21, kind="rollout", approx=True, **A)
    # style-specific deco doors, e.g. LSW-TP2484, LSW-W2130
    if m := re.fullmatch(r'(LSW|LBW|LSLG|LBLG|LSG)-(TP\d{4}|W\d{4})', code):
        t = m[2]
        if t.startswith("TP"):
            w, h = int(t[2:4]), int(t[4:6]); n = f'Tall Decorative Door {w}"W x {h}"H'
        else:
            w, h = int(t[1:3]), int(t[3:5]); n = f'Vanity Decorative Door {w}"W x {h}"H'
        return done(name=n, sub="Decorative Doors", w=w, h=h, d=0.75, kind="deco-door", style_code=m[1], **A)
    return None

STYLE_CODE = {"LSW": "liberty-shaker-white", "LBW": "liberty-beveled-white", "LSLG": "liberty-shaker-light-gray",
              "LBLG": "liberty-beveled-light-gray", "LSG": "liberty-shaker-gray"}
SAMPLE_STYLE = {"SAMPLE-LSW": "liberty-shaker-white", "SAMPLE-LSG": "liberty-shaker-gray", "SAMPLE-LSLG": "liberty-shaker-light-gray", "SAMPLE-LBW": "liberty-beveled-white", "SAMPLE-LBLG": "liberty-beveled-light-gray"}
ONLY = {"WMO301812": ["liberty-shaker-white", "liberty-shaker-gray"], "WPR3618": ["liberty-shaker-gray"], **{k: [v] for k, v in SAMPLE_STYLE.items()}}

CAT_ORDER = ["Wall Cabinets", "Base Cabinets", "Drawer Bases", "Sink Bases", "Vanity Cabinets", "Tall Cabinets", "Accessories", "Options & Samples"]
SUB_ORDER = {}
skus, unparsed = [], []
for code, price in prices.items():
    r = rule(code)
    if not r:
        unparsed.append((code, price)); continue
    w, h, d = r["w"], r["h"], r["d"]
    cu = (w * h * d) / 1728.0
    if r["cat"] == "Options & Samples":
        wt = 1 if r["sub"] == "Sample Doors" else 0
    elif r["cat"] == "Accessories":
        wt = max(1, round(cu * 40 + (2 if r["kind"] not in ("kit",) else 0)))
    else:
        wt = max(8, round(cu * 4.5))
    only = ONLY.get(code)
    if r.get("style_code"):
        only = [STYLE_CODE[r["style_code"]]]
    e = {
        "sku": code, "description": r["name"], "category": r["cat"], "subcategory": r["sub"],
        "w": w, "h": h, "d": d, "kind": r["kind"], "doors": r["doors"], "drawers": r["drawers"],
        "rtaPrice": price,
        "assembledPrice": None,                  # null = RTA price x (1 + pricing.assembledUpcharge)
        "assembledAvailable": r["assembled"],
        "weightRta": wt,                         # ESTIMATE (lb), not from the catalog
        "weightAssembled": round(wt * 1.4),      # ESTIMATE
    }
    if r["approx"]: e["dimsApprox"] = True
    if only: e["onlyStyles"] = only
    skus.append(e)
cat_i = {c: i for i, c in enumerate(CAT_ORDER)}
SUB_ORDER = ["Wall Cabinets", "Refrigerator Wall", "Wall Microwave", "Wall Blind Corner", "Wall Diagonal Corner", "Wall Pie Corner",
             "Wall Angle End", "Wall Open End", "Wine & Display", "Glass Door Wall",
             "Base Cabinets", "Full Height Base", "Corner Base", "Specialty Base",
             "2-Drawer Base", "3-Drawer Base", "Sink Base", "Farm Sink Base", "Diagonal Sink Base",
             "Vanity Base", "Vanity Drawer Base", "Vanity Sink Base", "Vanity Sink Drawer",
             "Tall Pantry", "Oven Cabinet",
             "End Panels", "Skins", "Fillers", "Valances", "Moldings", "Decorative Doors", "Decor", "Roll-Out Trays", "Specialty", "Touch-Up", "Sample Doors", "Modifications"]
sub_i = {n: i for i, n in enumerate(SUB_ORDER)}
skus.sort(key=lambda s: (cat_i[s["category"]], sub_i[s["subcategory"]], s["h"], s["w"], s["sku"]))

# ---------- 3. door styles (framed) ----------
styles = [
    ("liberty-beveled-white", "Liberty Beveled White", "Lexington Beveled White (LBW)", "beveled"),
    ("liberty-beveled-light-gray", "Liberty Beveled Light Gray", "Lexington Beveled Light Gray (LBLG)", "beveled"),
    ("legacy-shaker-ashleaf", "Legacy Shaker Ashleaf", "", "shaker"),
    ("liberty-shaker-white", "Liberty Shaker White", "Lexington Shaker White (LSW)", "shaker"),
    ("liberty-shaker-light-gray", "Liberty Shaker Light Gray", "Lexington Shaker Light Gray (LSLG)", "shaker"),
    ("liberty-shaker-gray", "Liberty Shaker Gray", "Lexington Shaker Gray (LSG)", "shaker"),
    ("liberty-shaker-merino", "Liberty Shaker Merino", "", "shaker"),
    ("legacy-slim-shaker-timberwood", "Legacy Slim Shaker Timberwood", "", "slim"),
    ("inset-shaker-charcoal", "Inset Shaker Charcoal", "", "inset"),
    ("liberty-shaker-espresso", "Liberty Shaker Espresso", "", "shaker"),
    ("inset-shaker-dune", "Inset Shaker Dune", "", "inset"),
    ("liberty-shaker-blue", "Liberty Shaker Blue", "", "shaker"),
]
import glob, os
from PIL import Image
sty = []
for sid, name, alias, door in styles:
    f = [x for x in glob.glob(str(ROOT / "assets" / "doors" / (sid + ".*"))) if os.path.isfile(x)][0]
    im = Image.open(f).convert("RGB")
    patch = im.crop((70, 170, 140, 270)).resize((96, 96))
    (ROOT / "assets" / "doors" / "tex").mkdir(exist_ok=True)
    (ROOT / "assets" / "doors" / "swatch").mkdir(exist_ok=True)
    patch.save(ROOT / "assets" / "doors" / "tex" / (sid + ".jpg"), quality=88)
    im.crop((0, 0, 206, 206)).resize((120, 120)).save(ROOT / "assets" / "doors" / "swatch" / (sid + ".jpg"), quality=88)
    avg = patch.resize((1, 1)).getpixel((0, 0))
    sty.append({"id": sid, "name": name, "catalogName": alias, "construction": "Framed", "door": door,
                "image": "assets/doors/" + os.path.basename(f),
                "swatchImage": f"assets/doors/swatch/{sid}.jpg", "swatch": "#%02x%02x%02x" % avg,
                "priceMultiplier": 1.0})

# ---------- 4. kits (real SKUs) ----------
kits = [
    {"id": "kit-10x10", "name": "10x10 Flipper Kit", "size": "10' x 10' sample layout",
     "blurb": "A starter layout for a typical flip kitchen. Sample piece list only; adjust quantities to your plan.",
     "items": [("BLB39/42", 1), ("SB36", 1), ("3DB18", 1), ("3DB24", 1), ("B15", 1), ("B18", 1),
               ("WBC3036", 1), ("W3036", 2), ("W2436", 1), ("W1836", 1), ("W1536", 1),
               ("TP188424", 1), ("BEP3", 1), ("BF3", 2), ("TK96", 2), ("CM-31/2", 2)]},
    {"id": "kit-10x12", "name": "10x12 Flipper Kit", "size": "10' x 12' sample layout",
     "blurb": "Adds a drawer stack, another base, and more wall storage over the 10x10. Sample piece list only.",
     "items": [("BLB39/42", 1), ("SB36", 1), ("3DB18", 1), ("3DB24", 1), ("3DB30", 1), ("B15", 1), ("B18", 1), ("B24", 1),
               ("WBC3036", 1), ("W3036", 3), ("W2436", 1), ("W1836", 1), ("W1536", 1),
               ("TP248424", 1), ("BEP3", 1), ("BF3", 2), ("TK96", 3), ("CM-31/2", 3)]},
    {"id": "kit-l-shape", "name": "L-Shape Flipper Kit", "size": "L-shaped sample layout with lazy susan corner",
     "blurb": "L-shaped run with a lazy susan corner, two pantries, and a sink base. Sample piece list only.",
     "items": [("LSB36", 1), ("SB36", 1), ("3DB18", 1), ("3DB24", 1), ("B15", 1), ("B18", 1), ("B24", 1),
               ("WDC2436", 1), ("W3036", 2), ("W2436", 2), ("W1836", 1),
               ("TP188424", 1), ("TP248424", 1), ("BEP3", 2), ("BF3", 2), ("TK96", 3), ("CM-31/2", 3)]},
]
have = {s["sku"] for s in skus}
for k in kits:
    k["items"] = [{"sku": a, "qty": b} for a, b in k["items"]]
    for it in k["items"]:
        assert it["sku"] in have, it


FAQ = [
 {"id": "freight", "q": "How does freight work?", "a": "Cabinets ship by LTL freight on pallets. Freight is a flat ${{freight.freightPrice}} per order, regardless of size, and includes liftgate, residential delivery and curbside drop-off. Optional job site delivery is +${{freight.jobSiteDeliveryPrice}}; a crew must be on site to unload the pallets. We currently ship to South Carolina, North Carolina and Georgia."},
 {"id": "ship-area", "q": "Where do you ship?", "a": "We currently ship to South Carolina, North Carolina and Georgia."},
 {"id": "liftgate", "q": "What is a liftgate?", "a": "A hydraulic platform on the truck that lowers pallets to the ground. It is included in the freight charge. If you choose job site delivery, a crew must be on site to unload the pallets."},
 {"id": "curbside", "q": "What does curbside mean?", "a": "The driver sets the pallets at the curb or end of the driveway. Drivers do not carry boxes inside, so line up a couple of helpers."},
 {"id": "inspect", "q": "Should I inspect before signing?", "a": "Yes. Check the pallet count and look over the boxes for damage before you sign. Note any damage or shortage on the delivery receipt and take photos."},
 {"id": "damage", "q": "What if something arrives damaged?", "a": "Write it on the delivery receipt, take photos, and contact us the same day. We will help with the claim and send replacement pieces. Report hidden damage quickly. (Placeholder policy.)"},
 {"id": "lead", "q": "How long does it take?", "a": "{{lead.rta}}. We ship freight direct to job sites in South Carolina, North Carolina and Georgia."},
 {"id": "rta-vs-assembled", "q": "RTA or assembled?", "a": "RTA ships flat and costs less, but needs assembly. Assembled arrives built for {{pricing.assembledUpcharge}} more. Fillers, panels and moldings ship as-is. Freight is a flat ${{freight.freightPrice}} per order either way."},
 {"id": "returns", "q": "What is the return policy?", "a": "Returns must be approved before anything is sent back. Return freight is on the buyer unless we shipped the wrong item or it arrived damaged. Assembled items may not be returnable. (Placeholder policy.)"},
 {"id": "trade", "q": "Do you offer trade accounts?", "a": "Yes. Flippers, investors, GCs and remodelers can request one on the Trade Account page. In this demo the form does not send anything."}
]

# Shop layout: how the color page groups cabinets. Edit freely. 'subs' are catalog subcategories.
LAYOUT = {
 "tabs": [
  {"id": "base", "label": "Base", "types": [
    {"label": "Standard", "subs": ["Base Cabinets"]},
    {"label": "Drawer", "subs": ["2-Drawer Base", "3-Drawer Base"]},
    {"label": "Sink", "subs": ["Sink Base", "Farm Sink Base", "Diagonal Sink Base"]},
    {"label": "Corner & specialty", "subs": ["Corner Base", "Specialty Base", "Full Height Base"]}]},
  {"id": "wall", "label": "Wall", "types": [
    {"label": "Standard", "subs": ["Wall Cabinets"]},
    {"label": "Glass door", "subs": ["Glass Door Wall"]},
    {"label": "Over fridge", "subs": ["Refrigerator Wall"]},
    {"label": "Corner", "subs": ["Wall Diagonal Corner", "Wall Blind Corner", "Wall Pie Corner", "Wall Angle End"]},
    {"label": "Specialty", "subs": ["Wine & Display", "Wall Microwave", "Wall Open End"]}]},
  {"id": "fridge", "label": "Fridge & Appliance", "types": [
    {"label": "Over-fridge cabinets", "subs": ["Refrigerator Wall"]},
    {"label": "Fridge end panels", "skus": ["REP1.596", "REP396", "REP9624-3/4", "REP9630-3/4"]},
    {"label": "Oven cabinets", "subs": ["Oven Cabinet"]},
    {"label": "Pantry", "subs": ["Tall Pantry"]},
    {"label": "Microwave", "subs": ["Wall Microwave"], "skus": ["BMD30"]},
    {"label": "Dishwasher panel", "skus": ["BEP3"]}]},
  {"id": "skins", "label": "Panels, Skins & Fillers", "types": [
    {"label": "Skins", "subs": ["Skins"]},
    {"label": "End panels", "skus": ["BEP3", "REP1.596", "REP396", "REP9624-3/4", "REP9630-3/4"]},
    {"label": "Full & back panels", "skus": ["REP9648-1/2", "FP4896.75", "BP3696.25"]},
    {"label": "Fillers", "subs": ["Fillers"]}]},
  {"id": "moldings", "label": "Moldings & Trim", "types": [
    {"label": "Crown, cove & light rail", "skus": ["CM-31/2", "CM-5", "ST-31/2", "ST-5", "LBMF"]},
    {"label": "Base & toe kick", "skus": ["TK96", "FBM8", "OBM8", "QR"]},
    {"label": "Corners & trim", "skus": ["SC", "OCL", "ICM", "BAM", "WAM"]}]},
  {"id": "tall", "label": "Tall", "more": True, "types": [
    {"label": "Pantry", "subs": ["Tall Pantry"]},
    {"label": "Oven", "subs": ["Oven Cabinet"]}]},
  {"id": "vanity", "label": "Vanity", "more": True, "types": [
    {"label": "Vanity base", "subs": ["Vanity Base"]},
    {"label": "Vanity drawers", "subs": ["Vanity Drawer Base"]},
    {"label": "Vanity sink", "subs": ["Vanity Sink Base"]},
    {"label": "Sink + drawers", "subs": ["Vanity Sink Drawer"]}]},
  {"id": "extras", "label": "Valances & Extras", "more": True, "types": [
    {"label": "Valances", "subs": ["Valances"]},
    {"label": "Roll-out trays", "subs": ["Roll-Out Trays"]},
    {"label": "Decor & structural", "subs": ["Decor"]},
    {"label": "Decorative doors", "subs": ["Decorative Doors"]},
    {"label": "Knee drawer", "subs": ["Specialty"]},
    {"label": "Touch-up", "subs": ["Touch-Up"]}]},
  {"id": "options", "label": "Options & Samples", "more": True, "types": [
    {"label": "Sample doors", "subs": ["Sample Doors"]},
    {"label": "Cut depth", "subs": ["Modifications"]}]}
 ],
 # Cart add-ons ("Finish your kitchen"). 'popular' SKUs show as quick-add chips.
 "skins": {
  "_note": "Cabinet sides are unfinished. For each cabinet type the matching skin SKU(s) from the price list. The smallest skin at least as tall as the cabinet is used; if heights differ or the skin is narrower/wider than the cabinet depth by more than 1 inch, the add-on is flagged 'trim to fit' (confirm with the supplier). Edit these lists to change the mapping.",
  "rules": {"wall": ["WS1230", "WS1236", "WS1242"], "base": ["BS24"], "vanity": ["BS24"], "tall": ["TS2496"]},
  "noteShort": "Cabinet sides are unfinished. Add skins to any exposed end.",
  "explain": "Skins cover a cabinet side. End panels are thicker standalone panels, for example at a fridge or dishwasher.",
  "panelPicks": ["BEP3", "REP1.596", "REP396", "REP9624-3/4", "REP9630-3/4"],
  "fillerPicks": ["BF3", "BF6", "WF330", "WF630", "TF396"]},
 "addons": {
  "popular": ["TK96", "CM-31/2", "SC", "QR", "LBMF", "ROT24"],
  "groups": [
    {"label": "Moldings & toe kick", "subs": ["Moldings"]},
    {"label": "Valances", "subs": ["Valances"]},
    {"label": "Roll-out trays", "subs": ["Roll-Out Trays"]},
    {"label": "Touch-up", "subs": ["Touch-Up"]}]
 }
}

WHY_US = {
    "_note": "Quality lines are from the framed catalog, the manufacturer's public product page, and dealer-confirmed facts (baked-on paint, lead times). Do not add reviews, stats, or unsourced claims. Lead times are pulled from leadTimes.",
    "qualitySpecs": [
        {"text": "Baked-on painted finish, for a higher-quality, more durable coat", "from": "dealer-confirmed"},
        {"text": "1/2\" plywood box with a natural interior birch finish", "from": "public framed cabinets page; catalog lists 1/2\" thick plywood framed construction on both sides"},
        {"text": "Unfinished sides (skins and end panels available for exposed ends)", "from": "catalog spec #9; public page: cabinets come unfinished"},
        {"text": "3/4\" solid birch painted doors, full overlay", "from": "catalog about: solid 3/4 birch doors; catalog spec #1: 3/4\" painted door panel; public: full overlay, 3/4\" solid birch"},
        {"text": "Adjustable self-close hinges; soft-close concealed hinges", "from": "catalog spec #2: adjustable self-close hinges; public: soft-close concealed hinges; public also: doors come with adjustable hinges"},
        {"text": "Dovetail drawer boxes, 5-piece drawer front with a 1/4\" center panel", "from": "catalog spec #4: dovetail drawer boxes; public: dovetail construction, 5-piece drawer front, 1/4\" center panel"},
        {"text": "Full-extension undermount soft-close glides", "from": "catalog spec #3: full extension soft close slides; public: full extension undermount soft-close glides"},
        {"text": "3/4\" finished birch plywood adjustable shelves, finished both sides", "from": "catalog spec #7: 3/4\" thick plywood adjustable shelving; public: adjustable shelves of 3/4\" finished birch plywood on both sides"},
        {"text": "Back panel with a plywood frame", "from": "catalog spec #6"},
        {"text": "Wood toe kick, 1/4\" x 4.5\"", "from": "catalog spec #5; public: classic toe kick on base cabinets"},
        {"text": "Salice hardware upgrade available", "from": "framed catalog modifications (Upgrade Hardware, Salice, +15%); also on the public framed page"}
    ]
}


config = {
    "_README": "EDIT THIS FILE to change anything on the site. Each SKU has: description, w/h/d (inches), rtaPrice, assembledPrice (null = rtaPrice x (1 + pricing.assembledUpcharge)), weightRta / weightAssembled (lb, estimates only). Door styles are in 'styles'. Freight is a flat freightPrice per order to allowedStates (SC, NC, GA). Starting RTA prices come from the supplier's framed price list (one price list for all framed styles). Weights are ESTIMATES. Freight is a flat customer charge, not a placeholder.",
    "priceStatus": "STARTING_PRICES_FROM_PRICE_LIST__FREIGHT_FLAT_SC_NC_GA",
    "demoMode": True,
    "brand": {"name": "Flipper Cabinets", "tagline": "Wholesale cabinets, shipped direct to your job site.",
              "contactEmail": "(add contact email)", "contactPhone": "(add phone)",
              "serviceArea": "Serving the Carolinas & Georgia"},
    "pricing": {
        "currency": "USD", "assembledUpcharge": 0.10,
        "_assembledUpchargeNote": "Price list says assembled cabinets = +10% on the total. Set a per-SKU assembledPrice to override. 0.10 = +10%.",
        "hardwareUpgradePct": 0.15, "_hardwareUpgradeNote": "Price list: Upgrade Hardware (Salice) = +15%. Applied in the cart to cabinet lines only (assumption: the list does not say what the 15% applies to).",
        "kitDiscountPct": 0.0, "_kitDiscountNote": "Percent off each piece when bought as a kit (0 = none)."},
    "freight": {
        "_note": "Flat freight charged to the customer for SC, NC, and GA. Change freightPrice to adjust the rate. Job site delivery is an optional add-on; a crew must unload pallets. Rush is not offered on the site yet.",
        "freightPrice": 250,
        "jobSiteDeliveryPrice": 370,
        "allowedStates": ["SC", "NC", "GA"],
        "allowedStateNames": {"SC": "South Carolina", "NC": "North Carolina", "GA": "Georgia"},
        "shipAreaMessage": "We currently ship to South Carolina, North Carolina and Georgia",
        "shipAreaShort": "Serving the Carolinas & Georgia",
        "includes": ["Liftgate service", "Residential delivery", "Curbside drop-off"]},
    "leadTimes": {"_note": "Dealer-confirmed. Same wording for RTA and assembled.",
                  "rta": "Usually ships in 2-3 weeks, depending on order",
                  "assembled": "Usually ships in 2-3 weeks, depending on order"},
    "checkout": {"provider": "demo", "_providerNote": "'demo' is the only provider wired in. See js/checkout-provider.js for the Stripe/Shopify swap points."},
    "forms": {"tradeSignupEndpoint": None, "_note": "Set to a form endpoint to send trade signups for real."},
    "categories": CAT_ORDER,
    "faq": FAQ, "layout": LAYOUT, "whyUs": WHY_US, "styles": sty, "skus": skus, "kits": kits,
}
(ROOT / "data" / "config.json").write_text(json.dumps(config, indent=1) + "\n")
print("SKUs:", len(skus), "styles:", len(sty), "kits:", len(kits))
from collections import Counter
print(Counter(s["category"] for s in skus))
print("UNPARSED (price found but no rule):", unparsed)
