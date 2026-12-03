#!/usr/bin/env python3
"""Re-crop catalog diagrams at 300 DPI: connected components, isolated ink, square canvas.

Used by build_gallery.py. Does not touch retail prices or dealer costs.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO = Path(__file__).resolve().parents[1]
PAGES = Path("/tmp/pc-scrape/p300")
DIAG_JSON = Path("/tmp/pc-scrape/diagrams.json")
SEED_JSON = Path(__file__).resolve().parent / "diagram-seeds.json"
OUT_PREV = Path("/tmp/pc-scrape/crops")
SHEET = Path("/workspace/flipper-cabinets-shots/diagram-contact-sheet.png")

DPI = 300
SCALE = DPI / 72.0
INK_THRESH = 248
HEADER_PT = 32.0
FOOTER_PT = 728.0
CORE_DILATE_PT = 3.0
LABEL_MAX_DIST_PT = 52.0
PAD_PT = 16.0
MAX_DIAG = 1200
THUMB = 200
WEBP_Q = 92
FOOTNOTE_PAGES = {28: (328.0, 378.0)}


def pt_px(v: float) -> int:
    return int(round(v * SCALE))


def load_page(n: int) -> Image.Image:
    p = PAGES / f"p-{n:02d}.png"
    if not p.exists():
        p = PAGES / f"p-{n}.png"
    return Image.open(p).convert("RGB")


def is_blue(im: np.ndarray) -> np.ndarray:
    r, g, b = im[:, :, 0].astype(int), im[:, :, 1].astype(int), im[:, :, 2].astype(int)
    return (b > 120) & (b > r + 40) & (b > g + 20) & (
        (np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)) > 30
    )


def is_gold(im: np.ndarray) -> np.ndarray:
    r, g, b = im[:, :, 0].astype(int), im[:, :, 1].astype(int), im[:, :, 2].astype(int)
    return (r > 140) & (g > 70) & (g < 200) & (b < 90) & (r > g) & (r > b + 40)


def page_ink(im_pil: Image.Image, page: int):
    im = np.array(im_pil)
    H, W = im.shape[:2]
    gray = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY)
    ink = (gray < INK_THRESH).astype(np.uint8) * 255
    drop = np.zeros((H, W), np.uint8)
    # Top margin + top-right logo (Premium Choice wordmark). Do NOT cut a
    # full-width band through drawings that poke up beside the title bar.
    drop[: pt_px(HEADER_PT), :] = 255
    drop[: pt_px(80), pt_px(448) :] = 255
    drop[pt_px(FOOTER_PT) :, :] = 255
    if page in FOOTNOTE_PAGES:
        a, b = FOOTNOTE_PAGES[page]
        drop[pt_px(a) : pt_px(b), :] = 255
    gold = is_gold(im)
    gold_y = np.where(gold)[0]
    gold_x = np.where(gold)[1]
    # footer titles and top logo
    for y, x in zip(gold_y, gold_x):
        if y / SCALE > 680 or y / SCALE < 90:
            drop[y, x] = 255
    blue = is_blue(im).astype(np.uint8) * 255
    # Swallow antialiased edges of white-on-blue header text ("Diagonal", "Price", …)
    blue = cv2.dilate(blue, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    drop = np.maximum(drop, blue)
    ink_cc = ink.copy()
    ink_cc[drop > 0] = 0
    return im, gray, ink, ink_cc, drop


def components(ink_cc: np.ndarray):
    rad = max(1, pt_px(CORE_DILATE_PT))
    kern = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (rad * 2 + 1, rad * 2 + 1))
    dil = cv2.dilate(ink_cc, kern)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(dil, connectivity=8)
    comps = []
    for i in range(1, n):
        mask = labels == i
        ys, xs = np.where((ink_cc > 0) & mask)
        if xs.size < 8:
            continue
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        w, h = x1 - x0, y1 - y0
        if w > pt_px(200) and h < pt_px(26):
            continue
        comps.append(
            dict(id=i, bbox=(x0, y0, x1, y1), area=int(xs.size), w=w, h=h, xs=xs, ys=ys)
        )
    return comps


def overlap_area(bbox, seed):
    x0, y0, x1, y1 = bbox
    sx0, sy0, sx1, sy1 = seed
    ox0, oy0 = max(x0, sx0), max(y0, sy0)
    ox1, oy1 = min(x1, sx1), min(y1, sy1)
    if ox1 <= ox0 or oy1 <= oy0:
        return 0
    return (ox1 - ox0) * (oy1 - oy0)


def bbox_gap(a, b):
    ax0, ay0, ax1, ay1 = a
    bx0, by0, bx1, by1 = b
    dx = 0 if ax1 >= bx0 and bx1 >= ax0 else (bx0 - ax1 if ax1 < bx0 else ax0 - bx1)
    dy = 0 if ay1 >= by0 and by1 >= ay0 else (by0 - ay1 if ay1 < by0 else ay0 - by1)
    return float(np.hypot(dx, dy))


def is_drawing_like(c) -> bool:
    return c["area"] >= pt_px(36) * pt_px(36)


def seed_px(box, W, H, expand_pt=0.0):
    x0, y0, x1, y1 = box
    e = expand_pt
    x0, y0, x1, y1 = (pt_px(v) for v in (x0 - e, y0 - e, x1 + e, y1 + e))
    return max(0, x0), max(0, y0), min(W, x1), min(H, y1)


def table_clusters(comps, min_n=8):
    """Mark small, regularly stacked components that belong to SKU/price tables."""
    small = [i for i, c in enumerate(comps) if c["area"] < pt_px(28) * pt_px(28)]
    in_table = set()
    # Group by similar x-center into columns
    for i in small:
        c = comps[i]
        cx = 0.5 * (c["bbox"][0] + c["bbox"][2])
        cy = 0.5 * (c["bbox"][1] + c["bbox"][3])
        col = []
        for j in small:
            o = comps[j]
            ox = 0.5 * (o["bbox"][0] + o["bbox"][2])
            if abs(ox - cx) <= pt_px(22):
                col.append(j)
        if len(col) >= min_n:
            in_table.update(col)
    return in_table


def assign_on_page(im_pil: Image.Image, page: int, items: list[dict]):
    im, gray, ink, ink_cc, chrome = page_ink(im_pil, page)
    H, W = gray.shape
    comps = components(ink_cc)
    tables = table_clusters(comps)
    seeds = []
    for it in items:
        seeds.append({
            "id": it["id"],
            "raw": seed_px(it["box"], W, H, 0.0),
            "box": seed_px(it["box"], W, H, 10.0),  # slightly generous for labels
            "core": [],
            "labels": [],
        })

    claimed = set()
    # Each drawing-like component goes to the unexpanded seed it overlaps most.
    for ci, c in enumerate(comps):
        if not is_drawing_like(c):
            continue
        best, best_ov, best_frac = -1, 0, 0.0
        area = max(1, c["w"] * c["h"])
        for si, s in enumerate(seeds):
            ov = overlap_area(c["bbox"], s["raw"])
            frac = ov / area
            if ov > best_ov or (ov == best_ov and frac > best_frac):
                best, best_ov, best_frac = si, ov, frac
        if best >= 0 and (best_frac >= 0.18 or best_ov >= pt_px(16) * pt_px(16)):
            seeds[best]["core"].append((best_ov, best_frac, ci))
            claimed.add(ci)

    # Keep the primary core (max overlap) plus extras that mostly sit in the seed
    # so a neighboring photo or next-section drawing is not absorbed.
    for s in seeds:
        scored = sorted(s["core"], reverse=True)  # by ov, frac, ci
        kept = []
        for ov, frac, ci in scored:
            if not kept:
                kept.append(ci)
            elif frac >= 0.40:
                kept.append(ci)
        s["core"] = kept

    # Fallback: largest overlapping component (even if small)
    for s in seeds:
        if s["core"]:
            continue
        best, best_score = -1, -1
        for ci, c in enumerate(comps):
            if ci in claimed:
                continue
            ov = overlap_area(c["bbox"], s["raw"])
            if ov <= 0:
                continue
            score = c["area"] + ov
            if score > best_score:
                best, best_score = ci, score
        if best >= 0:
            s["core"].append(best)
            claimed.add(best)

    def core_box(s):
        if not s["core"]:
            return s["box"]
        xs = np.concatenate([comps[i]["xs"] for i in s["core"]])
        ys = np.concatenate([comps[i]["ys"] for i in s["core"]])
        return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1

    cores = [core_box(s) for s in seeds]
    max_dist = pt_px(LABEL_MAX_DIST_PT)

    def is_block_text(c):
        # Style/SKU tables and note paragraphs, but not a one-line "W: 12 | 15 | 18 | 21"
        return (c["w"] > pt_px(150) and c["h"] > pt_px(28)) or (c["h"] > pt_px(48) and c["w"] > pt_px(80))

    for ci, c in enumerate(comps):
        if ci in claimed:
            continue
        if ci in tables:
            continue
        if is_block_text(c):
            continue
        if is_drawing_like(c) and c["area"] > pt_px(80) * pt_px(80):
            continue
        dists = [bbox_gap(c["bbox"], cores[si]) for si in range(len(seeds))]
        nearest = int(np.argmin(dists))
        d0 = dists[nearest]
        d1 = sorted(dists)[1] if len(dists) > 1 else 1e18

        # Prefer the seed this component actually sits in (so 1-door keeps its W: line
        # even though that line is also close to the 2-door).
        ov_best, ov_i, ov_area = -1, -1, 1
        for si, s in enumerate(seeds):
            ov = overlap_area(c["bbox"], s["raw"])
            if ov > ov_best:
                ov_best, ov_i = ov, si
                ov_area = max(1, c["w"] * c["h"])
        if ov_best > pt_px(4) * pt_px(4) and ov_best / ov_area >= 0.45:
            target = ov_i
        elif d0 <= max_dist and d0 <= d1 - pt_px(3):
            target = nearest
        else:
            continue

        # Leftover price/SKU numerals sitting well to the left of the drawing
        core_b = cores[target]
        left_gap = core_b[0] - c["bbox"][2]
        if left_gap > pt_px(28) and c["area"] < pt_px(22) * pt_px(16) and c["h"] < pt_px(16):
            continue

        seeds[target]["labels"].append(ci)
        claimed.add(ci)

    def drop_top_table_band(mask, core_box):
        """Remove a text/SKU band sitting above the drawing, split by a white gutter."""
        ys, xs = np.where(mask > 0)
        if xs.size == 0:
            return mask
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        cy0 = core_box[1]
        if cy0 - y0 < pt_px(36):
            return mask
        # horizontal gutters between the top of assigned ink and the core
        col = (mask[y0:cy0, x0:x1] > 0).mean(axis=1)
        low = col < 0.008
        # find a gutter at least 14 pts tall, then require ink above it
        i = 0
        n = len(low)
        best = None
        while i < n:
            if not low[i]:
                i += 1
                continue
            j = i
            while j < n and low[j]:
                j += 1
            if j - i >= pt_px(14) and i > pt_px(8):
                best = y0 + i  # start of gutter
            i = j
        if best is None:
            return mask
        out = mask.copy()
        out[:best, :] = 0
        return out

    results = {}
    pad = pt_px(PAD_PT)
    assigned = {}
    for s, cb in zip(seeds, cores):
        m = np.zeros((H, W), np.uint8)
        ids = s["core"] + s["labels"]
        if ids:
            for i in ids:
                m[comps[i]["ys"], comps[i]["xs"]] = 255
        else:
            x0, y0, x1, y1 = s["box"]
            m[y0:y1, x0:x1] = ink_cc[y0:y1, x0:x1]
        # Only on pages where a SKU table sits in a tall seed above the drawing.
        # A generic version can slice through sparse dimension labels (rollout-tray).
        if s["id"] in {"plate-rack", "vanity-sink-drawer-48"} and s["core"]:
            m = drop_top_table_band(m, cb)
        assigned[s["id"]] = m

    others_all = {}
    for s in seeds:
        o = np.zeros((H, W), np.uint8)
        for tseed in seeds:
            if tseed["id"] != s["id"]:
                o = np.maximum(o, assigned[tseed["id"]])
        others_all[s["id"]] = o

    for s in seeds:
        keep = cv2.dilate(assigned[s["id"]], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        keep[others_all[s["id"]] > 0] = 0
        ys, xs = np.where(keep > 0)
        if xs.size == 0:
            box = s["box"]
        else:
            box = (
                max(0, int(xs.min()) - pad),
                max(0, int(ys.min()) - pad),
                min(W, int(xs.max()) + 1 + pad),
                min(H, int(ys.max()) + 1 + pad),
            )
        results[s["id"]] = dict(
            keep=keep,
            box=box,
            others=others_all[s["id"]],
            chrome=chrome,
            ncore=len(s["core"]),
            nlab=len(s["labels"]),
        )
    return results, im


def punch_lines(im: Image.Image) -> Image.Image:
    """Darken light-gray catalog linework (e.g. rollout-in-cabinet) without crushing black art."""
    arr = np.array(im.convert("RGB"))
    gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
    ink = gray < 245
    if not ink.any():
        return im
    # If the drawing is already mostly dark, leave it alone
    if np.percentile(gray[ink], 20) < 50:
        return im
    # Gamma-style pull of mid-grays toward black
    g = gray.astype(np.float32) / 255.0
    g = np.power(g, 1.85) * 255.0
    g = np.clip(g, 0, 255).astype(np.uint8)
    # keep pure white
    g[gray >= 250] = 255
    return Image.fromarray(cv2.cvtColor(g, cv2.COLOR_GRAY2RGB))


def isolate_crop(im: np.ndarray, rec: dict) -> Image.Image:
    """Keep the original drawing + any labels that fall in the AABB.

    Only white-out ink that belongs to a neighboring drawing (or page chrome
    already removed from rec['keep'] via drop masks). This avoids punching
    holes in dimension text that was not tagged as a label component.
    """
    x0, y0, x1, y1 = rec["box"]
    tile = im[y0:y1, x0:x1].copy()
    others = rec.get("others")
    if others is not None:
        kill = cv2.dilate(others[y0:y1, x0:x1], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
        tile[kill > 0] = 255
    chrome = rec.get("chrome")
    if chrome is not None:
        tile[chrome[y0:y1, x0:x1] > 0] = 255
    # In the padded margin only, drop unassigned ink (bottoms of a neighbor's
    # "W:" line, etc.). Inside the tight assigned box, keep unassigned labels.
    keep = rec.get("keep")
    if keep is not None:
        k = keep[y0:y1, x0:x1]
        ys, xs = np.where(k > 0)
        if xs.size:
            ix0, iy0 = int(xs.min()), int(ys.min())
            ix1, iy1 = int(xs.max()) + 1, int(ys.max()) + 1
            pad_zone = np.ones(k.shape, np.bool_)
            pad_zone[iy0:iy1, ix0:ix1] = False
            ink = cv2.cvtColor(tile, cv2.COLOR_RGB2GRAY) < INK_THRESH
            tile[pad_zone & ink & (k == 0)] = 255
    return Image.fromarray(tile)


def despeckle(im: Image.Image, min_area: int = 5, border: int = 20) -> Image.Image:
    arr = np.array(im.convert("RGB"))
    gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
    ink = (gray < INK_THRESH).astype(np.uint8) * 255
    n, lab, stats, cents = cv2.connectedComponentsWithStats(ink, connectivity=8)
    if n <= 2:
        return im
    # main blob = largest component
    main = 1 + int(np.argmax([stats[i, cv2.CC_STAT_AREA] for i in range(1, n)]))
    mx, my, mw, mh, ma = (stats[main, k] for k in range(5))
    main_box = (mx, my, mx + mw, my + mh)
    h, w = gray.shape
    for i in range(1, n):
        area = int(stats[i, cv2.CC_STAT_AREA])
        bx, by, bw, bh = (stats[i, k] for k in range(4))
        gap = bbox_gap((bx, by, bx + bw, by + bh), main_box)
        # Dust, or a stray mark far from the drawing (rollout-in-cabinet speck)
        if area < min_area or (gap > pt_px(36) and area < pt_px(18) * pt_px(18)):
            arr[lab == i] = 255
    # Re-trim whitespace after dropping far specks
    ink2 = (cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY) < INK_THRESH)
    ys, xs = np.where(ink2)
    if xs.size:
        pad = pt_px(PAD_PT)
        x0 = max(0, int(xs.min()) - pad)
        y0 = max(0, int(ys.min()) - pad)
        x1 = min(w, int(xs.max()) + 1 + pad)
        y1 = min(h, int(ys.max()) + 1 + pad)
        arr = arr[y0:y1, x0:x1]
    return Image.fromarray(arr)



def wipe_top_fragments(im: Image.Image) -> Image.Image:
    """Drop a short clipped-label band at the very top, split by a wide gutter."""
    arr = np.array(im.convert("RGB"))
    gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
    ink = (gray < INK_THRESH).astype(np.uint8)
    H, W = gray.shape
    row = ink.mean(axis=1)
    has = np.where(row > 0.0004)[0]
    if len(has) == 0:
        return im
    y_first = int(has[0])
    top_lim = int(H * 0.50)
    gutter_min = pt_px(12)
    band_max = pt_px(16)
    i = y_first
    while i < top_lim:
        if row[i] >= 0.0008:
            i += 1
            continue
        j = i
        while j < top_lim and row[j] < 0.0008:
            j += 1
        if (j - i) >= gutter_min and 0 < (i - y_first) <= band_max:
            arr[:i, :] = 255
            ink2 = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY) < INK_THRESH
            ys, xs = np.where(ink2)
            if xs.size:
                pad = pt_px(PAD_PT)
                x0, y0 = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
                x1, y1 = min(W, int(xs.max()) + 1 + pad), min(H, int(ys.max()) + 1 + pad)
                return Image.fromarray(arr[y0:y1, x0:x1])
            return Image.fromarray(arr)
        i = j if j > i else i + 1
    return im

def to_square(im: Image.Image, max_side: int = MAX_DIAG) -> Image.Image:
    w, h = im.size
    side = max(w, h)
    canvas = Image.new("RGB", (side, side), (255, 255, 255))
    canvas.paste(im, ((side - w) // 2, (side - h) // 2))
    if side > max_side:
        canvas = canvas.resize((max_side, max_side), Image.Resampling.LANCZOS)
    return canvas


def save_webp(im: Image.Image, dest: Path, quality: int = WEBP_Q):
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGB").save(dest, "WEBP", quality=quality, method=6)


def make_thumb(im: Image.Image, dest: Path):
    t = im.copy()
    t.thumbnail((THUMB, THUMB), Image.Resampling.LANCZOS)
    bg = Image.new("RGB", (THUMB, THUMB), (255, 255, 255))
    bg.paste(t, ((THUMB - t.width) // 2, (THUMB - t.height) // 2))
    save_webp(bg, dest, quality=80)


def contact_sheet(items, dest: Path, cols: int = 7, cell: int = 260, label_h: int = 22):
    n = len(items)
    rows = (n + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell + 16, rows * (cell + label_h) + 16), (245, 245, 247))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
    except Exception:
        font = ImageFont.load_default()
    for i, (name, im) in enumerate(items):
        r, c = divmod(i, cols)
        x = 8 + c * cell
        y = 8 + r * (cell + label_h)
        thumb = im.copy()
        thumb.thumbnail((cell - 8, cell - 8), Image.Resampling.LANCZOS)
        bg = Image.new("RGB", (cell - 8, cell - 8), (255, 255, 255))
        bg.paste(thumb, ((bg.width - thumb.width) // 2, (bg.height - thumb.height) // 2))
        sheet.paste(bg, (x, y))
        draw.rectangle([x, y, x + cell - 9, y + cell - 9], outline=(210, 210, 214))
        draw.text((x + 4, y + cell - 6), name, fill=(30, 30, 30), font=font)
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest, "PNG", optimize=True)
    print("contact sheet", dest, sheet.size)


def main():
    write_assets = "--write" in sys.argv
    src = DIAG_JSON if DIAG_JSON.exists() else SEED_JSON
    diags = json.loads(src.read_text())
    by_page = defaultdict(list)
    for d in diags:
        by_page[d["page"]].append(d)
    OUT_PREV.mkdir(parents=True, exist_ok=True)
    out_diag = REPO / "assets/gallery/diagrams"
    out_thumb = REPO / "assets/gallery/diagrams/thumbs"
    sheet_items, meta = [], {}
    for page in sorted(by_page):
        im_pil = load_page(page)
        results, im = assign_on_page(im_pil, page, by_page[page])
        for d in by_page[page]:
            rec = results[d["id"]]
            crop = wipe_top_fragments(despeckle(isolate_crop(im, rec)))
            sq = to_square(crop)
            crop.save(OUT_PREV / f"{d['id']}.png")
            sq.save(OUT_PREV / f"{d['id']}-sq.png")
            if write_assets:
                save_webp(sq, out_diag / f"{d['id']}.webp")
                make_thumb(sq, out_thumb / f"{d['id']}.webp")
            meta[d["id"]] = {
                "page": page,
                "box_px": list(rec["box"]),
                "box_pt": [round(v / SCALE, 1) for v in rec["box"]],
                "crop": list(crop.size),
                "square": list(sq.size),
                "ncore": rec["ncore"],
                "nlab": rec["nlab"],
            }
            sheet_items.append((d["id"], sq))
            print(
                f"  {d['id']:30} p{page:<2} core={rec['ncore']} lab={rec['nlab']} "
                f"pt={meta[d['id']]['box_pt']} px={crop.size}"
            )
    order = {d["id"]: i for i, d in enumerate(diags)}
    sheet_items.sort(key=lambda x: order[x[0]])
    contact_sheet(sheet_items, SHEET)
    Path("/tmp/pc-scrape/crop-meta.json").write_text(json.dumps(meta, indent=2))
    print("wrote", len(sheet_items), "crops; assets", "YES" if write_assets else "no")


if __name__ == "__main__":
    main()
