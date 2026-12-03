/* Product page: pick a size with toggles (type, height, width) in one door style. Photo, price, RTA/Assembled, qty, add. */
FC.boot('shop.html', function (cfg) {
  fetch('data/gallery.json', { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('gallery.json failed');
    return r.json();
  }).then(function (gallery) {
    bootProduct(cfg, gallery);
  }).catch(function (e) {
    console.warn(e);
    bootProduct(cfg, { diagrams: {}, skuMap: {}, photos: {}, construction: [], styleLifestyle: {}, typePhotos: {} });
  });
});

function bootProduct(cfg, gallery) {
  var $ = FC.$, $$ = FC.$$, esc = FC.esc, root = $('#style-root');
  var style = FC.style(FC.qs('style')) || FC.style('liberty-shaker-white') || cfg.styles[0];
  document.title = style.name + ' cabinets | Flipper Cabinets';

  var mode = FC.getMode();
  var ok = {}; FC.stylesFor && cfg.skus.forEach(function (s) { ok[s.sku] = FC.stylesFor(s.sku).some(function (x) { return x.id === style.id; }); });

  /* Build tabs -> types -> skus (only SKUs available in this style). */
  var tabs = cfg.layout.tabs.map(function (t) {
    return { id: t.id, label: t.label, more: !!t.more, types: t.types.map(function (ty) {
      var list = FC.typeSkus(ty).filter(function (s) { return ok[s.sku]; });
      if (FC.isCabinet(list[0] || {})) list.sort(function (a, b) { return a.h - b.h || a.w - b.w || (a.sku < b.sku ? -1 : 1); });
      return { label: ty.label, skus: list };
    }).filter(function (ty) { return ty.skus.length; }) };
  }).filter(function (t) { return t.types.length; });

  var sel = { hinge: '', hingeErr: false, side: 'none', tab: 'base', type: 0, h: null, sku: null, qty: 1, moreOpen: false, drawers: '' };

  function locate(code) {
    for (var a = 0; a < tabs.length; a++) for (var b = 0; b < tabs[a].types.length; b++)
      if (tabs[a].types[b].skus.some(function (s) { return s.sku === code; })) return { tab: tabs[a].id, type: b, sku: FC.sku(code) };
    return null;
  }
  function curTab() { return tabs.filter(function (t) { return t.id === sel.tab; })[0] || tabs[0]; }
  function isFlat(ty) { return !FC.isCabinet(ty.skus[0]); }
  function drawerCounts(ty) {
    var counts = [];
    (ty.skus || []).forEach(function (s) {
      var n = Number(s.drawers) || 0;
      if (s.kind === 'drawer-base' && n >= 2 && counts.indexOf(n) < 0) counts.push(n);
    });
    counts.sort(function (a, b) { return a - b; });
    return counts;
  }
  function drawerLabel(n) { return n + ' drawer'; }
  function inDrawer(ty, list) {
    if (!sel.drawers) return list;
    var n = +sel.drawers;
    return list.filter(function (s) { return s.drawers === n; });
  }
  function heights(ty) { if (isFlat(ty)) return [0]; var hs = []; inDrawer(ty, ty.skus).forEach(function (s) { if (hs.indexOf(s.h) < 0) hs.push(s.h); }); return hs; }
  function shortName(s) { return s.description.replace(/ \(packaged separately\)/, '').replace(/ \(price is per tray\)/, '').replace(/ \(96" long\)/, '').replace(/^(Wall|Base|Tall) (Skin|Filler) /, '$1 $2 ').replace('Roll-Out Tray for ', 'Tray for '); }
  function pickDefault() {
    var ty = curTab().types[sel.type], hs = heights(ty);
    var wantH = sel.tab === 'wall' ? 30 : null;
    if (hs.length > 1) sel.h = hs.indexOf(sel.h) >= 0 ? sel.h : (hs.indexOf(wantH) >= 0 ? wantH : hs[0]); else sel.h = hs[0];
    var inH = inDrawer(ty, isFlat(ty) ? ty.skus : ty.skus.filter(function (s) { return s.h === sel.h; }));
    if (!inH.length) {
      /* Drawer filter left this height empty; fall back to any size in the count. */
      inH = inDrawer(ty, ty.skus);
    }
    if (!sel.sku || !inH.some(function (s) { return s.sku === sel.sku; })) {
      var pref = sel.tab === 'wall' ? 30 : 24;
      var m = isFlat(ty) ? inH[0] : inH.filter(function (s) { return s.w === pref; })[0];
      sel.sku = (m || inH[Math.min(inH.length - 1, Math.floor(inH.length / 2))]).sku;
    }
  }

  var want = FC.qs('sku') && locate(FC.qs('sku'));
  if (want) {
    sel.tab = want.tab; sel.type = want.type; sel.sku = want.sku.sku; sel.h = want.sku.h;
    if (want.sku.kind === 'drawer-base' && want.sku.drawers >= 2) sel.drawers = String(want.sku.drawers);
    if (curTab().more) sel.moreOpen = true;
  }
  else if (FC.qs('tab') && tabs.some(function (t) { return t.id === FC.qs('tab'); })) { sel.tab = FC.qs('tab'); if (curTab().more) sel.moreOpen = true; }
  pickDefault();

  function sizeLabel(s, group) {
    var dup = group.filter(function (x) { return x.w === s.w; }).length > 1;
    return (s.w % 1 ? s.w : s.w) + '"' + (dup ? ' <small>' + esc(s.sku.replace(/^[A-Z]+/, function (m) { return m; })) + '</small>' : '');
  }

  /* Required for single-door cabinets: which side the hinges go on. Carried through cart, checkout and the order sheet. */
  function hingeBox(s) {
    if (!FC.needsHinge(s)) return '';
    return '<div class="hinge-box' + (sel.hingeErr && !sel.hinge ? ' err' : '') + '"><div class="skin-title">Hinge side <span class="req">required</span></div>' +
      '<div class="seg" role="group" aria-label="Hinge side">' + [['L', 'Left'], ['R', 'Right']].map(function (x) {
        return '<button type="button" data-hinge="' + x[0] + '" class="' + (sel.hinge === x[0] ? 'on' : '') + '" aria-pressed="' + (sel.hinge === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="small muted" style="margin-top:6px">Stand facing the cabinet. The hinges are on the side you pick.</div>' +
      (sel.hingeErr && !sel.hinge ? '<div class="err-msg" style="display:block" role="alert">Choose Left or Right to add this cabinet.</div>' : '') + '</div>';
  }

  /* "Exposed end?" add-on: Left / Right / Both adds the matching skin (qty 1 or 2 per cabinet). */
  function skinBox(s, sk, sideN) {
    var L = cfg.layout.skins;
    if (!FC.isCabinet(s)) return '<p class="skin-note">' + esc(L.explain) + '</p>';
    var head = '<div class="skin-box"><div class="skin-note"><strong>' + esc(L.noteShort) + '</strong></div>';
    if (!sk) return head + '<p class="small muted" style="margin:6px 0 0">No matching stock skin for this size. Ask us about an end panel.</p></div>';
    var k = sk.skin, up = FC.unitPrice(k.sku, style.id, 'rta');
    return head + '<div class="skin-title">Exposed end? <span class="muted">Add matching skin</span></div>' +
      '<div class="seg" role="group" aria-label="Exposed end">' + [['none', 'None'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']].map(function (x) {
        return '<button type="button" data-side="' + x[0] + '" class="' + (sel.side === x[0] ? 'on' : '') + '" aria-pressed="' + (sel.side === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="small skin-line">' + esc(k.sku) + ' &middot; ' + esc(shortName(k)) + ' &middot; ' + FC.money0(up) + ' each' + (sideN ? ' &middot; <strong>+ ' + FC.money0(up * sideN) + '</strong>' : '') + '</div>' +
      (sk.trim ? '<div class="small muted">Closest stock size (' + k.h + '" tall). Trim to fit.</div>' : '') + '</div>';
  }

  function render() {
    var tab = curTab(), ty = tab.types[sel.type], hs = heights(ty);
    var flat = isFlat(ty), inH = inDrawer(ty, flat ? ty.skus : ty.skus.filter(function (s) { return s.h === sel.h; }));
    var s = FC.sku(sel.sku), m = FC.effectiveMode(s, mode), sk = FC.isCabinet(s) ? FC.skinFor(s.sku) : null;
    var sideN = sel.side === 'both' ? 2 : sel.side === 'none' ? 0 : 1;
    var main = tabs.filter(function (t) { return !t.more; }), more = tabs.filter(function (t) { return t.more; });
    var price = FC.unitPrice(s.sku, style.id, m), alt = FC.unitPrice(s.sku, style.id, m === 'rta' ? 'assembled' : 'rta');
    var open = root.querySelector('details.more-info') && root.querySelector('details.more-info').open;

    var html =
      '<a class="back" href="' + FC.styleURL(style.id) + '">&larr; Back to shop</a>' +
      '<div class="style-head"><div class="style-thumb">' + FC.doorImg(style, '', style.name + ' door front') + '</div>' +
        '<div><h1>' + esc(style.name) + '</h1><p class="muted">Framed &middot; ' + esc(style.door || 'shaker') + ' door</p></div></div>' +
      '<div class="color-row" role="group" aria-label="Door color">' + cfg.styles.map(function (x) {
        return '<button type="button" class="color-dot' + (x.id === style.id ? ' on' : '') + '" data-color="' + x.id + '" title="' + esc(x.name) + '" aria-label="' + esc(x.name) + '" aria-pressed="' + (x.id === style.id) + '">' + FC.doorImg(x, '', '') + '</button>';
      }).join('') + '</div>' +

      '<div class="tabs" role="tablist">' + main.map(function (t) {
        return '<button type="button" role="tab" class="tab' + (t.id === sel.tab ? ' on' : '') + '" data-tab="' + t.id + '" aria-selected="' + (t.id === sel.tab) + '">' + esc(t.label) + '</button>';
      }).join('') +
      (more.length ? '<button type="button" class="tab more-link' + (more.some(function (t) { return t.id === sel.tab; }) ? ' on' : '') + '" data-more="1" aria-expanded="' + sel.moreOpen + '">More cabinets</button>' : '') + '</div>' +
      (sel.moreOpen && more.length ? '<div class="tabs sub">' + more.map(function (t) {
        return '<button type="button" role="tab" class="tab small' + (t.id === sel.tab ? ' on' : '') + '" data-tab="' + t.id + '">' + esc(t.label) + '</button>';
      }).join('') + '</div>' : '') +

      '<div class="picker">' +
        (tab.types.length > 1 ? '<div class="pick-row"><span class="lbl">Type</span><div class="pills">' + tab.types.map(function (t, i) {
          return '<button type="button" class="pill-btn' + (i === sel.type ? ' on' : '') + '" data-type="' + i + '">' + esc(t.label) + '</button>'; }).join('') + '</div></div>' : '') +
        (function () {
          var counts = drawerCounts(ty);
          if (counts.length < 2) return '';
          return '<div class="pick-row"><span class="lbl">Drawers</span><div class="seg mini" role="group" aria-label="Drawer count">' +
            '<button type="button" data-drawers="" class="' + (!sel.drawers ? 'on' : '') + '" aria-pressed="' + (!sel.drawers) + '">All</button>' +
            counts.map(function (n) {
              var on = sel.drawers === String(n);
              return '<button type="button" data-drawers="' + n + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + esc(drawerLabel(n)) + '</button>';
            }).join('') + '</div></div>';
        })() +
        (hs.length > 1 ? '<div class="pick-row"><span class="lbl">Height</span><div class="pills">' + hs.map(function (h) {
          return '<button type="button" class="pill-btn' + (h === sel.h ? ' on' : '') + '" data-h="' + h + '">' + h + '"</button>'; }).join('') + '</div></div>' : '') +
        '<div class="pick-row"><span class="lbl">' + (flat ? 'Item' : 'Width') + '</span><div class="pills">' + inH.map(function (x) {
          return '<button type="button" class="pill-btn' + (flat ? ' wide' : '') + (x.sku === sel.sku ? ' on' : '') + '" data-sku="' + esc(x.sku) + '">' + (flat ? esc(shortName(x)) : sizeLabel(x, inH)) + '</button>'; }).join('') + '</div></div>' +
      '</div>' +

      '<div class="selected" id="selected">' +
        '<div class="sel-photo">' + (function () {
          var slides = FC.gallerySlides(s, style, gallery);
          return FC.galleryHTML(slides) || (FC.cabPhoto(s, style) + '<p class="photo-note">Door style photo. Color and grain vary.</p>');
        })() + '</div>' +
        '<div class="sel-info">' +
          '<div class="sku">' + esc(s.sku) + '</div>' +
          '<h2>' + esc(s.description) + '</h2>' +
          '<div class="bigprice" id="price">' + FC.money(price) + '</div>' +
          '<div class="muted small">' + (m === 'assembled' ? 'Assembled' : 'RTA') + ' price' + (s.assembledAvailable ? ' &middot; ' + (m === 'rta' ? 'assembled ' : 'RTA ') + FC.money(alt) : ' &middot; ships as-is') + '</div>' +
          '<div class="sel-controls">' + FC.modeToggle(m, { disabledAssembled: !s.assembledAvailable }) +
            '<div class="qty"><button type="button" id="q-minus" aria-label="Less">&minus;</button><input type="number" id="qty" min="1" max="999" value="' + sel.qty + '" aria-label="Quantity"><button type="button" id="q-plus" aria-label="More">+</button></div></div>' +
          hingeBox(s) +
          skinBox(s, sk, sideN) +
          '<button class="btn block" id="add" type="button">Add to cart' + (sideN && sk ? ' + skin' + (sideN > 1 ? 's' : '') : '') + '</button>' +
          '<details class="more-info"' + (open ? ' open' : '') + '><summary>Details</summary><table class="spec">' +
            '<tr><td>Size</td><td>' + esc(FC.dims(s)) + '</td></tr>' +
            '<tr><td>Ships as</td><td>' + (m === 'assembled' ? 'Assembled' : 'RTA flat-pack') + '</td></tr>' +
            '<tr><td>Est. weight</td><td>' + FC.unitWeight(s.sku, m) + ' lb (est.)</td></tr>' +
            '<tr><td>Lead time</td><td>' + esc(FC.leadText(m === 'assembled' ? 'assembled' : 'rta')) + '</td></tr>' +
            '<tr><td>Freight</td><td>Flat ' + FC.money0(FC.freightPrice()) + ' per order. ' + esc(FC.shipAreaMessage()) + '</td></tr></table></details>' +
        '</div></div>' +
      '<p class="center muted small" style="margin-top:28px">More add-ons (moldings, fillers, panels) are in your cart.</p>';
    root.innerHTML = html;
    FC.bindGallery(root, FC.gallerySlides(s, style, gallery));
    var u = new URL(location.href); u.searchParams.set('sku', sel.sku); history.replaceState(null, '', u.pathname.split('/').pop() + u.search);
  }

  root.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-color]'))) { location.href = 'product.html?sku=' + encodeURIComponent(sel.sku) + '&style=' + encodeURIComponent(b.dataset.color); return; }
    if ((b = e.target.closest('[data-tab]'))) { sel.tab = b.dataset.tab; sel.type = 0; sel.sku = null; sel.drawers = ''; pickDefault(); render(); return; }
    if ((b = e.target.closest('[data-more]'))) {
      sel.moreOpen = !sel.moreOpen;
      if (sel.moreOpen) { var mt = tabs.filter(function (t) { return t.more; })[0]; sel.tab = mt.id; sel.type = 0; sel.sku = null; sel.drawers = ''; pickDefault(); }
      else { sel.tab = 'base'; sel.type = 0; sel.sku = null; sel.drawers = ''; pickDefault(); }
      render(); return;
    }
    if ((b = e.target.closest('[data-type]'))) { sel.type = +b.dataset.type; sel.sku = null; sel.drawers = ''; pickDefault(); render(); return; }
    if ((b = e.target.closest('[data-drawers]'))) {
      var cur = FC.sku(sel.sku), next = b.dataset.drawers || '';
      sel.drawers = next;
      if (cur) {
        var ty2 = curTab().types[sel.type];
        var pool = inDrawer(ty2, isFlat(ty2) ? ty2.skus : ty2.skus.filter(function (s) { return s.h === cur.h || !sel.h; }));
        if (!pool.some(function (s) { return s.sku === cur.sku; })) {
          var match = pool.filter(function (s) { return s.w === cur.w; })[0] || pool[0];
          sel.sku = match ? match.sku : null;
        }
      } else sel.sku = null;
      pickDefault(); render(); return;
    }
    if ((b = e.target.closest('[data-h]'))) { sel.h = +b.dataset.h; sel.sku = null; pickDefault(); render(); return; }
    if ((b = e.target.closest('[data-sku]'))) { sel.sku = b.dataset.sku; render(); return; }
    if ((b = e.target.closest('[data-hinge]'))) { sel.hinge = b.dataset.hinge; sel.hingeErr = false; render(); return; }
    if ((b = e.target.closest('[data-side]'))) { sel.side = b.dataset.side; render(); return; }
    if ((b = e.target.closest('[data-mode]')) && !b.disabled) { mode = b.dataset.mode; FC.setMode(mode); render(); return; }
    if (e.target.id === 'q-minus') { sel.qty = Math.max(1, sel.qty - 1); $('#qty').value = sel.qty; return; }
    if (e.target.id === 'q-plus') { sel.qty = Math.min(999, sel.qty + 1); $('#qty').value = sel.qty; return; }
    if (e.target.id === 'add') {
      var q = Math.max(1, parseInt($('#qty').value, 10) || 1), s = FC.sku(sel.sku), m = FC.effectiveMode(s, mode);
      if (FC.needsHinge(s) && !sel.hinge) { sel.hingeErr = true; render(); var hb = $('.hinge-box'); if (hb) hb.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      FC.addToCart({ sku: s.sku, style: style.id, mode: m, qty: q, hinge: sel.hinge });
      var sk2 = FC.isCabinet(s) ? FC.skinFor(s.sku) : null, n2 = sel.side === 'both' ? 2 : sel.side === 'none' ? 0 : 1;
      if (sk2 && n2) FC.addToCart({ sku: sk2.skin.sku, style: style.id, mode: 'rta', qty: n2 * q, note: (sel.side === 'both' ? 'Both ends' : (sel.side === 'left' ? 'Left end' : 'Right end')) + ' of ' + s.sku });
      FC.toast('Added ' + q + ' x ' + esc(s.sku) + (FC.needsHinge(s) ? ' (hinge ' + (sel.hinge === 'L' ? 'left' : 'right') + ')' : '') + (sk2 && n2 ? ' + ' + (n2 * q) + ' skin' + (n2 * q > 1 ? 's' : '') : '') + ' <a href="cart.html">View cart</a>');
    }
  });
  root.addEventListener('input', function (e) { if (e.target.id === 'qty') sel.qty = Math.max(1, parseInt(e.target.value, 10) || 1); });
  render();
}
