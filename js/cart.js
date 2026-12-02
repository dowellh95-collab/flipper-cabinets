FC.boot('cart.html', function (cfg) {
  var $ = FC.$, esc = FC.esc, root = $('#cart-root');
  var ZIP_KEY = 'fc_zip';

  function render() {
    var zip = localStorage.getItem(ZIP_KEY) || '';
    var c = FC.cartDetail(zip);
    if (!c.lines.length) {
      root.innerHTML = '<div class="card empty"><h2>Your cart is empty</h2><p>Add cabinets from the shop or start with a flipper kit.</p><a class="btn" href="shop.html">Shop cabinets</a> <a class="btn secondary" href="kits.html">Flipper kits</a></div>';
      return;
    }
    var f = c.freight;
    var frHtml;
    if (f.quote) frHtml = '<strong>Freight quote required.</strong> Orders over ' + cfg.freight.quoteAboveLbs.toLocaleString() + ' lb ship by custom quote. In this demo no freight is charged.';
    else frHtml = '<div class="sum-row" style="padding:0"><span>Flat freight (' + c.weight.toLocaleString() + ' lb, tier up to ' + f.tier.upToLbs.toLocaleString() + ' lb)</span><strong>' + FC.money(f.rate) + '</strong></div>' +
      '<div class="small muted">Includes: ' + cfg.freight.includes.join(', ') + '.' + (f.zipOk ? '' : ' Enter a ZIP for zone surcharges (none set in the demo).') + '</div>';
    root.innerHTML =
      '<div class="layout-2"><div><div class="card">' + c.lines.map(function (l) {
        return '<div class="line" data-key="' + esc(l.key) + '"><div class="thumb">' + FC.art.cabinetSVG(l.sku, l.style) + '</div>' +
          '<div><div class="title"><a href="' + FC.productURL(l.sku.sku, l.style.id, l.mode) + '" style="color:inherit;text-decoration:none">' + esc(l.sku.sku) + '</a> <span class="muted" style="font-weight:600">' + esc(l.sku.description) + '</span></div>' +
          '<div class="muted small">' + esc(l.style.name) + (l.kit ? ' &middot; ' + esc(FC.kit(l.kit) ? FC.kit(l.kit).name : 'kit') : '') + ' &middot; ' + l.weightEach + ' lb each</div>' +
          '<div class="ctrl">' + FC.modeToggle(l.mode, { mini: true, disabledAssembled: !l.sku.assembledAvailable }) +
          '<div class="qty"><button type="button" data-act="dec" aria-label="Less">&minus;</button><input type="number" min="1" max="999" value="' + l.qty + '" data-act="qty" aria-label="Quantity"><button type="button" data-act="inc" aria-label="More">+</button></div>' +
          '<button type="button" class="link-btn" data-act="rm">Remove</button></div></div>' +
          '<div class="lt" style="text-align:right"><div style="font-weight:800;color:var(--navy)">' + FC.money(l.lineTotal) + '</div><div class="muted small">' + FC.money(l.unit) + ' each</div></div></div>';
      }).join('') + '</div>' +
      '<p style="margin-top:14px"><a href="shop.html">&larr; Continue shopping</a> &nbsp;&middot;&nbsp; <button type="button" class="link-btn" id="clear">Clear cart</button></p></div>' +
      '<aside class="card summary"><h3>Order summary</h3>' +
        '<div class="sum-row"><span>Subtotal (' + c.units + ' item' + (c.units === 1 ? '' : 's') + ')</span><strong>' + FC.money(c.subtotal) + '</strong></div>' +
        '<div class="freight-box"><label for="zip">Freight estimate</label><div class="row"><div class="field" style="min-width:110px"><input type="text" inputmode="numeric" maxlength="5" id="zip" placeholder="ZIP code" value="' + esc(zip) + '"></div><button type="button" class="btn secondary small" id="zip-go">Update</button></div><div style="margin-top:10px">' + frHtml + '</div></div>' +
        '<div class="sum-row"><span>Freight</span><strong>' + (f.quote ? 'Quote' : FC.money(f.rate)) + '</strong></div>' +
        '<div class="sum-row"><span class="muted">Sales tax</span><span class="muted">Calculated at checkout</span></div>' +
        '<div class="sum-row total"><span>Total</span><span>' + FC.money(c.total) + (f.quote ? '+' : '') + '</span></div>' +
        '<a class="btn block" href="checkout.html" style="margin-top:14px">Go to demo checkout</a>' +
        '<p class="small muted" style="margin:10px 0 0">Demo mode: no payment is taken. Freight rates and weights are placeholders.</p></aside></div>';
  }

  root.addEventListener('click', function (e) {
    var line = e.target.closest('.line');
    if (line) {
      var key = line.dataset.key, cur = FC.cartDetail().lines.filter(function (l) { return l.key === key; })[0];
      var mb = e.target.closest('.seg button');
      if (mb && !mb.disabled) { FC.setLineMode(key, mb.dataset.mode); render(); return; }
      var act = e.target.dataset.act;
      if (act === 'inc') { FC.setQty(key, cur.qty + 1); render(); }
      else if (act === 'dec') { FC.setQty(key, cur.qty - 1); render(); }
      else if (act === 'rm') { FC.setQty(key, 0); render(); }
      return;
    }
    if (e.target.id === 'clear') { FC.clearCart(); render(); }
    if (e.target.id === 'zip-go') { localStorage.setItem(ZIP_KEY, $('#zip').value.trim()); render(); }
  });
  root.addEventListener('change', function (e) {
    if (e.target.dataset.act === 'qty') {
      var key = e.target.closest('.line').dataset.key;
      FC.setQty(key, Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 1))); render();
    }
    if (e.target.id === 'zip') { localStorage.setItem(ZIP_KEY, e.target.value.trim()); render(); }
  });
  render();
});
