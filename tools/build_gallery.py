#!/usr/bin/env python3
"""Extract catalog diagrams and product photos, write data/gallery.json.

Does not touch retail prices or dealer costs.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

REPO = Path(__file__).resolve().parents[1]
DEFAULT_PDF = Path(
    "/home/box/agent-data/agents/48ebffdc-ee25-4b9c-bb8f-952d922406c2"
    "/attachments/1951ca4cb1fa55e61c5e28569cd1829dd226ee83e527825e8757532805b2d072.pdf"
)
DPI = 300
PAGE_W, PAGE_H = 612.0, 792.0  # letter points; top-left origin in our crop boxes
PAD_PX = 28
MAX_DIAG = 1200
MAX_PHOTO = 1200
THUMB = 200
WEBP_Q = 86
JPEG_Q = 86

# Seed crop boxes in PDF points, origin top-left: (x0, y0, x1, y1).
# tools/crop_diagrams.py uses these as hints, then isolates each drawing at 300 DPI.
DIAGRAMS = [
    # id, page, box, alt
    ("sample-door", 5, (405, 218, 605, 338), "Sample door front and side profile"),
    ("wall-2door-short", 7, (330, 250, 600, 700), "Two-door wall cabinet"),
    ("wall-1door", 8, (355, 70, 600, 395), "Single-door wall cabinet"),
    ("wall-2door", 8, (340, 400, 600, 730), "Two-door wall cabinet"),
    ("wall-fridge", 9, (350, 80, 600, 400), "Refrigerator wall cabinet"),
    ("wall-microwave", 9, (350, 420, 600, 740), "Wall microwave cabinet"),
    ("wall-blind", 10, (140, 380, 560, 740), "Wall blind corner cabinet"),
    ("wall-diagonal", 11, (140, 95, 410, 335), "Wall diagonal corner cabinet"),
    ("wall-pie", 11, (140, 335, 440, 540), "Wall pie-cut corner cabinet"),
    ("wall-angle-end", 11, (140, 535, 450, 745), "Wall angle end cabinet"),
    ("wall-open-end", 12, (170, 270, 500, 735), "Wall open end cabinet"),
    ("wine-x", 13, (375, 70, 605, 255), "Wine X wall cabinet"),
    ("wine-rack", 13, (375, 255, 605, 435), "Wall wine rack"),
    ("wall-cubbies", 13, (395, 430, 605, 625), "Wall cubbies"),
    ("stem-glass", 13, (370, 615, 605, 755), "Stem glass holder"),
    ("wall-glass-1door", 14, (365, 70, 605, 385), "Single-door glass wall cabinet"),
    ("wall-glass-2door", 14, (365, 385, 605, 740), "Two-door glass wall cabinet"),
    ("wall-glass-1door-short", 15, (365, 70, 605, 285), "Single-door glass wall cabinet"),
    ("wall-glass-2door-short", 15, (365, 280, 605, 505), "Two-door glass wall cabinet"),
    ("wall-glass-diagonal-short", 15, (350, 500, 605, 745), "Glass wall diagonal corner cabinet"),
    ("wall-glass-diagonal", 16, (30, 390, 325, 745), "Glass wall diagonal corner cabinet"),
    ("wall-glass-angle-end", 16, (330, 390, 605, 745), "Glass wall angle end cabinet"),
    ("base-1door", 17, (300, 70, 417, 325), "Single-door base cabinet"),
    ("base-2door", 17, (450, 150, 612, 440), "Two-door base cabinet"),
    ("base-full-height", 17, (365, 430, 605, 740), "Full-height door base cabinet"),
    ("sink-base", 18, (345, 70, 605, 305), "Sink base cabinet"),
    ("farm-sink", 18, (345, 300, 605, 530), "Farm sink base cabinet"),
    ("diagonal-sink", 18, (340, 520, 605, 755), "Diagonal sink base cabinet"),
    ("base-microwave", 19, (345, 70, 605, 310), "Base microwave cabinet"),
    ("spice-pullout", 19, (390, 300, 605, 530), "Spice pullout base"),
    ("spice-drawers", 19, (390, 520, 605, 755), "Spice drawers base"),
    ("lazy-susan", 20, (345, 70, 605, 310), "Lazy Susan corner base"),
    ("waste-bin", 20, (345, 300, 605, 510), "Waste bin base"),
    ("base-blind", 20, (345, 500, 605, 755), "Blind corner base"),
    ("base-angle-end", 21, (345, 70, 605, 340), "Base angle end cabinet"),
    ("base-open-left", 21, (30, 390, 320, 750), "Base open end, left"),
    ("base-open-right", 21, (325, 390, 605, 750), "Base open end, right"),
    ("drawer-2", 22, (355, 70, 605, 390), "Two-drawer base"),
    ("drawer-3", 22, (355, 385, 605, 745), "Three-drawer base"),
    ("vanity-base", 23, (355, 70, 605, 305), "Vanity base cabinet"),
    ("vanity-drawer", 23, (355, 300, 605, 510), "Vanity drawer base"),
    ("vanity-sink", 23, (355, 500, 605, 755), "Vanity sink base"),
    ("vanity-sink-drawer-30l", 24, (30, 300, 325, 730), "Vanity sink drawer base, left drawers"),
    ("vanity-sink-drawer-36l", 24, (325, 300, 605, 730), "Vanity sink drawer base, left drawers"),
    ("vanity-sink-drawer-48", 25, (140, 175, 530, 570), "Vanity sink drawer base"),
    ("pantry-2door", 26, (25, 395, 305, 755), "Two-door tall pantry"),
    ("pantry-4door", 26, (325, 395, 605, 755), "Four-door tall pantry"),
    ("oven-cabinet", 27, (145, 270, 490, 740), "Oven cabinet"),
    ("panel-dishwasher", 28, (70, 356, 230, 515), "Dishwasher end panel"),
    ("panel-refrigerator", 28, (230, 356, 415, 515), "Refrigerator end panel"),
    ("panel-full", 28, (415, 356, 585, 515), "Full or back panel"),
    ("skin", 28, (430, 530, 605, 700), "Cabinet skin"),
    ("valance-arched", 29, (370, 75, 605, 205), "Arched valance"),
    ("valance-raised", 29, (370, 200, 605, 355), "Raised panel valance"),
    ("filler-tall", 29, (370, 345, 605, 475), "Tall filler"),
    ("filler-base", 29, (375, 470, 505, 740), "Base filler"),
    ("filler-wall", 29, (495, 470, 612, 740), "Wall filler"),
    ("molding-crown", 30, (375, 80, 605, 255), "Crown molding profile"),
    ("molding-scribe", 30, (375, 250, 605, 405), "Scribe molding profile"),
    ("molding-outside-corner", 30, (375, 400, 605, 565), "Outside corner molding"),
    ("molding-quarter-round", 30, (30, 575, 225, 728), "Quarter round molding"),
    ("molding-toekick", 30, (215, 575, 405, 728), "Toe kick"),
    ("molding-batten", 30, (395, 575, 605, 728), "Batten molding"),
    ("plate-rack", 31, (115, 215, 510, 510), "Wall plate rack"),
    ("corbel-sterling", 31, (30, 500, 310, 745), "Sterling corbel"),
    ("sterling-post", 31, (395, 500, 605, 745), "Sterling post"),
    ("rollout-in-cabinet", 33, (30, 295, 305, 565), "Roll-out trays in a base cabinet"),
    ("rollout-tray", 33, (270, 495, 605, 745), "Roll-out tray"),
    ("knee-drawer", 34, (70, 115, 410, 385), "Knee drawer"),
]


def norm(s: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", s.upper())


def load_site_skus(cfg: dict) -> dict:
    return {s["sku"]: s for s in cfg["skus"]}


def page_text(pdf: Path, page: int) -> str:
    return subprocess.check_output(
        ["pdftotext", "-f", str(page), "-l", str(page), "-layout", str(pdf), "-"],
        text=True,
        errors="replace",
    )


def find_skus_in_text(text: str, site: dict) -> list[str]:
    textn = norm(text)
    found = []
    # longer SKUs first so LSW-W2130 wins over W2130
    for sku in sorted(site, key=lambda x: -len(norm(x))):
        n = norm(sku)
        if n and n in textn:
            found.append(sku)
    return found


def width_of(sku: dict) -> float:
    return float(sku.get("w") or 0)


def render_pages(pdf: Path, work: Path, first: int, last: int) -> dict[int, Path]:
    prefix = work / "page"
    subprocess.check_call(
        ["pdftoppm", "-png", "-r", str(DPI), "-f", str(first), "-l", str(last), str(pdf), str(prefix)]
    )
    out = {}
    for p in sorted(work.glob("page-*.png")):
        # pdftoppm names page-05.png or page-5.png depending on padding
        num = int(p.stem.split("-")[-1])
        out[num] = p
    return out


def pts_to_px(box):
    scale = DPI / 72.0
    return tuple(int(round(v * scale)) for v in box)


def ink_trim(im: Image.Image, pad: int = PAD_PX) -> Image.Image:
    gray = im.convert("L")
    # Treat near-white as background
    mask = gray.point(lambda p: 255 if p < 248 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return im
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad)
    y1 = min(im.height, y1 + pad)
    cropped = im.crop((x0, y0, x1, y1))
    # Flatten onto white
    if cropped.mode in ("RGBA", "LA") or (cropped.mode == "P" and "transparency" in cropped.info):
        bg = Image.new("RGB", cropped.size, (255, 255, 255))
        cropped = cropped.convert("RGBA")
        bg.paste(cropped, mask=cropped.split()[-1])
        return bg
    return cropped.convert("RGB")


def resize_max(im: Image.Image, max_side: int) -> Image.Image:
    w, h = im.size
    if max(w, h) <= max_side:
        return im
    if w >= h:
        nh = int(round(h * max_side / w))
        return im.resize((max_side, max(1, nh)), Image.Resampling.LANCZOS)
    nw = int(round(w * max_side / h))
    return im.resize((max(1, nw), max_side), Image.Resampling.LANCZOS)


def save_image(im: Image.Image, dest: Path, quality: int = WEBP_Q, lossless: bool = False) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    im = im.convert("RGB")
    if dest.suffix.lower() == ".webp":
        if lossless:
            im.save(dest, "WEBP", lossless=True, method=6)
        else:
            im.save(dest, "WEBP", quality=quality, method=6)
    else:
        im.save(dest, "JPEG", quality=JPEG_Q, optimize=True, subsampling=0)
    return dest


def make_thumb(im: Image.Image, dest: Path) -> Path:
    t = im.copy()
    t.thumbnail((THUMB, THUMB), Image.Resampling.LANCZOS)
    # pad to square thumb for a tidy strip
    bg = Image.new("RGB", (THUMB, THUMB), (255, 255, 255))
    x = (THUMB - t.width) // 2
    y = (THUMB - t.height) // 2
    bg.paste(t, (x, y))
    return save_image(bg, dest, quality=80)


def assign_diagrams(site: dict, pdf: Path) -> tuple[dict, dict]:
    """Return sku -> {diagram, match} and leftover notes."""
    # Pre-extract SKUs mentioned on each relevant page
    page_skus = {}
    for p in range(5, 35):
        page_skus[p] = find_skus_in_text(page_text(pdf, p), site)

    sku_map = {}
    notes = {}

    def set_map(skus, diagram, match="exact"):
        for s in skus:
            if s not in site:
                continue
            # don't overwrite a more exact assignment
            prev = sku_map.get(s)
            if prev and prev["match"] == "exact" and match != "exact":
                continue
            sku_map[s] = {"diagram": diagram, "match": match}

    def on(page, pred=None):
        items = page_skus.get(page, [])
        if pred is None:
            return items
        return [s for s in items if pred(s, site[s])]

    # Page 7: short 2-door walls (24"+, 12-24"H) — only those listed there
    set_map(on(7, lambda s, rec: rec["kind"] == "wall" and "GD" not in rec["sku"]), "wall-2door-short")

    # Page 8: 30/36/42" walls split by width
    set_map(on(8, lambda s, rec: rec["kind"] == "wall" and "GD" not in s and width_of(rec) < 24), "wall-1door")
    set_map(on(8, lambda s, rec: rec["kind"] == "wall" and "GD" not in s and width_of(rec) >= 24), "wall-2door")

    # Page 9
    set_map(on(9, lambda s, rec: (rec.get("subcategory") or "").find("Refrigerator") >= 0), "wall-fridge")
    # safer fridge: kind or subcategory
    set_map([s for s in on(9) if site[s]["kind"] == "wall" and site[s]["d"] >= 24 and not s.startswith("WMO")], "wall-fridge")
    set_map([s for s in on(9) if s.startswith("WMO") or site[s]["kind"] == "wall-micro"], "wall-microwave")

    set_map(on(10, lambda s, rec: rec["kind"] == "wall-blind" or s.startswith("WBC")), "wall-blind")
    set_map(on(11, lambda s, rec: s.startswith("WDC") and "GD" not in s), "wall-diagonal")
    set_map(on(11, lambda s, rec: s.startswith("SCW") and "GD" not in s), "wall-pie")
    set_map(on(11, lambda s, rec: s.startswith("WAE") and "GD" not in s), "wall-angle-end")
    set_map(on(12), "wall-open-end")
    set_map(on(13, lambda s, rec: s.startswith("WCX") or rec["kind"] == "wall-x"), "wine-x")
    set_map(on(13, lambda s, rec: s.startswith("WR")), "wine-rack")
    set_map(on(13, lambda s, rec: s.startswith("WCW")), "wall-cubbies")
    set_map(on(13, lambda s, rec: s.startswith("SGH")), "stem-glass")

    # Glass walls
    set_map(on(14, lambda s, rec: s.endswith("GD") and s.startswith("W") and not s.startswith(("WDC", "WAE", "SCW")) and width_of(rec) < 24 and rec["h"] >= 30), "wall-glass-1door")
    set_map(on(14, lambda s, rec: s.endswith("GD") and s.startswith("W") and not s.startswith(("WDC", "WAE", "SCW")) and width_of(rec) >= 24 and rec["h"] >= 30), "wall-glass-2door")
    set_map(on(15, lambda s, rec: s.endswith("GD") and s.startswith("W") and not s.startswith(("WDC", "WAE", "SCW")) and width_of(rec) < 24 and rec["h"] <= 15), "wall-glass-1door-short")
    set_map(on(15, lambda s, rec: s.endswith("GD") and s.startswith("W") and not s.startswith(("WDC", "WAE", "SCW")) and width_of(rec) >= 24 and rec["h"] <= 15), "wall-glass-2door-short")
    set_map(on(15, lambda s, rec: s.startswith("WDC") and s.endswith("GD") and rec["h"] <= 15), "wall-glass-diagonal-short")
    set_map(on(15, lambda s, rec: s.startswith("SCW") and s.endswith("GD")), "wall-pie", match="representative")
    set_map(on(16, lambda s, rec: s.startswith("WDC") and s.endswith("GD")), "wall-glass-diagonal")
    set_map(on(16, lambda s, rec: s.startswith("WAE") and s.endswith("GD")), "wall-glass-angle-end")

    # Bases
    def is_fh(rec):
        return str(rec.get("sku") or "").endswith("FH") or rec.get("kind") == "base-fh"

    set_map(on(17, lambda s, rec: is_fh(rec) and width_of(rec) < 24), "base-full-height")
    set_map(on(17, lambda s, rec: is_fh(rec) and width_of(rec) >= 24), "base-full-height", match="representative")
    set_map(on(17, lambda s, rec: not is_fh(rec) and rec["kind"] in ("base",) and not s.startswith("VB") and width_of(rec) < 24), "base-1door")
    set_map(on(17, lambda s, rec: not is_fh(rec) and rec["kind"] in ("base",) and not s.startswith("VB") and width_of(rec) >= 24), "base-2door")
    set_map([s for s in on(18) if s.startswith("SB")], "sink-base")
    set_map([s for s in on(18) if s.startswith("FS") or site[s]["kind"] == "farm"], "farm-sink")
    set_map([s for s in on(18) if s.startswith("DSB")], "diagonal-sink")

    set_map([s for s in on(19) if s.startswith("BMD") or site[s]["kind"] == "base-micro"], "base-microwave")
    set_map([s for s in on(19) if "SP" in s or site[s]["kind"] == "base-pull"], "spice-pullout")
    set_map([s for s in on(19) if s.startswith("BWRC") or site[s]["kind"] == "base-spice"], "spice-drawers")

    set_map([s for s in on(20) if s.startswith("LSB") or site[s]["kind"] == "base-ls"], "lazy-susan")
    set_map([s for s in on(20) if s.startswith("BWB")], "waste-bin")
    set_map([s for s in on(20) if s.startswith("BLB") or site[s]["kind"] == "base-blind"], "base-blind")

    set_map([s for s in on(21) if s.startswith("BAE")], "base-angle-end")
    set_map([s for s in on(21) if s.endswith("L") and "BOES" in s], "base-open-left")
    set_map([s for s in on(21) if s.endswith("R") and "BOES" in s], "base-open-right")

    set_map([s for s in on(22) if s.startswith("2DB")], "drawer-2")
    set_map([s for s in on(22) if s.startswith("3DB")], "drawer-3")
    # vanity drawer bases also 3-drawer style may appear? page 23 handles vanity

    set_map([s for s in on(23) if s.startswith("VB") and not s.startswith("VDB") and not s.startswith("VSB")], "vanity-base")
    set_map([s for s in on(23) if s.startswith("VDB")], "vanity-drawer")
    set_map([s for s in on(23) if s.startswith("VSB") and not s.startswith("VSBD")], "vanity-sink")

    set_map([s for s in on(24) if s in ("VSBD30L",)], "vanity-sink-drawer-30l")
    set_map([s for s in on(24) if s in ("VSBD36L",)], "vanity-sink-drawer-36l")
    set_map([s for s in on(24) if s in ("VSBD30R",)], "vanity-sink-drawer-30l", match="representative")
    set_map([s for s in on(24) if s in ("VSBD36R",)], "vanity-sink-drawer-36l", match="representative")

    set_map([s for s in on(25) if s == "VSD48"], "vanity-sink-drawer-48")
    set_map([s for s in on(25) if s == "VSD42"], "vanity-sink-drawer-48", match="representative")

    # Pantry: 18" typically 2 doors, 24-30" 4 doors
    set_map([s for s in on(26) if s.startswith("TP") and width_of(site[s]) <= 18], "pantry-2door")
    set_map([s for s in on(26) if s.startswith("TP") and width_of(site[s]) > 18], "pantry-4door")
    set_map([s for s in on(27) if s.startswith("OC") or site[s]["kind"] == "oven"], "oven-cabinet")

    set_map([s for s in on(28) if s.startswith("BEP")], "panel-dishwasher")
    set_map([s for s in on(28) if s.startswith("REP")], "panel-refrigerator")
    set_map([s for s in on(28) if s.startswith("FP") or s.startswith("BP")], "panel-full")
    set_map([s for s in on(28) if s.startswith(("WS", "BS", "TS")) or site[s]["kind"] == "panel" and s.startswith(("WS", "BS", "TS"))], "skin")
    # leftover panels
    for s in on(28):
        if s not in sku_map and site[s]["kind"] == "panel":
            if "Skin" in site[s]["description"]:
                set_map([s], "skin")
            elif "Dishwasher" in site[s]["description"]:
                set_map([s], "panel-dishwasher")
            elif "Refrigerator" in site[s]["description"] or "End Panel" in site[s]["description"]:
                set_map([s], "panel-refrigerator")
            else:
                set_map([s], "panel-full")

    set_map([s for s in on(29) if s.startswith("V") and s.endswith("B") and not s.startswith("VB")], "valance-arched")
    set_map([s for s in on(29) if s.startswith("RPV")], "valance-raised")
    set_map([s for s in on(29) if s.startswith("TF")], "filler-tall")
    set_map([s for s in on(29) if s.startswith("BF")], "filler-base")
    set_map([s for s in on(29) if s.startswith("WF")], "filler-wall")

    # Moldings
    set_map([s for s in site if s.startswith("CM")], "molding-crown")
    set_map([s for s in site if s == "SC"], "molding-scribe")
    set_map([s for s in site if s == "OCL"], "molding-outside-corner")
    set_map([s for s in site if s == "QR"], "molding-quarter-round")
    set_map([s for s in site if s.startswith("TK")], "molding-toekick")
    set_map([s for s in site if s == "BAM"], "molding-batten")
    # representative moldings with no unique profile drawing
    set_map([s for s in site if s == "LBMF"], "molding-crown", match="representative")
    set_map([s for s in site if s.startswith("ST")], "molding-crown", match="representative")
    set_map([s for s in site if s in ("FBM8", "OBM8")], "molding-toekick", match="representative")
    set_map([s for s in site if s == "ICM"], "molding-outside-corner", match="representative")
    set_map([s for s in site if s == "WAM"], "molding-crown", match="representative")

    set_map([s for s in on(31) if s.startswith("WPR")], "plate-rack")
    set_map([s for s in on(31) if s == "CS12"], "corbel-sterling")
    set_map([s for s in on(31) if s.startswith("SP")], "sterling-post")
    set_map([s for s in site if s == "CORT"], "corbel-sterling", match="representative")

    # Decor doors: only a generic door elevation exists (page 5)
    set_map([s for s in site if site[s]["kind"] == "deco-door"], "sample-door", match="representative")
    set_map([s for s in site if s.startswith("SAMPLE")], "sample-door")

    set_map([s for s in on(33) if s.startswith("ROT") or site[s]["kind"] == "rollout"], "rollout-tray")
    set_map([s for s in on(34) if s.startswith("KD") or site[s]["kind"] == "knee"], "knee-drawer")

    # Cut-depth options: show the cabinet type that would be cut
    set_map(["CUT-BASE"], "base-1door", match="representative")
    set_map(["CUT-DBASE"], "drawer-3", match="representative")
    set_map(["CUT-WALL"], "wall-2door", match="representative")
    set_map(["CUT-TALL"], "pantry-2door", match="representative")

    # Catch leftovers that are clearly a known type but missed page text match
    for sku, s in site.items():
        if sku in sku_map:
            continue
        kind = s.get("kind") or ""
        fallback = {
            "wall": "wall-2door" if width_of(s) >= 24 else "wall-1door",
            "wall-glass": "wall-glass-2door" if width_of(s) >= 24 else "wall-glass-1door",
            "wall-diag": "wall-diagonal",
            "wall-blind": "wall-blind",
            "wall-open": "wall-open-end",
            "wall-micro": "wall-microwave",
            "wall-x": "wine-x",
            "base": "base-2door" if width_of(s) >= 24 else "base-1door",
            "base-fh": "base-full-height",
            "sink": "sink-base",
            "farm": "farm-sink",
            "drawer-base": "drawer-3" if (s.get("drawers") or 3) >= 3 else "drawer-2",
            "tall": "pantry-4door" if width_of(s) > 18 else "pantry-2door",
            "oven": "oven-cabinet",
            "filler": "filler-base",
            "molding": None,
            "valance": "valance-arched",
            "valance-rp": "valance-raised",
            "panel": "panel-full",
            "deco-door": "sample-door",
            "rollout": "rollout-tray",
            "knee": "knee-drawer",
        }.get(kind)
        if fallback:
            set_map([sku], fallback, match="representative")
            notes[sku] = f"fallback by kind={kind}"

    return sku_map, notes


def process_photos(out_photos: Path, out_thumbs: Path) -> dict:
    """Optimize lifestyle and construction photos. Return photo id -> meta."""
    photos = {}

    def add(pid, im, alt, caption, tags):
        im = resize_max(im.convert("RGB"), MAX_PHOTO)
        src = out_photos / f"{pid}.webp"
        thumb = out_thumbs / f"{pid}.webp"
        save_image(im, src)
        make_thumb(im, thumb)
        rel_src = str(src.relative_to(REPO))
        rel_thumb = str(thumb.relative_to(REPO))
        photos[pid] = {
            "src": rel_src,
            "thumb": rel_thumb,
            "alt": alt,
            "caption": caption,
            "tags": tags,
        }

    # Catalog-extracted photos
    cat_dir = Path("/tmp/pc-scrape/catalog-imgs")
    cover = Image.open(cat_dir / "cat-001.jpg")
    add("kitchen-white-island", cover, "White shaker kitchen with island", "Kitchen in white shaker", ["lifestyle", "white", "wall", "base", "island"])

    about = Image.open(cat_dir / "cat-006.ppm")
    add("kitchen-white-range", about, "White shaker kitchen around a range", "Kitchen in white shaker", ["lifestyle", "white", "wall", "base"])

    opened = Image.open(cat_dir / "cat-009.ppm")
    add("base-open-white", opened, "White base cabinet open, showing plywood box and dovetail drawer", "Plywood box, dovetail drawer, and soft-close hinges", ["construction", "base", "white", "dovetail", "hinge", "plywood"])

    closed = Image.open(cat_dir / "cat-010.ppm")
    add("base-closed-white", closed, "White shaker base cabinet, closed", "Single-door base cabinet in white", ["type", "base", "white"])

    # Detail crops from the larger website/catalog open cabinet
    open_hi = Image.open("/tmp/pc-scrape/web-imgs/cabinet-2.png")
    # drawer (dovetail) — upper middle-left of the image
    w, h = open_hi.size
    dov = open_hi.crop((int(w * 0.08), int(h * 0.08), int(w * 0.85), int(h * 0.52))).convert("RGB")
    # put on white if needed (it's on black)
    add("drawer-dovetail", _on_white(dov), "Dovetail drawer box with full-extension soft-close slides", "Dovetail drawer box and soft-close slides", ["construction", "dovetail"])
    hinge = open_hi.crop((int(w * 0.02), int(h * 0.45), int(w * 0.48), int(h * 0.95))).convert("RGB")
    add("hinge-softclose", _on_white(hinge), "Soft-close concealed hinge on a plywood cabinet box", "Soft-close concealed hinges", ["construction", "hinge", "plywood"])
    box = open_hi.crop((int(w * 0.35), int(h * 0.35), int(w * 0.98), int(h * 0.98))).convert("RGB")
    add("plywood-box", _on_white(box), "1/2-inch plywood cabinet box with adjustable shelf", "1/2\" plywood box and adjustable shelf", ["construction", "plywood"])

    # Gray open cabinet (framed) from brochure
    gray = Image.open("/tmp/pc-scrape/brochure-imgs/bro-012.png")
    add("base-open-gray", _on_white(gray.convert("RGB")), "Gray shaker base cabinet open, showing plywood box and drawer", "Plywood box and soft-close hardware, gray shaker", ["construction", "base", "gray", "dovetail", "hinge", "plywood"])

    # Brochure kitchens
    bro_kit = Image.open("/tmp/pc-scrape/brochure-imgs/bro-014.png")
    add("kitchen-white-gray", bro_kit, "White shaker walls with a gray shaker island", "White walls and a gray island", ["lifestyle", "white", "gray", "wall", "base"])

    bath = Image.open("/tmp/pc-scrape/brochure-imgs/bro-000.jpg")
    # strip instagram icon in corner if present — crop slightly
    bw, bh = bath.size
    bath = bath.crop((0, 0, bw, int(bh * 0.97)))
    add("bath-ashleaf", bath, "Bathroom vanity and tall cabinet in a natural wood shaker finish", "Vanity in a natural wood shaker", ["lifestyle", "ashleaf", "timberwood", "vanity", "tall"])

    fire = Image.open("/tmp/pc-scrape/brochure-imgs/bro-003.jpg")
    add("fireplace-ashleaf", fire, "Wood shaker cabinets beside a fireplace", "Cabinets in a natural wood shaker", ["lifestyle", "ashleaf", "timberwood", "base"])

    # Showroom kitchen already on the site (white walls, gray bases)
    hero = Image.open(REPO / "assets/photos/hero-kitchen.jpg")
    add("kitchen-showroom", hero, "Showroom kitchen with white shaker walls and gray shaker bases", "White shaker walls and gray shaker bases", ["lifestyle", "white", "gray", "wall", "base", "drawer-base", "sink"])

    # Roll-out tray photo will be cropped from page 33 after render; placeholder filled later
    return photos


def _on_white(im: Image.Image) -> Image.Image:
    """Replace near-black studio background with white."""
    im = im.convert("RGB")
    px = im.load()
    w, h = im.size
    # sample corners to see if background is black
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if all(sum(c) < 80 for c in corners):
        # chroma-key dark
        arr_mode = True
        try:
            import numpy as np
            a = np.array(im)
            lum = a.astype("int16").sum(axis=2)
            # only punch out very dark pixels (studio backdrop), keep brown wood
            mask = lum < 45
            a[mask] = (255, 255, 255)
            return Image.fromarray(a)
        except Exception:
            arr_mode = False
        if not arr_mode:
            for y in range(h):
                for x in range(w):
                    r, g, b = px[x, y]
                    if r + g + b < 45:
                        px[x, y] = (255, 255, 255)
    return im


def contact_sheet(paths: list[Path], dest: Path, label_h=18, cols=6):
    thumbs = []
    labels = []
    for p in paths:
        im = Image.open(p).convert("RGB")
        im.thumbnail((180, 180), Image.Resampling.LANCZOS)
        canvas = Image.new("RGB", (180, 180), (255, 255, 255))
        canvas.paste(im, ((180 - im.width) // 2, (180 - im.height) // 2))
        thumbs.append(canvas)
        labels.append(p.stem)
    if not thumbs:
        return
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 190 + 10, rows * (190 + label_h) + 10), (240, 240, 240))
    draw = ImageDraw.Draw(sheet)
    for i, (im, lab) in enumerate(zip(thumbs, labels)):
        r, c = divmod(i, cols)
        x, y = 10 + c * 190, 10 + r * (190 + label_h)
        sheet.paste(im, (x, y))
        draw.text((x, y + 182), lab[:28], fill=(20, 33, 61))
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest)
    print("contact sheet", dest, "count", len(thumbs))


def crop_rollout_photo(pages: dict[int, Path], out_photos: Path, out_thumbs: Path, photos: dict):
    p = pages.get(33)
    if not p:
        return
    im = Image.open(p)
    box = pts_to_px((300, 300, 580, 505))
    crop = ink_trim(im.crop(box), pad=8)
    crop = resize_max(crop, MAX_PHOTO)
    pid = "rollout-tray-photo"
    src = out_photos / f"{pid}.webp"
    thumb = out_thumbs / f"{pid}.webp"
    save_image(crop, src)
    make_thumb(crop, thumb)
    photos[pid] = {
        "src": str(src.relative_to(REPO)),
        "thumb": str(thumb.relative_to(REPO)),
        "alt": "Dovetail roll-out tray",
        "caption": "Dovetail roll-out tray",
        "tags": ["type", "rollout", "dovetail"],
    }


def main():
    pdf = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PDF
    if not pdf.exists():
        sys.exit(f"Catalog PDF not found: {pdf}")
    cfg = json.loads((REPO / "data/config.json").read_text())
    site = load_site_skus(cfg)
    print("site skus", len(site))

    out_diag = REPO / "assets/gallery/diagrams"
    out_dthumb = REPO / "assets/gallery/diagrams/thumbs"
    out_photos = REPO / "assets/gallery/photos"
    out_pthumb = REPO / "assets/gallery/photos/thumbs"
    if out_diag.exists():
        shutil.rmtree(out_diag)
    if out_photos.exists():
        shutil.rmtree(out_photos)

    work = Path(tempfile.mkdtemp(prefix="fc-gallery-"))
    try:
        print("rendering catalog pages 5-34 at", DPI, "dpi")
        pages = render_pages(pdf, work, 5, 34)
        print("rendered", len(pages), "pages")

        # 300 DPI connected-component crops, isolated from neighbors, on a square canvas
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import crop_diagrams as _cd
        # Point the cropper at the just-rendered pages (pdftoppm names page-05.png)
        # and at a copy named p-05.png if needed.
        p300 = Path("/tmp/pc-scrape/p300")
        p300.mkdir(parents=True, exist_ok=True)
        for num, path in pages.items():
            dest = p300 / f"p-{num:02d}.png"
            if not dest.exists() or dest.stat().st_mtime < path.stat().st_mtime:
                import shutil as _sh
                _sh.copy2(path, dest)
        _cd.PAGES = p300
        _cd.REPO = REPO
        # write diagrams + thumbs + contact sheet
        import sys as _sys
        _argv = _sys.argv
        _sys.argv = ["crop_diagrams.py", "--write"]
        _cd.main()
        _sys.argv = _argv

        diagrams = {}
        for did, page, box, alt in DIAGRAMS:
            src = out_diag / f"{did}.webp"
            thumb = out_dthumb / f"{did}.webp"
            if not src.exists():
                sys.exit(f"missing diagram {src}")
            diagrams[did] = {
                "src": str(src.relative_to(REPO)),
                "thumb": str(thumb.relative_to(REPO)),
                "alt": alt,
                "page": page,
            }
            print(f"  diagram {did:30} {src.stat().st_size//1024}KB")

        sku_map, notes = assign_diagrams(site, pdf)

        photos = process_photos(out_photos, out_pthumb)
        crop_rollout_photo(pages, out_photos, out_pthumb, photos)

        contact_sheet(
            [REPO / diagrams[did]["src"] for did, *_rest in DIAGRAMS],
            Path("/tmp/pc-scrape/diagram-sheet.png"),
        )
    finally:
        # keep work dir until QA? remove
        shutil.rmtree(work, ignore_errors=True)

    exact = [s for s, m in sku_map.items() if m["match"] == "exact"]
    reprs = [s for s, m in sku_map.items() if m["match"] == "representative"]
    missing = sorted(set(site) - set(sku_map))
    print("exact diagrams", len(exact))
    print("representative diagrams", len(reprs))
    print("no diagram", missing)

    # Style lifestyle mapping
    white = ["kitchen-white-island", "kitchen-white-range", "kitchen-white-gray", "kitchen-showroom"]
    gray = ["kitchen-showroom", "kitchen-white-gray"]
    wood = ["bath-ashleaf", "fireplace-ashleaf"]
    style_lifestyle = {
        "liberty-beveled-white": white,
        "liberty-shaker-white": white,
        "liberty-beveled-light-gray": gray,
        "liberty-shaker-light-gray": gray,
        "liberty-shaker-gray": gray,
        "legacy-shaker-ashleaf": wood,
        "legacy-slim-shaker-timberwood": wood,
        # other colors: no matching lifestyle photo
    }

    type_photos = {
        "base": ["base-closed-white", "base-open-white"],
        "base-fh": ["base-closed-white"],
        "sink": ["kitchen-showroom"],
        "farm": ["kitchen-showroom"],
        "drawer-base": ["kitchen-showroom"],
        "rollout": ["rollout-tray-photo"],
        "vanity-sd-l": ["bath-ashleaf"],
        "vanity-sd-r": ["bath-ashleaf"],
        "vanity-sd-c": ["bath-ashleaf"],
    }

    construction = ["base-open-white", "drawer-dovetail", "hinge-softclose", "plywood-box"]

    gallery = {
        "_README": (
            "Product-page gallery map. Diagrams are cropped from the Premium Choice "
            "framed catalog. Photos are from premiumchoicecabinetry.com and the same catalog/brochure. "
            "Edit skuMap, styleLifestyle, or typePhotos as needed. Does not contain prices or costs."
        ),
        "diagrams": diagrams,
        "skuMap": sku_map,
        "photos": photos,
        "construction": construction,
        "styleLifestyle": style_lifestyle,
        "typePhotos": type_photos,
        "stats": {
            "skus": len(site),
            "exactDiagram": len(exact),
            "representativeDiagram": len(reprs),
            "noDiagram": missing,
            "representativeSkus": sorted(reprs),
        },
        "notes": notes,
    }
    dest = REPO / "data/gallery.json"
    dest.write_text(json.dumps(gallery, indent=2) + "\n")
    print("wrote", dest, "bytes", dest.stat().st_size)
    print("photos", len(photos), "diagrams", len(diagrams))


if __name__ == "__main__":
    main()
