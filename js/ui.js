/* Shared UI pieces: mode toggle, product card, toast. */
(function (FC) {
  'use strict';
  var $ = FC.$, esc = FC.esc;

  FC.toast = function (html) {
    var t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = html; t.classList.add('show');
    clearTimeout(FC._tt); FC._tt = setTimeout(function () { t.classList.remove('show'); }, 2800);
  };

  /* Segmented RTA / Assembled control. Returns html. */
  FC.modeToggle = function (mode, opts) {
    opts = opts || {};
    var dis = opts.disabledAssembled ? ' disabled title="Ships flat only"' : '';
    return '<div class="seg' + (opts.mini ? ' mini' : '') + '" role="group" aria-label="Assembly">' +
      '<button type="button" data-mode="rta" class="' + (mode === 'rta' ? 'on' : '') + '" aria-pressed="' + (mode === 'rta') + '">RTA</button>' +
      '<button type="button" data-mode="assembled" class="' + (mode === 'assembled' ? 'on' : '') + '" aria-pressed="' + (mode === 'assembled') + '"' + dis + '>Assembled</button></div>';
  };

  FC.productURL = function (sku, style, mode) {
    return 'product.html?sku=' + encodeURIComponent(sku) + '&style=' + encodeURIComponent(style) + (mode ? '&mode=' + mode : '');
  };

  /* Card html for one SKU x style. */
  FC.productCard = function (sku, styleId, mode) {
    var s = FC.sku(sku), st = FC.style(styleId), m = FC.effectiveMode(s, mode);
    var url = FC.productURL(sku, styleId, m);
    return '<article class="pcard" data-sku="' + esc(sku) + '" data-style="' + esc(styleId) + '" data-mode="' + m + '">' +
      '<a class="art" href="' + url + '">' + FC.art.cabinetSVG(s, st) + '</a>' +
      '<div class="body"><div class="sku">' + esc(sku) + '</div>' +
      '<a class="name" href="' + url + '">' + esc(s.description) + '</a>' +
      '<div class="meta">' + esc(FC.dims(s)) + '</div>' +
      '<div class="price-row"><span class="price">' + FC.money0(FC.unitPrice(sku, styleId, m)) + '</span><span class="meta pm">' + (m === 'assembled' ? 'assembled' : 'RTA') + '</span></div>' +
      '<div class="actions">' + FC.modeToggle(m, { mini: true, disabledAssembled: !s.assembledAvailable }) +
      '<button type="button" class="btn small add">Add</button></div></div></article>';
  };

  /* Wire up mini toggles + add buttons inside a container (event delegation). */
  FC.wireCards = function (root) {
    if (root._wired) return; root._wired = true;
    root.addEventListener('click', function (e) {
      var card = e.target.closest('.pcard'); if (!card) return;
      var sku = card.dataset.sku, style = card.dataset.style;
      var modeBtn = e.target.closest('.seg button');
      if (modeBtn && !modeBtn.disabled) {
        var m = modeBtn.dataset.mode; card.dataset.mode = m;
        card.querySelectorAll('.seg button').forEach(function (b) { var on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        card.querySelector('.price').textContent = FC.money0(FC.unitPrice(sku, style, m));
        card.querySelector('.pm').textContent = m === 'assembled' ? 'assembled' : 'RTA';
        var base = FC.productURL(sku, style, m);
        card.querySelectorAll('a').forEach(function (a) { a.setAttribute('href', base); });
        return;
      }
      if (e.target.closest('.add')) {
        FC.addToCart({ sku: sku, style: style, mode: card.dataset.mode, qty: 1 });
        FC.toast('Added ' + esc(sku) + ' (' + (card.dataset.mode === 'assembled' ? 'assembled' : 'RTA') + ') to cart <a href="cart.html">View cart</a>');
      }
    });
  };
})(window.FC);
