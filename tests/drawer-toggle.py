#!/usr/bin/env python3
"""Playwright checks for the All / 2 drawer / 3 drawer shop and product toggle."""
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8777"
SHOT = Path("/workspace/flipper-cabinets-shots/drawer-toggle.png")
failed = 0


def ok(cond, msg):
    global failed
    if cond:
        print("OK:", msg)
    else:
        failed += 1
        print("FAIL:", msg)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})

        page.goto(BASE + "/shop.html?style=liberty-shaker-white", wait_until="networkidle")
        page.wait_for_selector("#drawer-slot")
        ok(page.locator("#drawer-slot").is_visible(), "drawer toggle visible on Base shop")
        labels = page.locator("#drawer-seg .seg button").all_text_contents()
        ok(labels == ["All", "2 drawer", "3 drawer"], f"shop labels: {labels}")
        ok(page.locator('#drawer-seg [data-drawers=""]').evaluate("el => el.classList.contains('on')"), "All is selected by default")

        page.click('#drawer-seg [data-drawers="2"]')
        page.wait_for_timeout(200)
        ok("drawers=2" in page.url, f"URL has drawers=2: {page.url}")
        two = page.eval_on_selector_all("#results .pcard", "els => els.map(e => e.dataset.sku).sort()")
        ok(two == ["2DB27", "2DB30", "2DB36"], f"2-drawer SKUs: {two}")

        SHOT.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(SHOT), full_page=False)
        print("screenshot:", SHOT)

        page.click('#drawer-seg [data-drawers="3"]')
        page.wait_for_timeout(200)
        three = page.eval_on_selector_all("#results .pcard", "els => els.map(e => e.dataset.sku).sort()")
        ok(
            three == ["3DB12", "3DB15", "3DB18", "3DB21", "3DB24", "3DB27", "3DB30", "3DB36"],
            f"3-drawer SKUs: {three}",
        )

        page.select_option("#f-sub", label="Drawer")
        page.wait_for_timeout(150)
        ok(page.locator("#drawer-slot").is_visible(), "toggle stays visible when Kind is Drawer")
        page.select_option("#f-sub", label="Standard")
        page.wait_for_timeout(150)
        ok(not page.locator("#drawer-slot").is_visible(), "toggle hides when Kind is Standard")

        page.click('#type-tabs [data-tab="base"]')
        page.select_option("#f-sub", value="")
        page.wait_for_timeout(150)
        ok(page.locator("#drawer-slot").is_visible(), "toggle returns on Base / All kinds")

        page.click('#type-tabs [data-tab="wall"]')
        page.wait_for_timeout(150)
        ok(not page.locator("#drawer-slot").is_visible(), "toggle hidden on Wall")

        page.goto(BASE + "/shop.html?style=liberty-shaker-white&drawers=2", wait_until="networkidle")
        page.wait_for_selector("#drawer-slot")
        ok(
            page.locator('#drawer-seg [data-drawers="2"]').evaluate("el => el.classList.contains('on')"),
            "deep link drawers=2",
        )
        page.evaluate(
            """() => {
              const f = document.querySelector('#filters');
              const y = f.getBoundingClientRect().bottom + window.scrollY + 80;
              document.body.style.minHeight = (y + window.innerHeight) + 'px';
              window.scrollTo(0, y);
            }"""
        )
        page.wait_for_timeout(250)
        mini_on = page.evaluate("document.body.classList.contains('filters-mini-on')")
        mini_text = page.locator("#mini-label").text_content() or ""
        ok(mini_on, "slim sticky bar appears after scroll")
        ok("2 drawer" in mini_text, f"mini bar mentions 2 drawer: {mini_text}")

        page.goto(BASE + "/product.html?sku=2DB30&style=liberty-shaker-white", wait_until="networkidle")
        page.wait_for_selector('.picker [aria-label="Drawer count"]')
        ok(
            page.locator('.picker [data-drawers="2"]').evaluate("el => el.classList.contains('on')"),
            "product opens on 2 drawer",
        )
        ok(page.locator(".sel-info .sku").text_content().strip() == "2DB30", "SKU 2DB30")
        widths2 = page.eval_on_selector_all('.pills [data-sku]', "els => els.map(e => e.dataset.sku).sort()")
        ok(widths2 == ["2DB27", "2DB30", "2DB36"], f"width pills are 2-drawer: {widths2}")

        page.click('.picker [data-drawers="3"]')
        page.wait_for_timeout(200)
        sku3 = page.locator(".sel-info .sku").text_content().strip()
        ok(sku3 == "3DB30", f'switching to 3 drawer keeps 30" width: {sku3}')
        ok("sku=3DB30" in page.url, "URL updated to 3DB30")
        widths3 = page.eval_on_selector_all('.pills [data-sku]', "els => els.map(e => e.dataset.sku).sort()")
        ok(
            widths3 == ["3DB12", "3DB15", "3DB18", "3DB21", "3DB24", "3DB27", "3DB30", "3DB36"],
            f"width pills are 3-drawer: {widths3}",
        )

        page.click('.picker [data-drawers=""]')
        page.wait_for_timeout(200)
        widths_all = page.eval_on_selector_all('.pills [data-sku]', "els => els.length")
        ok(widths_all == 11, f"All shows 11 drawer-base widths: {widths_all}")
        ok(page.locator(".sel-info .sku").text_content().strip() == "3DB30", "All keeps current SKU")

        body = page.content()
        ok(not any(s in body.lower() for s in ("dealercost", "0.2205", "your cost")), "no dealer cost leaked on product page")

        browser.close()

    if failed:
        raise SystemExit(f"{failed} failure(s)")
    print("\nAll checks passed")


if __name__ == "__main__":
    main()
