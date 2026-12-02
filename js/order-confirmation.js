FC.boot('cart.html', function (cfg) {
  var $ = FC.$, esc = FC.esc, root = $('#confirm-root');
  var id = FC.qs('order') || FC.checkout.lastOrderId();
  var p = FC.checkout.provider(), o = p.getOrder ? p.getOrder(id) : null;
  if (!o) { root.innerHTML = '<div class="card empty"><h2>No order found</h2><p>This demo keeps orders in your browser only.</p><a class="btn" href="shop.html">Shop cabinets</a></div>'; return; }
  root.innerHTML =
    '<div class="notice ok" style="margin-bottom:18px"><strong>DEMO ORDER.</strong> No payment was taken and nothing will ship.</div>' +
    '<h1>Thanks, ' + esc(o.customer.name.split(' ')[0]) + '. Your demo order is confirmed.</h1>' +
    '<p class="lead">Order <strong>' + esc(o.id) + '</strong>. A real order would send a confirmation to ' + esc(o.customer.email) + ' and a freight carrier would call ' + esc(o.customer.phone) + ' to schedule delivery.</p>' +
    '<div class="grid cols-2" style="margin:24px 0">' +
      '<div class="card prop"><h3>Ship to</h3><p style="margin:0">' + esc(o.customer.company ? o.customer.company + ', ' : '') + esc(o.customer.name) + '<br>' + esc(o.shipTo.street) + '<br>' + esc(o.shipTo.city) + ', ' + esc(o.shipTo.state) + ' ' + esc(o.shipTo.zip) + '</p>' + (o.shipTo.notes ? '<p class="small muted" style="margin:8px 0 0">Notes: ' + esc(o.shipTo.notes) + '</p>' : '') + '</div>' +
      '<div class="card prop"><h3>Delivery</h3><p style="margin:0">Freight with liftgate, residential delivery, curbside.<br><span class="muted">Estimated weight ' + o.weight.toLocaleString() + ' lb. ' + FC.leadText('rta') + '. Transit time depends on your location.</span></p></div></div>' +
    '<div class="table-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>Item</th><th>Style</th><th class="num">Qty</th><th class="num">Total</th></tr></thead><tbody>' +
    o.lines.map(function (l) { return '<tr><td>' + esc(l.sku) + '</td><td>' + esc(l.description) + (l.note ? ' <span class="muted">[' + esc(l.note) + ']</span>' : '') + ' <span class="muted">(' + (l.mode === 'assembled' ? 'assembled' : 'RTA') + ')</span></td><td>' + esc(l.style) + '</td><td class="num">' + l.qty + '</td><td class="num">' + FC.money(l.lineTotal) + '</td></tr>'; }).join('') +
    '</tbody></table></div>' +
    '<div class="card summary" style="position:static;max-width:360px;margin:20px 0 0 auto"><div class="sum-row"><span>Subtotal</span><strong>' + FC.money(o.subtotal) + '</strong></div>' + (o.hardwareUpgrade ? '<div class="sum-row"><span>Hardware upgrade</span><strong>' + FC.money(o.hardwareUpgrade) + '</strong></div>' : '') + '<div class="sum-row"><span>Freight</span><strong>' + (o.freightQuote ? 'Quote required' : FC.money(o.freight)) + '</strong></div><div class="sum-row total"><span>Total (demo)</span><span>' + FC.money(o.total) + '</span></div></div>' +
    '<p style="margin-top:28px"><a class="btn" href="shop.html">Keep browsing</a> <a class="btn secondary" href="index.html">Home</a></p>';
});
