FC.boot('cart.html', function (cfg) {
  var $ = FC.$, $$ = FC.$$, esc = FC.esc, root = $('#cart-root');
  var ZIP_KEY = 'fc_zip';
  var L = cfg.layout;

  var addonStyle = null;
  function skuName(s) { return s.description.replace(/ \(packaged separately\)/, '').replace(/ \(96" long\)/, '').replace(/ \(price is per tray\)/, ''); }

  /* Skins suggested from what is in the cart: one row per (door color, matching skin). */
  function skinSuggestions(c) {
    var groups = {}, order = [], none = 0;
    c.lines.forEach(function (l) {
      if (!FC.isCabinet(l.sku)) return;
      var sk = FC.skinFor(l.sku.sku);
      if (!sk) { none += l.qty; return; }
      var key = l.style.id + '|' + sk.skin.sku;
      if (!groups[key]) { groups[key] = { style: l.style, skin: sk.skin, trim: sk.trim, units: 0, inCart: 0 }; order.push(key); }
      groups[key].units += l.qty;
    });
    c.lines.forEach(function (l) { var g = groups[l.style.id + '|' + l.sku.sku]; if (g) g.inCart += l.qty; });
    return { rows: order.map(function (k) { return groups[k]; }), none: none };
  }

  function panelsHtml(c, st, styleIds) {
    var sug = skinSuggestions(c), cabinets = c.lines.some(function (l) { return FC.isCabinet(l.sku); });
    var hasFridge = c.lines.some(function (l) { return l.sku.subcategory === 'Refrigerator Wall'; });
    function ok(s) { return FC.stylesFor(s.sku).some(function (x) { return x.id === st.id; }); }
    function chip(s) {
      return '<button type="button" class="addon-chip addon-add" data-sku="' + esc(s.sku) + '"><span>' + esc(skuName(s)) + '</span><b>+ ' + FC.money0(FC.unitPrice(s.sku, st.id, 'rta')) + '</b></button>';
    }
    var panels = L.skins.panelPicks.map(FC.sku).filter(function (s) { return s && ok(s); });
    if (hasFridge) panels.sort(function (a, b) { return (/^REP/.test(b.sku) ? 1 : 0) - (/^REP/.test(a.sku) ? 1 : 0); });
    var fillers = L.skins.fillerPicks.map(FC.sku).filter(function (s) { return s && ok(s); });
    var skinRows = sug.rows.map(function (g) {
      var up = FC.unitPrice(g.skin.sku, g.style.id, 'rta');
      return '<div class="skin-row"><div><strong>' + esc(g.skin.sku) + '</strong> ' + esc(skuName(g.skin)) + '<div class="muted small">' + esc(g.style.name) + ' &middot; ' + FC.money0(up) + ' each &middot; for ' + g.units + ' cabinet' + (g.units > 1 ? 's' : '') +
        (g.trim ? ' &middot; closest size, trim to fit' : '') + (g.inCart ? ' &middot; <b class="ok-text">' + g.inCart + ' in cart</b>' : '') + '</div></div>' +
        '<div class="skin-btns"><button type="button" class="btn small secondary skin-add" data-sku="' + esc(g.skin.sku) + '" data-style="' + esc(g.style.id) + '" data-n="1">+1</button>' +
        '<button type="button" class="btn small skin-add" data-sku="' + esc(g.skin.sku) + '" data-style="' + esc(g.style.id) + '" data-n="2">+2 (both ends)</button></div></div>';
    }).join('');
    return '<section class="card addons panels" id="panels"><div class="addons-head"><div><h3>Panels &amp; Skins</h3>' +
      '<p class="small" style="margin:0"><strong>' + esc(L.skins.noteShort) + '</strong></p>' +
      '<p class="muted small" style="margin:4px 0 0">' + esc(L.skins.explain) + '</p></div>' +
      '<div class="addon-style">' + FC.doorImg(st, 'swatch', '') +
      '<select id="addon-style" aria-label="Door color for add-ons">' + styleIds.map(function (id) { return '<option value="' + id + '"' + (id === st.id ? ' selected' : '') + '>' + esc(FC.style(id).name) + '</option>'; }).join('') + '</select></div></div>' +
      '<h4 class="addon-sub">Suggested skins</h4>' +
      (skinRows || (cabinets ? '<p class="muted small">No matching stock skins for these cabinets.</p>' : '<p class="muted small">Add cabinets to see suggested skins.</p>')) +
      (sug.none ? '<p class="muted small">' + sug.none + ' cabinet' + (sug.none > 1 ? 's' : '') + ' (such as over-fridge cabinets) have no stock skin. Use an end panel below.</p>' : '') +
      '<h4 class="addon-sub">End panels' + (hasFridge ? ' <span class="tag-sug">suggested for your fridge cabinet</span>' : '') + '</h4><div class="addon-quick">' + panels.map(chip).join('') + '</div>' +
      '<h4 class="addon-sub">Fillers</h4><div class="addon-quick">' + fillers.map(chip).join('') + '</div></section>';
  }

  /* "Finish your kitchen": the rest of the add-ons, matched to a door color already in the cart. */
  function addonsHtml(c) {
    var inCart = [];
    c.lines.forEach(function (l) { if (inCart.indexOf(l.style.id) < 0) inCart.push(l.style.id); });
    if (!addonStyle || !FC.style(addonStyle)) addonStyle = c.lines.length ? c.lines[c.lines.length - 1].style.id : cfg.styles[0].id;
    var st = FC.style(addonStyle), A = L.addons;
    var styleIds = inCart.length ? inCart : cfg.styles.map(function (s) { return s.id; });
    function ok(s) { return FC.stylesFor(s.sku).some(function (x) { return x.id === st.id; }); }
    function row(s) {
      return '<div class="addon-row"><div><strong>' + esc(skuName(s)) + '</strong><div class="muted small">' + esc(s.sku) + '</div></div>' +
        '<span class="addon-price">' + FC.money0(FC.unitPrice(s.sku, st.id, 'rta')) + '</span>' +
        '<button type="button" class="btn small addon-add" data-sku="' + esc(s.sku) + '">Add</button></div>';
    }
    var pop = A.popular.map(FC.sku).filter(function (s) { return s && ok(s); });
    var groups = A.groups.map(function (g) {
      var list = cfg.skus.filter(function (s) { return g.subs.indexOf(s.subcategory) >= 0 && ok(s); });
      return list.length ? '<details class="addon-group"><summary>' + esc(g.label) + ' <span class="muted">(' + list.length + ')</span></summary>' + list.map(row).join('') + '</details>' : '';
    }).join('');
    return panelsHtml(c, st, styleIds) +
      '<section class="card addons" id="addons"><div class="addons-head"><div><h3>Finish your kitchen</h3><p class="muted small" style="margin:0">Moldings, trays and more in ' + esc(st.name) + '.</p></div></div>' +
      '<div class="addon-quick">' + pop.map(function (s) {
        return '<button type="button" class="addon-chip addon-add" data-sku="' + esc(s.sku) + '"><span>' + esc(skuName(s)) + '</span><b>+ ' + FC.money0(FC.unitPrice(s.sku, st.id, 'rta')) + '</b></button>';
      }).join('') + '</div><div class="addon-groups">' + groups + '</div></section>';
  }

  function keepOpen(fn) {
    var o = $$('.addon-group').map(function (d) { return d.open; }), y = window.scrollY;
    fn(); $$('.addon-group').forEach(function (d, i) { d.open = o[i]; }); window.scrollTo(0, y);
  }

  function render() {
    var zip = localStorage.getItem(ZIP_KEY) || '';
    var c = FC.cartDetail(zip);
    if (!c.lines.length) {
      root.innerHTML = '<div class="card empty"><h2>Your cart is empty</h2><p>Add cabinets from the shop or start with a flipper kit.</p><a class="btn" href="shop.html">Shop cabinets</a> <a class="btn secondary" href="kits.html">Flipper kits</a></div>';
      return;
    }
    var f = c.freight, frHtml;
    if (f.quote) frHtml = '<strong>Freight quote required.</strong> Orders over ' + cfg.freight.quoteAboveLbs.toLocaleString() + ' lb ship by custom quote. In this demo no freight is charged.';
    else frHtml = '<div class="sum-row" style="padding:0"><span>Flat freight (' + c.weight.toLocaleString() + ' lb, tier up to ' + f.tier.upToLbs.toLocaleString() + ' lb)</span><strong>' + FC.money(f.rate) + '</strong></div>' +
      '<div class="small muted">Includes: ' + cfg.freight.includes.join(', ') + '.' + (f.zipOk ? '' : ' Enter a ZIP for zone surcharges (none set in the demo).') + '</div>';
    var hasCab = c.lines.some(function (l) { return FC.isCabinet(l.sku); });
    var hasSkin = c.lines.some(function (l) { return l.sku.subcategory === 'Skins'; });
    var reminder = hasCab ? (hasSkin ? '<p class="remind ok">Skins or panels added for exposed ends. <a href="#panels">Review</a></p>' :
      '<p class="remind">Cabinet sides are unfinished. <a href="#panels">Add skins</a> to any exposed end before you check out.</p>') : '';
    var hwPct = Math.round((cfg.pricing.hardwareUpgradePct || 0) * 100);
    root.innerHTML =
      '<div class="layout-2"><div><div class="card">' + c.lines.map(function (l) {
        var thumb = FC.isCabinet(l.sku) ? FC.cabPhoto(l.sku, l.style, { scale: l.sku.kind === 'tall' ? 1.1 : 2.4 }) : FC.cabPhoto(l.sku, l.style, { zoom: 0.3 });
        return '<div class="line" data-key="' + esc(l.key) + '"><a class="thumb" href="' + FC.productURL(l.sku.sku, l.style.id) + '">' + thumb + '</a>' +
          '<div><div class="title"><a href="' + FC.productURL(l.sku.sku, l.style.id) + '" style="color:inherit;text-decoration:none">' + esc(l.sku.sku) + '</a> <span class="muted" style="font-weight:600">' + esc(skuName(l.sku)) + '</span></div>' +
          '<div class="muted small">' + esc(l.style.name) + (l.note ? ' &middot; ' + esc(l.note) : '') + (l.kit ? ' &middot; ' + esc(FC.kit(l.kit) ? FC.kit(l.kit).name : 'kit') : '') + '</div>' +
          (l.needsHinge ? '<div class="hinge-row' + (l.hinge ? '' : ' missing') + '"><span class="small"><strong>Hinge side</strong></span>' +
            '<div class="seg mini" role="group" aria-label="Hinge side">' + [['L', 'Left'], ['R', 'Right']].map(function (x) { return '<button type="button" data-hinge="' + x[0] + '" class="' + (l.hinge === x[0] ? 'on' : '') + '" aria-pressed="' + (l.hinge === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
            (l.hinge ? (l.qty > 1 ? '<button type="button" class="link-btn small" data-flip="1">Move 1 to ' + (l.hinge === 'L' ? 'Right' : 'Left') + '</button>' : '') : '<span class="small err-text">Required: choose Left or Right</span>') + '</div>' : '') +
          '<div class="ctrl">' + FC.modeToggle(l.mode, { mini: true, disabledAssembled: !l.sku.assembledAvailable }) +
          '<div class="qty"><button type="button" data-act="dec" aria-label="Less">&minus;</button><input type="number" min="1" max="999" value="' + l.qty + '" data-act="qty" aria-label="Quantity"><button type="button" data-act="inc" aria-label="More">+</button></div>' +
          '<button type="button" class="link-btn" data-act="rm">Remove</button></div></div>' +
          '<div class="lt" style="text-align:right"><div style="font-weight:800;color:var(--navy)">' + FC.money(l.lineTotal) + '</div><div class="muted small">' + FC.money(l.unit) + ' each</div></div></div>';
      }).join('') + '</div>' +
      addonsHtml(c) +
      '<p style="margin-top:14px"><a href="shop.html">&larr; Continue shopping</a> &nbsp;&middot;&nbsp; <button type="button" class="link-btn" id="clear">Clear cart</button></p></div>' +
      '<aside class="card summary"><h3>Order summary</h3>' +
        '<div class="sum-row"><span>Subtotal (' + c.units + ' item' + (c.units === 1 ? '' : 's') + ')</span><strong>' + FC.money(c.subtotal) + '</strong></div>' +
        (hasCab && hwPct ? '<label class="check hw"><input type="checkbox" id="hw"' + (c.hwOn ? ' checked' : '') + '><span>Upgrade hardware (Salice), +' + hwPct + '% on cabinets' + (c.hwOn ? ': <b>' + FC.money(c.hwFee) + '</b>' : '') + '</span></label>' : '') +
        '<div class="freight-box"><label for="zip">Freight estimate</label><div class="row"><div class="field" style="min-width:110px"><input type="text" inputmode="numeric" maxlength="5" id="zip" placeholder="ZIP code" value="' + esc(zip) + '"></div><button type="button" class="btn secondary small" id="zip-go">Update</button></div><div style="margin-top:10px">' + frHtml + '</div></div>' +
        '<div class="sum-row"><span>Freight</span><strong>' + (f.quote ? 'Quote' : FC.money(f.rate)) + '</strong></div>' +
        '<div class="sum-row"><span class="muted">Sales tax</span><span class="muted">Calculated at checkout</span></div>' +
        '<div class="sum-row total"><span>Total</span><span>' + FC.money(c.total) + (f.quote ? '+' : '') + '</span></div>' +
        reminder +
        (c.hingeMissing ? '<p class="remind err">Choose a hinge side (Left or Right) for ' + c.hingeMissing + ' single-door cabinet' + (c.hingeMissing > 1 ? 's' : '') + ' before you check out.</p>' : '') +
        '<a class="btn block" href="checkout.html" style="margin-top:14px">Go to demo checkout</a>' +
        '<p class="small muted" style="margin:10px 0 0">Demo mode: no payment is taken. Freight rates and weights are placeholders.</p></aside></div>';
  }

  root.addEventListener('click', function (e) {
    var line = e.target.closest('.line');
    if (line) {
      var key = line.dataset.key, cur = FC.cartDetail().lines.filter(function (l) { return l.key === key; })[0];
      var hb = e.target.closest('[data-hinge]');
      if (hb) { FC.setLineHinge(key, hb.dataset.hinge); render(); return; }
      if (e.target.closest('[data-flip]')) { FC.flipOneHinge(key); render(); return; }
      var mb = e.target.closest('.seg button');
      if (mb && !mb.disabled) { FC.setLineMode(key, mb.dataset.mode); render(); return; }
      var act = e.target.dataset.act;
      if (act === 'inc') { FC.setQty(key, cur.qty + 1); render(); }
      else if (act === 'dec') { FC.setQty(key, cur.qty - 1); render(); }
      else if (act === 'rm') { FC.setQty(key, 0); render(); }
      return;
    }
    var sa = e.target.closest('.skin-add');
    if (sa) { keepOpen(function () { FC.addToCart({ sku: sa.dataset.sku, style: sa.dataset.style, mode: 'rta', qty: +sa.dataset.n }); render(); }); FC.toast('Added ' + sa.dataset.n + ' x ' + esc(sa.dataset.sku)); return; }
    var ad = e.target.closest('.addon-add');
    if (ad) { keepOpen(function () { FC.addToCart({ sku: ad.dataset.sku, style: addonStyle, mode: 'rta', qty: 1 }); render(); }); FC.toast('Added ' + esc(ad.dataset.sku) + ' to your order'); return; }
    if (e.target.id === 'clear') { FC.clearCart(); render(); }
    if (e.target.id === 'zip-go') { localStorage.setItem(ZIP_KEY, $('#zip').value.trim()); render(); }
  });
  root.addEventListener('change', function (e) {
    if (e.target.id === 'addon-style') { addonStyle = e.target.value; keepOpen(render); return; }
    if (e.target.id === 'hw') { localStorage.setItem('fc_hw', e.target.checked ? '1' : '0'); render(); return; }
    if (e.target.dataset.act === 'qty') {
      var key = e.target.closest('.line').dataset.key;
      FC.setQty(key, Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 1))); render();
    }
    if (e.target.id === 'zip') { localStorage.setItem(ZIP_KEY, e.target.value.trim()); render(); }
  });
  render();
});
