FC.boot('index.html', function (cfg) {
  var $ = FC.$, esc = FC.esc;
  $('#style-grid').innerHTML = cfg.styles.map(FC.doorTile).join('');
  var defStyle = FC.style('liberty-shaker-white') || cfg.styles[0];
  $('#kit-cards').innerHTML = cfg.kits.map(function (k) {
    var total = 0, pieces = 0;
    k.items.forEach(function (it) { total += FC.unitPrice(it.sku, defStyle.id, 'rta', k.id) * it.qty; pieces += it.qty; });
    return '<a class="kit-mini" href="kits.html#' + esc(k.id) + '"><strong>' + esc(k.name) + '</strong>' +
      '<span class="muted">' + esc(k.size.replace(' sample layout', '').replace(' layout', '')) + ' &middot; ' + pieces + ' pieces</span>' +
      '<span class="kit-price">From ' + FC.money0(total) + '</span></a>';
  }).join('');
  var speed = document.getElementById('why-speed');
  if (speed) {
    speed.textContent = FC.leadText('rta') + '. Shipped direct to your job site.';
  }
  var area = document.getElementById('hero-area');
  if (area) area.textContent = FC.shipAreaShort();
});
