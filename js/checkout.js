FC.boot('cart.html', function (cfg) {
  var $ = FC.$, esc = FC.esc, root = $('#checkout-root');
  var zip = localStorage.getItem('fc_zip') || '';
  var c = FC.cartDetail(zip);
  if (!c.lines.length) {
    root.innerHTML = '<div class="card empty"><h2>Your cart is empty</h2><p>Add something first, then come back to check out.</p><a class="btn" href="shop.html">Shop cabinets</a></div>';
    return;
  }
  var f = c.freight;
  if (c.hingeMissing) {
    root.innerHTML = '<div class="card empty"><h2>One more step: hinge sides</h2><p>' + c.hingeMissing + ' single-door cabinet' + (c.hingeMissing > 1 ? 's need' : ' needs') + ' a hinge side (Left or Right). Pick it in your cart, then come back to check out.</p><a class="btn" href="cart.html">Back to cart</a></div>';
    return;
  }
  root.innerHTML =
    '<div class="notice" style="margin-bottom:20px"><strong>DEMO MODE.</strong> No payment is taken and nothing will ship. Fill in sample details to see the order confirmation.</div>' +
    '<div class="layout-2"><form id="co" novalidate><div id="co-err" class="notice error" style="display:none;margin-bottom:16px"></div>' +
    '<fieldset><legend>Contact</legend><div class="form-grid">' +
      '<div class="field"><label for="c-name">Full name</label><input id="c-name" name="name" type="text" required autocomplete="name"><div class="err-msg"></div></div>' +
      '<div class="field"><label for="c-email">Email</label><input id="c-email" name="email" type="email" required autocomplete="email"><div class="err-msg"></div></div>' +
      '<div class="field"><label for="c-phone">Phone (for the freight carrier)</label><input id="c-phone" name="phone" type="tel" required autocomplete="tel"><div class="err-msg"></div></div>' +
      '<div class="field"><label for="c-co">Company (optional)</label><input id="c-co" name="company" type="text" autocomplete="organization"></div></div></fieldset>' +
    '<fieldset><legend>Delivery address (job site)</legend><div class="form-grid">' +
      '<div class="field full"><label for="a-street">Street address</label><input id="a-street" name="street" type="text" required autocomplete="address-line1"><div class="err-msg"></div></div>' +
      '<div class="field"><label for="a-city">City</label><input id="a-city" name="city" type="text" required autocomplete="address-level2"><div class="err-msg"></div></div>' +
      '<div class="field"><label for="a-state">State</label><input id="a-state" name="state" type="text" maxlength="2" placeholder="SC" required autocomplete="address-level1"><div class="err-msg"></div></div>' +
      '<div class="field"><label for="a-zip">ZIP</label><input id="a-zip" name="zip" type="text" inputmode="numeric" maxlength="5" required value="' + esc(zip) + '" autocomplete="postal-code"><div class="err-msg"></div></div>' +
      '<div class="field full"><label for="a-notes">Delivery notes (gate codes, narrow street, call-ahead...)</label><textarea id="a-notes" name="notes" rows="2"></textarea></div></div>' +
      '<label class="check" style="margin-top:14px"><input type="checkbox" id="a-ack" required><span>I understand delivery is curbside by freight truck with liftgate. I will have help to unload and will inspect the pallets before signing the delivery receipt.</span></label><div class="err-msg" id="ack-err"></div></fieldset>' +
    '<fieldset><legend>Payment</legend><div id="pay"></div></fieldset>' +
    '<button class="btn block" id="place" type="submit">Place demo order</button></form>' +
    '<aside class="card summary"><h3>Order summary</h3>' +
      c.lines.map(function (l) { return '<div class="sum-row small" style="align-items:flex-start"><span>' + l.qty + ' x ' + esc(l.sku.sku) + ' <span class="muted">' + esc(l.style.name) + (l.note ? ', ' + esc(l.note) : '') + (l.hinge ? ', hinge ' + (l.hinge === 'L' ? 'left' : 'right') : '') + ', ' + (l.mode === 'assembled' ? 'assembled' : 'RTA') + '</span></span><span>' + FC.money(l.lineTotal) + '</span></div>'; }).join('') +
      '<div class="sum-row" style="border-top:1px solid var(--line);margin-top:8px"><span>Subtotal</span><strong id="s-sub">' + FC.money(c.subtotal) + '</strong></div>' +
      (c.hwOn ? '<div class="sum-row"><span>Hardware upgrade</span><strong>' + FC.money(c.hwFee) + '</strong></div>' : '') +
      '<div class="sum-row"><span>Freight (' + c.weight.toLocaleString() + ' lb)</span><strong id="s-fr">' + (f.quote ? 'Quote' : FC.money(f.rate)) + '</strong></div>' +
      '<div class="sum-row"><span class="muted">Sales tax</span><span class="muted">Not calculated in demo</span></div>' +
      '<div class="sum-row total"><span>Total</span><span id="s-tot">' + FC.money(c.total) + (f.quote ? '+' : '') + '</span></div>' +
      (f.quote ? '<p class="small muted">Over ' + cfg.freight.quoteAboveLbs.toLocaleString() + ' lb: a freight quote would be sent before charging. Nothing is charged in the demo.</p>' : '') +
      (c.lines.some(function (l) { return FC.isCabinet(l.sku); }) && !c.lines.some(function (l) { return l.sku.subcategory === 'Skins'; }) ?
        '<p class="remind">' + esc(cfg.layout.skins.noteShort) + ' <a href="cart.html#panels">Add skins</a></p>' : '') +
      '<p class="small"><a href="cart.html">&larr; Edit cart</a></p></aside></div>';

  var provider = FC.checkout.provider();
  provider.mountPayment($('#pay'), { total: c.total });

  function setErr(input, msg) { var e = input.parentNode.querySelector('.err-msg'); if (e) e.textContent = msg || ''; input.setAttribute('aria-invalid', msg ? 'true' : 'false'); }
  function validate(form) {
    var ok = true;
    ['name', 'email', 'phone', 'street', 'city', 'state', 'zip'].forEach(function (n) {
      var i = form.elements[n], v = i.value.trim(), msg = '';
      if (!v) msg = 'Required';
      else if (n === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) msg = 'Enter a valid email';
      else if (n === 'zip' && !/^\d{5}$/.test(v)) msg = 'Enter a 5-digit ZIP';
      else if (n === 'state' && !/^[A-Za-z]{2}$/.test(v)) msg = 'Use the 2-letter state';
      else if (n === 'phone' && v.replace(/\D/g, '').length < 10) msg = 'Enter a phone number';
      setErr(i, msg); if (msg) ok = false;
    });
    var ack = $('#a-ack'); $('#ack-err').textContent = ack.checked ? '' : 'Please confirm to continue'; if (!ack.checked) ok = false;
    return ok;
  }

  /* order shape handed to provider.createOrder */
  function buildOrder(form) {
    var z = form.elements.zip.value.trim(), cd = FC.cartDetail(z);
    return {
      customer: { name: form.elements.name.value.trim(), email: form.elements.email.value.trim(), phone: form.elements.phone.value.trim(), company: form.elements.company.value.trim() },
      shipTo: { street: form.elements.street.value.trim(), city: form.elements.city.value.trim(), state: form.elements.state.value.trim().toUpperCase(), zip: z, notes: form.elements.notes.value.trim() },
      lines: cd.lines.map(function (l) { return { sku: l.sku.sku, description: l.sku.description, style: l.style.name, styleId: l.style.id, hinge: l.hinge || '', mode: l.mode, qty: l.qty, unit: l.unit, lineTotal: l.lineTotal, weightEach: l.weightEach, kit: l.kit || null, note: l.note || '' }; }),
      hardwareUpgrade: cd.hwOn ? cd.hwFee : 0,
      subtotal: cd.subtotal, weight: cd.weight, freight: cd.freight.quote ? null : cd.freight.rate, freightQuote: cd.freight.quote, total: cd.total, currency: cfg.pricing.currency
    };
  }

  $('#co').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target, err = $('#co-err'); err.style.display = 'none';
    if (!validate(form)) { err.style.display = ''; err.textContent = 'Please fix the highlighted fields.'; window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    var btn = $('#place'); btn.disabled = true; btn.textContent = 'Placing demo order...';
    provider.createOrder(buildOrder(form)).then(function (res) {
      if (res && res.redirect) { location.href = res.redirect; return; }
      FC.clearCart();
      location.href = 'order-confirmation.html?order=' + encodeURIComponent(res.id);
    }).catch(function (ex) { btn.disabled = false; btn.textContent = 'Place demo order'; err.style.display = ''; err.textContent = 'Could not place the order: ' + ex.message; });
  });
});
