FC.boot('faq.html', function (cfg) {
  function tok(t) {
    return t.replace(/\{\{([^}]+)\}\}/g, function (_, path) {
      var v = path.split('.').reduce(function (o, k) { return o && o[k]; }, { lead: cfg.leadTimes, freight: cfg.freight, pricing: cfg.pricing });
      if (typeof v === 'number') return v < 1 ? Math.round(v * 100) + '%' : v.toLocaleString();
      return v == null ? '' : v;
    });
  }
  FC.$('#faq-list').innerHTML = cfg.faq.map(function (f) {
    return '<details id="' + FC.esc(f.id) + '"><summary>' + FC.esc(f.q) + '</summary><div>' + FC.esc(tok(f.a)) + '</div></details>';
  }).join('');
  if (location.hash) { var el = document.getElementById(location.hash.slice(1)); if (el && el.tagName === 'DETAILS') { el.open = true; el.scrollIntoView(); } }
});
