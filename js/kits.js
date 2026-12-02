FC.boot('kits.html', function (cfg) {
  var $ = FC.$, esc = FC.esc, root = $('#kits');
  var state = {};
  cfg.kits.forEach(function (k) { state[k.id] = { style: 'liberty-shaker-white', mode: FC.getMode() }; if (!FC.style(state[k.id].style)) state[k.id].style = cfg.styles[0].id; });

  function kitCalc(k) {
    var st = state[k.id], rows = k.items.map(function (it) {
      var s = FC.sku(it.sku), m = FC.effectiveMode(s, st.mode), up = FC.unitPrice(it.sku, st.style, m, k.id), w = FC.unitWeight(it.sku, m);
      return { sku: s, qty: it.qty, mode: m, unit: up, total: up * it.qty, weight: w * it.qty };
    });
    var total = rows.reduce(function (n, r) { return n + r.total; }, 0), wt = rows.reduce(function (n, r) { return n + r.weight; }, 0);
    return { rows: rows, total: total, weight: wt, pieces: rows.reduce(function (n, r) { return n + r.qty; }, 0), freight: FC.freightFor(wt) };
  }

  function render(k) {
    var st = FC.style(state[k.id].style), calc = kitCalc(k), el = $('#' + k.id), open = el && el.querySelector('details') && el.querySelector('details').open;
    var thumbs = [k.items[0], k.items[Math.floor(k.items.length / 2)], k.items[Math.floor(k.items.length * 0.75)], k.items.filter(function (i) { return FC.sku(i.sku).kind === 'tall'; })[0] || k.items[1]];
    var html =
      '<div class="kit-top"><div class="kit-thumbs">' + thumbs.map(function (t) { return '<div class="cab-wrap">' + FC.cabPhoto(FC.sku(t.sku), st, { scale: FC.sku(t.sku).kind === 'tall' ? 1.1 : 2.6 }) + '</div>'; }).join('') + '</div>' +
      '<div><h2 style="margin-bottom:.1em">' + esc(k.name) + '</h2><div class="muted">' + esc(k.size) + ' &middot; ' + calc.pieces + ' pieces</div><p style="margin-top:8px">' + esc(k.blurb) + '</p>' +
      '<div class="kit-controls"><div class="field"><label for="ks-' + k.id + '">Door style</label><select id="ks-' + k.id + '" data-kit="' + k.id + '">' +
        cfg.styles.map(function (s) { return '<option value="' + s.id + '"' + (s.id === st.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field narrow"><span class="lbl">Assembly</span><div data-kitmode="' + k.id + '">' + FC.modeToggle(state[k.id].mode) + '</div></div></div>' +
      '<div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap"><span class="bigprice">' + FC.money(calc.total) + '</span><span class="muted">kit total' + (cfg.pricing.kitDiscountPct ? ' (' + Math.round(cfg.pricing.kitDiscountPct * 100) + '% kit discount applied)' : '') + '</span></div>' +
      '<div class="muted small" style="margin:4px 0 14px">Est. weight ' + calc.weight.toLocaleString() + ' lb &middot; ' + (calc.freight.quote ? 'freight by quote' : 'est. flat freight ' + FC.money0(calc.freight.rate) + ' (incl. liftgate + residential)') + ' &middot; placeholder weights and rates</div>' +
      '<button type="button" class="btn" data-addkit="' + k.id + '">Add whole kit to cart</button></div></div>' +
      '<details class="pieces"' + (open ? ' open' : '') + '><summary>Piece list (' + calc.rows.length + ' SKUs)</summary><div class="table-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>SKU</th><th>Item</th><th class="num">Qty</th><th class="num">Each</th><th class="num">Line</th></tr></thead><tbody>' +
      calc.rows.map(function (r) { return '<tr><td><a href="' + FC.productURL(r.sku.sku, st.id) + '">' + esc(r.sku.sku) + '</a></td><td>' + esc(r.sku.description) + '</td><td class="num">' + r.qty + '</td><td class="num">' + FC.money(r.unit) + '</td><td class="num">' + FC.money(r.total) + '</td></tr>'; }).join('') +
      '</tbody></table></div></details>';
    if (!el) { el = document.createElement('section'); el.id = k.id; el.className = 'card kit'; root.appendChild(el); }
    el.innerHTML = html;
  }
  cfg.kits.forEach(render);
  root.addEventListener('change', function (e) {
    var id = e.target.dataset && e.target.dataset.kit; if (!id) return;
    state[id].style = e.target.value; render(FC.kit(id));
  });
  root.addEventListener('click', function (e) {
    var mb = e.target.closest('[data-kitmode] button');
    if (mb) { var id = mb.parentNode.parentNode.dataset.kitmode; state[id].mode = mb.dataset.mode; render(FC.kit(id)); return; }
    var ab = e.target.closest('[data-addkit]');
    if (ab) {
      var k = FC.kit(ab.dataset.addkit), st = state[k.id];
      k.items.forEach(function (it) { FC.addToCart({ sku: it.sku, style: st.style, mode: st.mode, qty: it.qty, kit: k.id }); });
      FC.toast('Added ' + esc(k.name) + ' to cart <a href="cart.html">View cart</a>');
    }
  });
});
