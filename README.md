# Flipper Cabinets (demo store)

A static, mobile-friendly demo store for wholesale framed cabinets (RTA or assembled), shipped by freight to flippers, investors and contractors.
Pure HTML/CSS/JS, no build step, no server. **Demo mode: no real payments or orders.**

## Run locally
```
python3 -m http.server 8000     # then open http://localhost:8000
```
(Opening the files with `file://` will not work: the pages load `data/config.json` with `fetch`.)

## Pages
`index.html` home · `shop.html` catalog (filter by door color and type: Base, Wall, Fridge & Appliance, Panels/Skins/Fillers, Moldings & Trim, More: Tall, Vanity, Valances & Extras, Options & Samples) · `product.html` product page with size toggles and the "Exposed end? add skin" option ·
`kits.html` flipper kits (10x10, 10x12, L-shape) · `trade.html` trade-account signup (demo form) · `faq.html` ·
`cart.html` (freight estimator) · `checkout.html` (demo) · `order-confirmation.html`

## Edit prices, weights, freight: `data/config.json`
Everything on the site comes from this one file.

| Where | What |
|---|---|
| `skus[]` | one entry per cabinet/accessory: `sku`, `description`, `category`, `subcategory`, `w`/`h`/`d` (inches), `rtaPrice`, `assembledPrice`, `assembledAvailable`, `weightRta`, `weightAssembled` (lb), `onlyStyles` (optional) |
| `assembledPrice` | `null` = RTA price x (1 + `pricing.assembledUpcharge`). Type a number to override per SKU. |
| `pricing.assembledUpcharge` | `0.10` = +10% (matches the price list's "assembled = +10% on total"). |
| `pricing.kitDiscountPct` | percent off each piece when bought as a kit (0 = none). |
| `styles[]` | door styles: `name`, `priceMultiplier` (1.0 = list price; raise/lower per style), images. |
| `freight.tiers[]` | flat freight by total order weight: `upToLbs` -> `rate` (includes liftgate + residential + curbside). `quoteAboveLbs` = switch to "quote required". `zoneSurchargeByZipFirstDigit` adds a surcharge by ZIP's first digit. |
| `leadTimes`, `faq[]` | lead-time wording and FAQ text (FAQ answers can use `{{lead.rta}}`, `{{freight.quoteAboveLbs}}`, `{{pricing.assembledUpcharge}}`). |
| `kits[]` | kit piece lists (SKU + qty). |
| `layout.tabs[]` | how the shop and product page group SKUs into types (by catalog `subs` and/or explicit `skus`). |
| `layout.skins` | which skin SKUs match which cabinet type (`rules`), plus the unfinished-sides note and skin-vs-end-panel explainer. |
| `layout.addons` | cart add-ons ("Finish your kitchen"). |
| `pricing.hardwareUpgradePct` | `0.15` = Salice hardware upgrade, applied in the cart to cabinet lines. |

**What is real and what is placeholder**
- `rtaPrice` values are the starting prices from the supplier price list (framed cabinets; one price list covers all framed door styles).
- `weightRta` / `weightAssembled` are **estimates** computed from the box size, not catalog weights.
- `freight.tiers`, `leadTimes`, FAQ policy wording are **placeholders**.
- Vanity, base-angle, valance and similar items have `dimsApprox: true`: the price list does not state every dimension.

`tools/build_catalog.py` regenerates `config.json` from the supplier's text price list (not included in this repo). Re-running it **resets** your edits.

## Swapping the demo checkout for Stripe or Shopify
`js/checkout-provider.js` is the only place that touches payment. `checkout.js` builds an `order` object and calls
`FC.checkout.provider().createOrder(order)`, and `mountPayment(el)` draws the payment UI.
Add a provider (see the commented `stripe` / `shopify` stubs), then set `"checkout.provider"` in `config.json`.
Shopify: create a Storefront API cart from `order.lines`, resolve with `{ redirect: checkoutUrl }`.
Trade signup: set `forms.tradeSignupEndpoint` to a form endpoint (Formspree, Netlify, etc.) to send applications for real.

## Images
`assets/doors/` holds the door-style photos (used with the dealer's go-ahead); `assets/photos/` holds the home hero photo and an open-cabinet photo.
Cabinet fronts are shown with the real door photos (cropped to each cabinet's proportions), not drawings. Confirm image permissions before a public launch.
