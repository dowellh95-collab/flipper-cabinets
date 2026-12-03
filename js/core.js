/* Flipper Cabinets demo store: shared core (config, pricing, cart, freight, page chrome).
   Everything price-related is read from data/config.json. Freight is a flat per-order charge to SC, NC, and GA. */
window.FC = (function () {
  'use strict';
  var CART_KEY = 'fc_cart_v1';
  var MODE_KEY = 'fc_mode_v1';
  var CFG = null, SKU = {}, STYLE = {}, KIT = {};

  function loadConfig() {
    if (CFG) return Promise.resolve(CFG);
    return fetch('data/config.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('config.json failed to load (' + r.status + ')');
      return r.json();
    }).then(function (c) {
      CFG = c;
      c.skus.forEach(function (s) { SKU[s.sku] = s; });
      c.styles.forEach(function (s) { STYLE[s.id] = s; });
      c.kits.forEach(function (k) { KIT[k.id] = k; });
      return c;
    });
  }

  /* ---------- formatting / dom helpers ---------- */
  function money(n) { return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money0(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function qs(name) { return new URLSearchParams(location.search).get(name); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function dims(s) { return (s.dimsApprox ? '~' : '') + s.w + '"W x ' + s.h + '"H x ' + s.d + '"D'; }

  /* ---------- pricing ---------- */
  function getMode() { var m = localStorage.getItem(MODE_KEY); return m === 'assembled' ? 'assembled' : 'rta'; }
  function setMode(m) { localStorage.setItem(MODE_KEY, m === 'assembled' ? 'assembled' : 'rta'); }

  function effectiveMode(sku, mode) { return (mode === 'assembled' && sku.assembledAvailable) ? 'assembled' : 'rta'; }

  function unitPrice(skuCode, styleId, mode, kitId) {
    var s = SKU[skuCode], st = STYLE[styleId];
    var p;
    if (effectiveMode(s, mode) === 'assembled') p = (s.assembledPrice != null) ? s.assembledPrice : s.rtaPrice * (1 + CFG.pricing.assembledUpcharge);
    else p = s.rtaPrice;
    p *= st.priceMultiplier;
    if (kitId) p *= (1 - (CFG.pricing.kitDiscountPct || 0));
    return Math.round(p * 100) / 100;
  }
  function stylesFor(skuCode) {
    var s = SKU[skuCode];
    return CFG.styles.filter(function (st) { return !s.onlyStyles || s.onlyStyles.indexOf(st.id) >= 0; });
  }
  function unitWeight(skuCode, mode) {
    var s = SKU[skuCode];
    return effectiveMode(s, mode) === 'assembled' ? s.weightAssembled : s.weightRta;
  }

  /* ---------- freight ---------- */
  function freightCfg() { return (CFG && CFG.freight) || {}; }
  function freightPrice() { return Number(freightCfg().freightPrice) || 0; }
  function jobSiteDeliveryPrice() { return Number(freightCfg().jobSiteDeliveryPrice) || 0; }
  function allowedStates() {
    return (freightCfg().allowedStates || ['SC', 'NC', 'GA']).map(function (s) { return String(s).toUpperCase(); });
  }
  function shipsTo(state) { return allowedStates().indexOf(String(state || '').trim().toUpperCase()) >= 0; }
  function shipAreaMessage() { return freightCfg().shipAreaMessage || 'We currently ship to South Carolina, North Carolina and Georgia'; }
  function shipAreaShort() { return freightCfg().shipAreaShort || 'Serving the Carolinas & Georgia'; }
  /* Flat per-order freight. Legacy freightFor(weight, zip) calls are ignored; pass { jobSite: true } to add job-site delivery. */
  function freightFor(opts) {
    if (typeof opts !== 'object' || opts == null) opts = {};
    var rate = freightPrice();
    var jobSite = !!opts.jobSite;
    var jobSiteFee = jobSite ? jobSiteDeliveryPrice() : 0;
    return { rate: rate, jobSite: jobSite, jobSiteFee: jobSiteFee, total: rate + jobSiteFee, quote: false };
  }


  /* ---------- shop layout helpers ---------- */
  /* SKUs in one layout type (matched by catalog subcategory and/or explicit SKU list). */
  function typeSkus(ty) {
    return CFG.skus.filter(function (s) { return (ty.subs && ty.subs.indexOf(s.subcategory) >= 0) || (ty.skus && ty.skus.indexOf(s.sku) >= 0); });
  }

  /* Matching skin for a cabinet. Cabinet sides are unfinished. Returns null for none, else
     { skin, exact, trim }. Rules live in config layout.skins.rules (edit there). */
  var CAB_CATS = ['Wall Cabinets', 'Base Cabinets', 'Sink Bases', 'Drawer Bases', 'Vanity Cabinets', 'Tall Cabinets'];
  function isCabinet(s) { return CAB_CATS.indexOf(s.category) >= 0; }
  function skinKey(s) {
    if (s.category === 'Wall Cabinets') return 'wall';
    if (s.category === 'Tall Cabinets') return 'tall';
    if (s.category === 'Vanity Cabinets') return 'vanity';
    if (s.category === 'Base Cabinets' || s.category === 'Sink Bases' || s.category === 'Drawer Bases') return 'base';
    return null;
  }
  function skinFor(code) {
    var s = SKU[code], key = s && skinKey(s);
    if (!key) return null;
    var cands = (CFG.layout.skins.rules[key] || []).map(function (c) { return SKU[c]; }).filter(Boolean)
      .filter(function (k) { return k.h >= s.h && k.w >= s.d - 1; }).sort(function (a, b) { return a.h - b.h; });
    if (!cands.length) return null;
    var k = cands[0];
    return { skin: k, exact: k.h === s.h && k.w <= s.d + 1, trim: !(k.h === s.h && k.w <= s.d + 1), kind: key };
  }

  /* ---------- cart ---------- */
  function readCart() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } }
  function writeCart(c) { localStorage.setItem(CART_KEY, JSON.stringify(c)); updateBadge(); }
  /* Hinge side: only single-door cabinets (Left / Right, chosen by the buyer). Side-door vanities already carry L/R in the SKU. */
  function needsHinge(s) { return !!s && isCabinet(s) && s.doors === 1 && !/^vanity-sd/.test(s.kind || ''); }
  function lineKey(l) { return [l.sku, l.style, l.mode, l.kit || '', l.note || '', l.hinge || ''].join('|'); }
  function addToCart(item) {
    var cart = readCart();
    item.mode = effectiveMode(SKU[item.sku], item.mode);
    item.qty = Math.max(1, parseInt(item.qty, 10) || 1);
    item.hinge = (needsHinge(SKU[item.sku]) && (item.hinge === 'L' || item.hinge === 'R')) ? item.hinge : '';
    var k = lineKey(item), hit = cart.filter(function (l) { return lineKey(l) === k; })[0];
    if (hit) hit.qty += item.qty; else cart.push({ sku: item.sku, style: item.style, mode: item.mode, qty: item.qty, kit: item.kit || null, note: item.note || '', hinge: item.hinge });
    writeCart(cart);
  }
  function setQty(key, qty) {
    var cart = readCart();
    cart = cart.map(function (l) { if (lineKey(l) === key) l.qty = qty; return l; }).filter(function (l) { return l.qty > 0; });
    writeCart(cart);
  }
  function setLineMode(key, mode) {
    var cart = readCart(), line = cart.filter(function (l) { return lineKey(l) === key; })[0];
    if (!line) return;
    line.mode = effectiveMode(SKU[line.sku], mode);
    var merged = [];
    cart.forEach(function (l) {
      var m = merged.filter(function (x) { return lineKey(x) === lineKey(l); })[0];
      if (m) m.qty += l.qty; else merged.push(l);
    });
    writeCart(merged);
  }
  function mergeCart(cart) {
    var merged = [];
    cart.forEach(function (l) {
      var m = merged.filter(function (x) { return lineKey(x) === lineKey(l); })[0];
      if (m) m.qty += l.qty; else merged.push(l);
    });
    return merged;
  }
  /* Set the hinge side for a whole line (L or R). */
  function setLineHinge(key, hinge) {
    var cart = readCart(), line = cart.filter(function (l) { return lineKey(l) === key; })[0];
    if (!line || !needsHinge(SKU[line.sku]) || (hinge !== 'L' && hinge !== 'R')) return;
    line.hinge = hinge; writeCart(mergeCart(cart));
  }
  /* Move one unit of a line to the opposite hinge side (to split e.g. 3 into 2L + 1R). */
  function flipOneHinge(key) {
    var cart = readCart(), line = cart.filter(function (l) { return lineKey(l) === key; })[0];
    if (!line || (line.hinge !== 'L' && line.hinge !== 'R')) return;
    var other = line.hinge === 'L' ? 'R' : 'L';
    if (line.qty > 1) { line.qty -= 1; cart.push({ sku: line.sku, style: line.style, mode: line.mode, qty: 1, kit: line.kit || null, note: line.note || '', hinge: other }); }
    else line.hinge = other;
    writeCart(mergeCart(cart));
  }
  function clearCart() { writeCart([]); }
  function cartCount() { return readCart().reduce(function (n, l) { return n + l.qty; }, 0); }

  /* Full cart with computed prices. opts may be { jobSite: true } or a leftover ZIP string (ignored). */
  function cartDetail(opts) {
    if (typeof opts !== 'object' || opts == null) opts = {};
    var lines = readCart().filter(function (l) { return SKU[l.sku] && STYLE[l.style]; }).map(function (l) {
      var up = unitPrice(l.sku, l.style, l.mode, l.kit), uw = unitWeight(l.sku, l.mode);
      return { key: lineKey(l), sku: SKU[l.sku], style: STYLE[l.style], mode: l.mode, qty: l.qty, kit: l.kit, note: l.note || '', hinge: l.hinge || '', needsHinge: needsHinge(SKU[l.sku]),
        unit: up, weightEach: uw, lineTotal: Math.round(up * l.qty * 100) / 100, lineWeight: uw * l.qty };
    });
    var subtotal = lines.reduce(function (n, l) { return n + l.lineTotal; }, 0);
    var weight = lines.reduce(function (n, l) { return n + l.lineWeight; }, 0);
    var freight = lines.length ? freightFor({ jobSite: opts.jobSite }) : { rate: 0, jobSite: false, jobSiteFee: 0, total: 0, quote: false };
    var hwOn = localStorage.getItem('fc_hw') === '1', hwBase = lines.reduce(function (n, l) { return isCabinet(l.sku) ? n + l.lineTotal : n; }, 0);
    var hwFee = hwOn ? Math.round(hwBase * (CFG.pricing.hardwareUpgradePct || 0) * 100) / 100 : 0;
    var total = subtotal + hwFee + (freight.rate || 0) + (freight.jobSiteFee || 0);
    return { lines: lines, subtotal: Math.round(subtotal * 100) / 100, hwOn: hwOn, hwFee: hwFee, hwBase: hwBase, weight: weight, freight: freight,
      total: Math.round(total * 100) / 100, units: lines.reduce(function (n, l) { return n + l.qty; }, 0),
      hingeMissing: lines.filter(function (l) { return l.needsHinge && !l.hinge; }).reduce(function (n, l) { return n + l.qty; }, 0) };
  }

  function updateBadge() {
    var n = cartCount();
    $$('.cart-count').forEach(function (el) { el.textContent = n; el.style.display = n ? 'inline-block' : 'none'; });
  }

  /* ---------- page chrome ---------- */
  var NAV = [['shop.html', 'Shop'], ['kits.html', 'Kits'], ['why-us.html', 'Why Us'], ['trade.html', 'Trade'], ['faq.html', 'FAQ']];
  function logoSvg() {
    return '<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="9" fill="#14213d"/>' +
      '<rect x="8" y="9" width="24" height="22" rx="2" fill="none" stroke="#f2a900" stroke-width="2.4"/>' +
      '<line x1="20" y1="9" x2="20" y2="31" stroke="#f2a900" stroke-width="2.4"/>' +
      '<rect x="16.2" y="18" width="1.8" height="5" fill="#f2a900"/><rect x="22" y="18" width="1.8" height="5" fill="#f2a900"/></svg>';
  }
  function mountChrome(active) {
    var top = $('#site-top'), bot = $('#site-bottom');
    var brand = CFG ? CFG.brand.name : 'Flipper Cabinets';
    if (top) {
      top.innerHTML =
        '<div class="demo-banner" role="note"><strong>DEMO SITE</strong> &middot; ' + esc(shipAreaShort()) + ' &middot; No real orders or payments</div>' +
        '<header class="site-header"><div class="container header-row">' +
        '<a class="brand" href="index.html" aria-label="' + esc(brand) + ' home">' + logoSvg() + '<span>' + esc(brand) + '</span></a>' +
        '<button class="nav-toggle" aria-label="Menu" aria-expanded="false" id="nav-toggle"><span></span><span></span><span></span></button>' +
        '<nav class="main-nav" id="main-nav">' + NAV.map(function (n) {
          return '<a href="' + n[0] + '"' + (n[0] === active ? ' class="active"' : '') + '>' + n[1] + '</a>';
        }).join('') + '</nav>' +
        '<a class="cart-link" href="cart.html" aria-label="Cart"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 7H6"/></svg><span>Cart</span><span class="cart-count" style="display:none">0</span></a>' +
        '</div></header>';
      var t = $('#nav-toggle'), nav = $('#main-nav');
      t.addEventListener('click', function () { var o = nav.classList.toggle('open'); t.setAttribute('aria-expanded', o); });
    }
    if (bot) {
      bot.innerHTML =
        '<footer class="site-footer"><div class="container footer-grid">' +
        '<div><div class="brand footer-brand">' + logoSvg() + '<span>' + esc(brand) + '</span></div>' +
        '<p>Wholesale framed cabinets, RTA or assembled. ' + esc(shipAreaShort()) + '.</p></div>' +
        '<div><h4>Shop</h4><a href="shop.html">Pick a color</a><a href="kits.html">Flipper kits</a><a href="why-us.html">Why Us</a><a href="trade.html">Trade account</a></div>' +
        '<div><h4>Help</h4><a href="faq.html">FAQ</a><a href="faq.html#damage">Damage claims</a><a href="faq.html#returns">Returns</a></div>' +
        '</div><div class="container footer-note"><strong>Demo preview.</strong> ' + esc(shipAreaMessage()) + '. Some policies are placeholders from <code>data/config.json</code>. Photos show door styles; actual color and grain vary. No payment is taken.</div></footer>';
    }
    updateBadge();
  }

  /* Boot helper: load config, mount chrome, run page fn. */
  function boot(active, fn) {
    document.addEventListener('DOMContentLoaded', function () {
      loadConfig().then(function (c) { mountChrome(active); return fn(c); }).catch(function (e) {
        console.error(e);
        var app = $('#app');
        mountChrome(active);
        if (app) app.innerHTML = '<div class="container"><div class="notice error"><strong>Could not load the catalog.</strong> ' + esc(e.message) +
          '<br>If you opened this file directly, serve the folder instead (e.g. <code>python3 -m http.server</code>) so the browser can load <code>data/config.json</code>.</div></div>';
      });
    });
  }

  return {
    boot: boot, loadConfig: loadConfig, cfg: function () { return CFG; }, sku: function (c) { return SKU[c]; },
    style: function (i) { return STYLE[i]; }, kit: function (i) { return KIT[i]; },
    money: money, money0: money0, esc: esc, qs: qs, $: $, $$: $$, dims: dims,
    getMode: getMode, setMode: setMode, effectiveMode: effectiveMode, unitPrice: unitPrice, unitWeight: unitWeight,
    leadText: function (key) {
      var s = (CFG && CFG.leadTimes && CFG.leadTimes[key]) || '';
      return String(s).replace(/\s*\(placeholder\)\s*/gi, '').replace(/\s+$/,'').replace(/\.$/, '');
    },
    freightFor: freightFor, freightPrice: freightPrice, jobSiteDeliveryPrice: jobSiteDeliveryPrice,
    allowedStates: allowedStates, shipsTo: shipsTo, shipAreaMessage: shipAreaMessage, shipAreaShort: shipAreaShort,
    stylesFor: stylesFor, typeSkus: typeSkus, skinFor: skinFor, isCabinet: isCabinet, needsHinge: needsHinge, setLineHinge: setLineHinge, flipOneHinge: flipOneHinge, addToCart: addToCart, setQty: setQty, setLineMode: setLineMode, clearCart: clearCart,
    cartCount: cartCount, cartDetail: cartDetail, readCart: readCart, updateBadge: updateBadge
  };
})();
