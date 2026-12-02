FC.boot('shop.html', function (cfg) {
  var $ = FC.$, esc = FC.esc, root = $('#product-root');
  var sku = FC.qs('sku'), s = FC.sku(sku);
  if (!s) { root.innerHTML = '<div class="notice error" style="margin:30px 0">Product not found. <a href="shop.html">Back to the shop</a></div>'; return; }
  var avail = FC.stylesFor(sku);
  var styleId = FC.qs('style'); if (!styleId || !avail.some(function (x) { return x.id === styleId; })) styleId = avail[0].id;
  var mode = FC.qs('mode') || FC.getMode(); mode = FC.effectiveMode(s, mode);
  var qty = 1;

  function render() {
    var st = FC.style(styleId), m = FC.effectiveMode(s, mode);
    var price = FC.unitPrice(sku, styleId, m), rta = FC.unitPrice(sku, styleId, 'rta'), asm = FC.unitPrice(sku, styleId, 'assembled');
    var wt = FC.unitWeight(sku, m);
    document.title = s.sku + ' ' + st.name + ' | Flipper Cabinets';
    var lead = m === 'assembled' ? cfg.leadTimes.assembled : cfg.leadTimes.rta;
    var rel = cfg.skus.filter(function (x) { return x.sku !== sku && x.category === s.category && (!x.onlyStyles || x.onlyStyles.indexOf(styleId) >= 0); }).slice(0, 4);
    root.innerHTML =
      '<div class="crumbs"><a href="index.html">Home</a> / <a href="shop.html">Shop</a> / <a href="shop.html?cat=' + encodeURIComponent(s.category) + '">' + esc(s.category) + '</a> / ' + esc(s.sku) + '</div>' +
      '<div class="product"><div>' +
        '<div class="gallery"><span class="badge-mode">' + (m === 'assembled' ? 'ASSEMBLED' : 'RTA FLAT-PACK') + '</span>' + FC.art.cabinetSVG(s, st) + '</div>' +
        '<div class="card door-sample"><img src="' + st.image + '" alt="' + esc(st.name) + ' door sample"><div><strong>' + esc(st.name) + '</strong><div class="muted small">Door style sample. The drawing above is an illustration; actual color and grain vary.</div></div></div>' +
      '</div><div>' +
        '<h1>' + esc(s.description) + '</h1>' +
        '<div class="muted">SKU ' + esc(s.sku) + ' &middot; ' + esc(st.name) + '</div>' +
        '<div class="opt"><div class="bigprice">' + FC.money(price) + '</div>' +
        (s.assembledAvailable ? '<div class="muted small">RTA ' + FC.money(rta) + ' &middot; Assembled ' + FC.money(asm) + (s.assembledPrice == null ? ' (+' + Math.round(cfg.pricing.assembledUpcharge * 100) + '%)' : '') + '</div>' : '<div class="muted small">Ships flat. No assembled version.</div>') + '</div>' +
        '<div class="opt"><span class="lbl">Door style</span><div class="style-pick" id="pick">' + avail.map(function (x) {
          return '<button type="button" data-id="' + x.id + '" class="' + (x.id === styleId ? 'on' : '') + '" aria-label="' + esc(x.name) + '" title="' + esc(x.name) + '">' + FC.art.swatchImg(x, 'swatch-img') + '</button>'; }).join('') + '</div>' +
          '<div class="small muted" style="margin-top:6px">' + esc(st.name) + (avail.length === 1 ? ' (this item is made for this style only)' : '') + '</div></div>' +
        '<div class="opt"><span class="lbl">Assembly</span><div style="margin-top:6px" id="mode-slot">' + FC.modeToggle(m, { disabledAssembled: !s.assembledAvailable }) + '</div></div>' +
        '<div class="opt" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div class="qty"><button type="button" id="q-minus" aria-label="Less">&minus;</button><input id="q" type="number" min="1" max="99" value="' + qty + '" aria-label="Quantity"><button type="button" id="q-plus" aria-label="More">+</button></div>' +
          '<button class="btn" id="add" type="button">Add to cart</button><a class="btn secondary" href="cart.html">View cart</a></div>' +
        '<table class="spec" style="margin-top:20px"><tbody>' +
          '<tr><td>Dimensions</td><td>' + esc(FC.dims(s)) + (s.dimsApprox ? ' <span class="muted small">(approximate, confirm)</span>' : '') + '</td></tr>' +
          '<tr><td>Category</td><td>' + esc(s.subcategory) + '</td></tr>' +
          '<tr><td>Ships as</td><td>' + (m === 'assembled' ? 'Assembled' : 'RTA (ready to assemble)') + '</td></tr>' +
          '<tr><td>Est. shipping weight</td><td>' + wt + ' lb each <span class="muted small">(placeholder' + (m === 'assembled' ? ', assembled is heavier' : '') + ')</span></td></tr>' +
          '<tr><td>Lead time</td><td>' + esc(lead) + '</td></tr>' +
          '<tr><td>Freight</td><td>Flat rate by total order weight, calculated in the cart. Includes liftgate and residential delivery.</td></tr>' +
        '</tbody></table>' +
      '</div></div>' +
      (rel.length ? '<h2 style="margin-top:10px">More ' + esc(s.category.toLowerCase()) + ' in ' + esc(st.name) + '</h2><div class="product-grid" id="rel" style="margin-bottom:40px">' + rel.map(function (x) { return FC.productCard(x.sku, styleId, m); }).join('') + '</div>' : '');
    if (rel.length) FC.wireCards($('#rel'));
    history.replaceState(null, '', FC.productURL(sku, styleId, m));

    $('#pick').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { styleId = b.dataset.id; render(); } });
    $('#mode-slot').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && !b.disabled) { mode = b.dataset.mode; render(); } });
    var qi = $('#q');
    $('#q-minus').onclick = function () { qty = Math.max(1, (parseInt(qi.value, 10) || 1) - 1); qi.value = qty; };
    $('#q-plus').onclick = function () { qty = Math.min(99, (parseInt(qi.value, 10) || 1) + 1); qi.value = qty; };
    qi.onchange = function () { qty = Math.max(1, Math.min(99, parseInt(qi.value, 10) || 1)); qi.value = qty; };
    $('#add').onclick = function () {
      qty = Math.max(1, Math.min(99, parseInt(qi.value, 10) || 1));
      FC.addToCart({ sku: sku, style: styleId, mode: m, qty: qty });
      FC.toast('Added ' + qty + ' x ' + esc(sku) + ' (' + (m === 'assembled' ? 'assembled' : 'RTA') + ') <a href="cart.html">View cart</a>');
    };
  }
  render();
});
