#!/usr/bin/env python3
"""Flipper Cabinets order JSON -> Premium Choice quote XML (ProKitchen format).

Server-side twin of js/pcxml.js (same rules, same output). Use it from a Shopify
webhook handler or by hand.

    python3 tools/order_to_pcxml.py order.json -o out/
    python3 tools/order_to_pcxml.py order.json -o out/ --catalog-prices ../flipper-cabinets-src/dealer-costs.json
    python3 tools/order_to_pcxml.py order.json -o out/ --dealer-from ProKitchen-export.xml

Writes, per door style x assembly choice, one  PC-<order>-<style>-<RTA|ASM>.xml,
plus  <order>-entry-sheet.txt  (the manual entry list: SKU - qty - Hinge: L/R).

Rules
- One XML per door style x assembled/RTA (the format has one Door Style and one Assembled option).
  Accessories go with the RTA file for that style when there is one.
- SKUs are bare (B12, BF3). Door style is in the options block.
- Hinge side is NEVER written to the XML. It is only in the entry sheet.
- Options & Samples SKUs (cut depth, sample doors) are not exported; they are listed on the sheet.
- price is 0.0 unless --catalog-prices is given. That file is PRIVATE (dealer costs live in it);
  only its catalogSuggested field is read, and the output never contains a dealer cost.

Order JSON shape:
  {"id","placedAt","customer":{name,email,phone,company},"shipTo":{street,city,state,zip,notes},
   "hardwareUpgrade":0,"lines":[{"sku","styleId","mode":"rta|assembled","qty","note","hinge":"L|R|"}]}
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

REPO = Path(__file__).resolve().parents[1]

STATES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}
DESC = {"Full Height Base": "Base Full Height Cabinets", "2-Drawer Base": "2 Drawer Base", "3-Drawer Base": "3 Drawer Base", "Farm Sink Base": "Farm Sink Cabinets"}
CAB_CATS = ["Wall Cabinets", "Base Cabinets", "Sink Bases", "Drawer Bases", "Vanity Cabinets", "Tall Cabinets"]
BLANK_ADDR = {"address": "", "city": "", "state": "", "zip": "", "country": ""}


def esc(s) -> str:
    return escape(re.sub(r"\s*[\r\n]+\s*", " ", "" if s is None else str(s)), {'"': "&quot;"})


def num(n) -> str:
    n = float(n or 0)
    return f"{n:.1f}" if n == int(n) else repr(n)


def el(name, body, d):
    pad = "    " * d
    if body is None or body == "":
        return f"{pad}<{name}/>\n"
    if isinstance(body, list):
        return f"{pad}<{name}>\n" + "".join(body) + f"{pad}</{name}>\n"
    return f"{pad}<{name}>{esc(body)}</{name}>\n"


def attr_el(name, attr, body, d):
    pad = "    " * d
    return f"{pad}<{name} {attr}>\n" + "".join(body) + f"{pad}</{name}>\n"


def is_cabinet(s): return s["category"] in CAB_CATS
def is_option(s): return s["category"] == "Options & Samples"
def needs_hinge(s): return is_cabinet(s) and s.get("doors") == 1 and not (s.get("kind") or "").startswith("vanity-sd")


def describe(s):
    c = s["sku"]
    for pat, name in ((r"^REP", "Refrigerator End Panel"), (r"^BP\d", "Back Panel"), (r"^BS\d", "Base Skin"), (r"^WS\d", "Wall Skin"),
                      (r"^TS\d", "Tall Skin"), (r"^BF\d", "Base Filler"), (r"^WF\d", "Wall Filler"), (r"^TF\d", "Tall Filler")):
        if re.search(pat, c):
            return name
    if is_cabinet(s):
        return DESC.get(s["subcategory"], s["subcategory"])
    return re.sub(r"\s*\(.*$", "", str(s.get("description") or c))


def counts(s):
    k, dr, dd = s.get("kind") or "", s.get("drawers") or 0, s.get("doors") or 0
    if not is_cabinet(s):
        return [0, 0, 0]
    if k.startswith("wall"):
        return [dd, 0, dr]
    if k in ("tall", "oven"):
        return [(dd + 1) // 2, dd // 2, dr]
    return [0, dd, dr]


def dims(s):
    w, h, d = s["w"], s["h"], s["d"]
    if re.match(r"^(BS|WS|TS)\d", s["sku"]) and d == 0.25:
        w, d = d, w
    return [w, h, d]


def groups(order, cfg):
    skus = {s["sku"]: s for s in cfg["skus"]}
    styles = {s["id"]: s for s in cfg["styles"]}
    by_name = {s["name"]: s for s in cfg["styles"]}
    by_key, keys, manual, unknown = {}, [], [], []
    for l in order.get("lines", []):
        s = skus.get(l.get("sku"))
        st = styles.get(l.get("styleId")) or by_name.get(l.get("style"))
        if not s or not st:
            unknown.append(l); continue
        if is_option(s):
            manual.append({"line": l, "sku": s, "style": st}); continue
        mode = "assembled" if (l.get("mode") == "assembled" and s.get("assembledAvailable")) else "rta"
        key = st["id"] + "|" + (mode if is_cabinet(s) else "acc")
        if key not in by_key:
            by_key[key] = {"styleId": st["id"], "style": st, "mode": mode if is_cabinet(s) else "acc", "lines": []}
            keys.append(key)
        by_key[key]["lines"].append({"line": l, "sku": s})
    out = [by_key[k] for k in keys if by_key[k]["mode"] != "acc"]
    for k in keys:
        g = by_key[k]
        if g["mode"] != "acc":
            continue
        host = next((x for x in out if x["styleId"] == g["styleId"] and x["mode"] == "rta"), None) or \
               next((x for x in out if x["styleId"] == g["styleId"]), None)
        if host:
            host["lines"] += g["lines"]
        else:
            g["mode"] = "rta"; out.append(g)
    return {"groups": out, "manual": manual, "unknown": unknown}


def person(first, last, email, phone, company, addr, with_invoice):
    def a(n):
        return el(n, [el("address", addr["address"], 4), el("city", addr["city"], 4), el("state", addr["state"], 4), el("zip", addr["zip"], 4), el("country", addr["country"], 4)], 3)
    kids = [el("firstName", first, 3), el("lastName", last, 3), el("email", email, 3), el("phoneWork", phone, 3), el("phoneHome", "", 3),
            el("phoneMobile", "", 3), el("fax", "", 3), el("company", company, 3), a("mailingAddress"), a("shipmentAddress")]
    if with_invoice:
        kids.append(a("invoiceTo"))
    return kids


def date_parts(iso):
    try:
        d = datetime.fromisoformat(iso) if iso else datetime.now()
    except ValueError:
        d = datetime.now()
    return [el("mm", str(d.month), 4), el("dd", str(d.day), 4), el("yyyy", str(d.year), 4)]


def filename_for(order, g):
    oid = re.sub(r"[^A-Za-z0-9_-]", "", str(order.get("id") or "order"))
    return f"PC-{oid}-{g['style'].get('pcCode') or g['styleId']}-{'ASM' if g['mode'] == 'assembled' else 'RTA'}.xml"


def build_group(order, cfg, g, dealer=None, prices=None):
    X, assembled, st = cfg["pcxml"], g["mode"] == "assembled", g["style"]
    cust, ship = order.get("customer") or {}, order.get("shipTo") or {}
    nm = str(cust.get("name") or "").strip()
    sp = nm.rfind(" ")
    first = nm[:sp] if sp > 0 else ""
    last = nm[sp + 1:] if sp > 0 else (nm or "Unassigned")
    addr = {"address": ship.get("street", ""), "city": ship.get("city", ""), "state": STATES.get(str(ship.get("state", "")).upper(), ship.get("state", "")),
            "zip": ship.get("zip", ""), "country": "United States"}
    dealer = dealer or {}
    notes = " | ".join(x for x in (f"Flipper Cabinets order {order['id']}" if order.get("id") else "", ship.get("notes") or "") if x)

    # Hinge side is not exported, so L and R lines of one SKU collapse into a single XML line.
    merged, seen = [], {}
    for x in g["lines"]:
        k = x["sku"]["sku"] + "|" + ("" if is_cabinet(x["sku"]) else (x["line"].get("note") or ""))
        if k in seen:
            seen[k]["line"] = {"qty": seen[k]["line"]["qty"] + x["line"]["qty"], "note": seen[k]["line"].get("note"), "sku": x["line"]["sku"]}
        else:
            seen[k] = {"sku": x["sku"], "line": {"qty": x["line"]["qty"], "note": x["line"].get("note"), "sku": x["line"]["sku"]}}
            merged.append(seen[k])
    items = []
    for i, x in enumerate(merged):
        s, ln = x["sku"], x["line"]
        c, dm = counts(s), dims(s)
        price = (prices or {}).get(s["sku"], 0)
        items.append(el("ItemInfo", [
            el("itemNo", str(i + 1), 5), el("sku", s["sku"], 5), el("factoryCode", s["sku"], 5), el("qty", num(ln.get("qty")), 5), el("description", describe(s), 5),
            el("note", "" if is_cabinet(s) else (ln.get("note") or ""), 5), el("width", num(dm[0]), 5), el("height", num(dm[1]), 5), el("depth", num(dm[2]), 5),
            el("numUpperDoors", str(c[0]), 5), el("numLowerDoors", str(c[1]), 5), el("numDrawers", str(c[2]), 5),
            el("hinge", "", 5), el("price", num(price), 5), el("uom", "each", 5)], 4))

    def opt(name, value, code=""):
        return el("option", [el("name", name, 5), el("value", value, 5), el("factoryCode", code, 5)], 4)

    totals = []
    if assembled:
        totals.append(el("TotalPageOption", [el("name", f"Assembled ({num(X['assemblyPct'])}%)", 5), el("price", "0.0", 5)], 4))
    totals.append(el("TotalPageOption", [el("name", "Upgrade to Salices Slides and Hinges (0.0%)", 5), el("price", "0.0", 5)], 4))
    totals.append(el("TotalPageOption", [el("name", "Rush Shipping (0.0%)", 5), el("price", "0.0", 5)], 4))

    placed = order.get("placedAt")
    xml = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + el("xml", [
        attr_el("projectDetails", f'Source="{esc(X["source"])}"', [
            el("design", [el("contractNo", "", 3), el("orderNo", order.get("id") or "", 3), el("designStatus", "", 3), el("processedBy", "", 3), el("notes", notes, 3),
                          el("dateCreated", date_parts(placed), 3), el("lastModifiedDate", date_parts(placed), 3)], 2),
            el("dealer", person(dealer.get("firstName", ""), dealer.get("lastName", ""), dealer.get("email", ""), dealer.get("phone", ""),
                                dealer.get("company", ""), dealer.get("address") or BLANK_ADDR, False), 2),
            el("customer", person(first, last, cust.get("email", ""), re.sub(r"\D", "", str(cust.get("phone") or "")), cust.get("company", ""), addr, True), 2),
            el("designer", person("", "", "", "", "", BLANK_ADDR, False), 2),
            el("reviewer", person("", "", "", "", "", BLANK_ADDR, False), 2),
        ], 1),
        el("catalogs", [el("catalog", [
            el("catalogName", X["catalogName"], 3), el("originalCatalog", X["catalogName"], 3), el("catalogCode", "", 3),
            el("options", [opt("Cabinet Line", X["cabinetLine"]), opt("Door Style", st["name"], st.get("pcCode", "")), opt("Finish", st["name"]),
                           opt("Assembled", X["assembledValue"] if assembled else X["rtaValue"]), opt("Delivery", X["delivery"]),
                           opt("Job Site Delivery", "Yes" if order.get("jobSiteDelivery") else X["jobSiteDelivery"]), opt("Upgrade to Salices Slides and Hinges", X["salice"]),
                           opt("Rush Shipping", X["rush"])], 3),
            el("Items", items, 3), el("TotalPage", totals, 3)], 2)], 1),
    ], 0)
    return xml.replace("\n", "\r\n")  # ProKitchen writes CRLF line endings; match it


def order_sheet(order, cfg):
    r, ship, cust = groups(order, cfg), order.get("shipTo") or {}, order.get("customer") or {}
    X = [f"PREMIUM CHOICE ENTRY SHEET - Flipper Cabinets order {order.get('id', '')}",
         "Ship to: " + ", ".join(p for p in [cust.get("company"), cust.get("name")] if p) + f", {ship.get('street')}, {ship.get('city')}, {ship.get('state')} {ship.get('zip')}" +
         (f" | {cust['phone']}" if cust.get("phone") else "")]
    if ship.get("notes"):
        X.append(f"Delivery notes: {ship['notes']}")
    X.append("Hinge side is NOT in the XML. Set it by hand in the portal using the lists below.")
    for g in r["groups"]:
        X += ["", f"=== {g['style']['name']} ({g['style'].get('pcCode') or 'code unknown'}) - {'ASSEMBLED' if g['mode'] == 'assembled' else 'RTA'}  [{filename_for(order, g)}] ==="]
        any_ = False
        for x in g["lines"]:
            if not needs_hinge(x["sku"]):
                continue
            any_ = True
            h = x["line"].get("hinge")
            X.append(f"{x['sku']['sku']} - {x['line']['qty']} - Hinge: {h if h in ('L', 'R') else 'NOT SET'}")
        if not any_:
            X.append("(no single-door cabinets: no hinge entry needed)")
    if r["manual"]:
        X += ["", "=== Not in the XML: add by hand ==="]
        X += [f"{m['sku']['sku']} - {m['line']['qty']} - {m['sku']['description']} ({m['style']['name']})" for m in r["manual"]]
    if r["unknown"]:
        X += ["", "=== Unrecognized lines (not exported) ==="] + [f"{l.get('sku')} - {l.get('qty')}" for l in r["unknown"]]
    if order.get("hardwareUpgrade"):
        X += ["", 'Customer asked for the hardware upgrade: select "Upgrade to Salices Slides and Hinges" in the portal.']
    return "\n".join(X) + "\n"


def dealer_from_xml(path: Path) -> dict:
    d = ET.parse(path).getroot().find("projectDetails/dealer")
    t = lambda n, e=d: (e.findtext(n) or "").strip()
    a = d.find("shipmentAddress")
    return {"firstName": t("firstName"), "lastName": t("lastName"), "email": t("email"), "phone": t("phoneWork"), "company": t("company"),
            "address": {k: t(k, a) for k in ("address", "city", "state", "zip", "country")}}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("order", help="order JSON")
    ap.add_argument("-o", "--out", default=".", help="output directory (default .)")
    ap.add_argument("--config", default=str(REPO / "data" / "config.json"))
    ap.add_argument("--catalog-prices", help="PRIVATE dealer-costs.json; use its catalogSuggested as <price> (no costs are written)")
    ap.add_argument("--dealer-from", help="a ProKitchen export XML whose <dealer> block to copy (keep the result private)")
    ap.add_argument("--stdout-sheet", action="store_true", help="also print the entry sheet")
    a = ap.parse_args(argv)

    cfg = json.loads(Path(a.config).read_text())
    order = json.loads(Path(a.order).read_text())
    prices = None
    if a.catalog_prices:
        prices = {i["sku"]: i["catalogSuggested"] for i in json.loads(Path(a.catalog_prices).read_text())["items"]}
    dealer = dealer_from_xml(Path(a.dealer_from)) if a.dealer_from else None

    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    r = groups(order, cfg)
    for g in r["groups"]:
        p = out / filename_for(order, g)
        p.write_bytes(build_group(order, cfg, g, dealer, prices).encode("utf-8"))
        print(f"wrote {p} ({len(g['lines'])} cart lines)")
    sheet = order_sheet(order, cfg)
    sp = out / (re.sub(r"[^A-Za-z0-9_-]", "", str(order.get("id") or "order")) + "-entry-sheet.txt")
    sp.write_text(sheet, encoding="utf-8")
    print(f"wrote {sp}")
    if a.stdout_sheet:
        print("\n" + sheet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
