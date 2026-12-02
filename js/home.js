FC.boot('index.html', function (cfg) {
  var st = FC.style('liberty-shaker-white') || cfg.styles[0], st2 = FC.style('liberty-shaker-gray') || cfg.styles[1], st3 = FC.style('inset-shaker-charcoal') || cfg.styles[2];
  FC.$('#hero-art').innerHTML =
    '<div class="cab-wrap">' + FC.art.cabinetSVG('B24', st) + '</div>' +
    '<div class="cab-wrap">' + FC.art.cabinetSVG('TP248424', st3) + '</div>' +
    '<div class="cab-wrap">' + FC.art.cabinetSVG('W3036', st2) + '</div>';
  FC.$('#style-strip').innerHTML = cfg.styles.map(function (s) {
    return '<a class="style-chip" href="shop.html?style=' + encodeURIComponent(s.id) + '">' + FC.art.swatchImg(s) + '<span>' + FC.esc(s.name) + '</span></a>';
  }).join('');
});
