FC.boot('cart.html', function (cfg) {
  /* Seller side (demo): Premium Choice quote XML + the hinge entry sheet. The same functions run server-side from a webhook. */
  function sellerTools(o) {
    var files = FC.pcxml.build(o), sheet = FC.pcxml.orderSheet(o);
    return '<section class="order-sheet" id="order-sheet-print"><h3 style="margin:0">Order sheet for Premium Choice <span class="muted small">(seller view, demo)</span></h3>' +
      '<p class="small muted" style="margin:6px 0 0">Import the XML in the portal (New Quote, Upload From ProKitchen). Hinge sides are not in the XML. Enter them by hand from this sheet.</p>' +
      '<pre>' + FC.esc(sheet) + '</pre>' +
      '<div class="xml-files no-print">' + files.map(function (f, i) {
        return '<button type="button" class="btn small" data-xml="' + i + '">Download Premium Choice XML: ' + FC.esc(f.styleName) + ' ' + (f.mode === 'assembled' ? '(assembled)' : '(RTA)') + '</button>'; }).join('') +
      '<button type="button" class="btn secondary small" id="print-sheet">Print order sheet</button></div></section>';
  }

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
      '<div class="card prop"><h3>Delivery</h3><p style="margin:0">' + (o.jobSiteDelivery ? 'Job site delivery (crew must unload pallets).' : 'Freight with liftgate, residential delivery, curbside.') + '<br><span class="muted">' + FC.leadText('rta') + '. ' + esc(FC.shipAreaMessage()) + '.</span></p></div></div>' +
    '<div class="table-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>Item</th><th>Style</th><th class="num">Qty</th><th class="num">Total</th></tr></thead><tbody>' +
    o.lines.map(function (l) { return '<tr><td>' + esc(l.sku) + '</td><td>' + esc(l.description) + (l.note ? ' <span class="muted">[' + esc(l.note) + ']</span>' : '') + (l.hinge ? ' <span class="muted">[Hinge: ' + (l.hinge === 'L' ? 'Left' : 'Right') + ']</span>' : '') + ' <span class="muted">(' + (l.mode === 'assembled' ? 'assembled' : 'RTA') + ')</span></td><td>' + esc(l.style) + '</td><td class="num">' + l.qty + '</td><td class="num">' + FC.money(l.lineTotal) + '</td></tr>'; }).join('') +
    '</tbody></table></div>' +
    '<div class="card summary" style="position:static;max-width:360px;margin:20px 0 0 auto"><div class="sum-row"><span>Subtotal</span><strong>' + FC.money(o.subtotal) + '</strong></div>' + (o.hardwareUpgrade ? '<div class="sum-row"><span>Hardware upgrade</span><strong>' + FC.money(o.hardwareUpgrade) + '</strong></div>' : '') + '<div class="sum-row"><span>Freight</span><strong>' + FC.money(o.freight) + '</strong></div>' + (o.jobSiteDelivery && o.jobSiteDeliveryFee ? '<div class="sum-row"><span>Job site delivery</span><strong>' + FC.money(o.jobSiteDeliveryFee) + '</strong></div>' : '') + '<div class="sum-row total"><span>Total (demo)</span><span>' + FC.money(o.total) + '</span></div></div>' +
    sellerTools(o) +
    '<p style="margin-top:28px"><a class="btn" href="shop.html">Keep browsing</a> <a class="btn secondary" href="index.html">Home</a></p>';
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-xml]');
    if (b) { FC.pcxml.download(FC.pcxml.build(o)[+b.dataset.xml]); return; }
    if (e.target.id === 'print-sheet') window.print();
  });
});
