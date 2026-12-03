/* Shop: filter by door color and cabinet type (Base / Wall, More: Tall / Vanity), real photos, details tucked away. */
FC.boot('shop.html', function (cfg) {
  var $ = FC.$, $$ = FC.$$, esc = FC.esc;
  var tabs = cfg.layout.tabs;
  var st = { style: FC.qs('style') && FC.style(FC.qs('style')) ? FC.qs('style') : '', tab: 'base', sub: '', q: '', sort: '', mode: FC.getMode(), more: false, drawers: '' };
  var qt = FC.qs('type'); if (qt && tabs.some(function (t) { return t.id === qt; })) { st.tab = qt; st.more = tabs.filter(function (t) { return t.id === qt; })[0].more === true; }
  var qd = FC.qs('drawers'); if (qd && /^\d+$/.test(qd)) st.drawers = qd;
  var open = {}, expanded = {}, GROUP_PREVIEW = 6, SINGLE_PAGE = 24, shown = SINGLE_PAGE;
  var results = $('#results');

  function tabDef() { return tabs.filter(function (t) { return t.id === st.tab; })[0]; }

  function typesInView() {
    var td = tabDef();
    return td.types.filter(function (ty, i) { return st.sub === '' || String(i) === st.sub; });
  }

  /* Distinct drawer counts among drawer-base cabinets in the current type filter (e.g. 2 and 3). */
  function drawerCounts() {
    var counts = [];
    typesInView().forEach(function (ty) {
      FC.typeSkus(ty).forEach(function (s) {
        var n = Number(s.drawers) || 0;
        if (s.kind === 'drawer-base' && n >= 2 && counts.indexOf(n) < 0) counts.push(n);
      });
    });
    counts.sort(function (a, b) { return a - b; });
    return counts;
  }

  function showDrawerToggle() { return drawerCounts().length > 1; }

  function drawerLabel(n) { return n + ' drawer'; }

  function syncDrawerState() {
    if (!showDrawerToggle()) { st.drawers = ''; return; }
    var counts = drawerCounts();
    if (st.drawers && counts.indexOf(+st.drawers) < 0) st.drawers = '';
  }

  function drawFilters() {
    syncDrawerState();
    $('#color-strip').innerHTML =
      '<button type="button" class="color-chip all' + (!st.style ? ' on' : '') + '" data-color="">All</button>' +
      cfg.styles.map(function (s) {
        return '<button type="button" class="color-chip' + (st.style === s.id ? ' on' : '') + '" data-color="' + s.id + '" aria-pressed="' + (st.style === s.id) + '" title="' + esc(s.name) + '">' + FC.doorImg(s, '', '') + '<span>' + esc(s.name) + '</span></button>';
      }).join('');
    var main = tabs.filter(function (t) { return !t.more; }), more = tabs.filter(function (t) { return t.more; });
    $('#type-tabs').innerHTML = main.map(function (t) {
      return '<button type="button" class="tab' + (t.id === st.tab ? ' on' : '') + '" data-tab="' + t.id + '">' + esc(t.label) + '</button>';
    }).join('') + '<button type="button" class="tab more-link' + (tabDef().more ? ' on' : '') + '" data-more="1" aria-expanded="' + st.more + '">More</button>';
    var mt = $('#more-tabs'); mt.style.display = st.more ? '' : 'none';
    mt.innerHTML = more.map(function (t) { return '<button type="button" class="tab small' + (t.id === st.tab ? ' on' : '') + '" data-tab="' + t.id + '">' + esc(t.label) + ' cabinets</button>'; }).join('');
    var td = tabDef();
    $('#f-sub').innerHTML = '<option value="">All</option>' + td.types.map(function (ty, i) { return '<option value="' + i + '"' + (String(i) === st.sub ? ' selected' : '') + '>' + esc(ty.label) + '</option>'; }).join('');
    $('#f-sub').parentNode.style.display = td.types.length > 1 ? '' : 'none';
    var slot = $('#drawer-slot'), counts = drawerCounts(), show = showDrawerToggle();
    slot.hidden = !show;
    if (show) {
      $('#drawer-seg').innerHTML = '<div class="seg mini" role="group" aria-label="Drawer count">' +
        '<button type="button" data-drawers="" class="' + (!st.drawers ? 'on' : '') + '" aria-pressed="' + (!st.drawers) + '">All</button>' +
        counts.map(function (n) {
          var on = st.drawers === String(n);
          return '<button type="button" data-drawers="' + n + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + esc(drawerLabel(n)) + '</button>';
        }).join('') + '</div>';
    } else {
      $('#drawer-seg').innerHTML = '';
    }
    $('#tab-note').innerHTML = (st.tab === 'skins' || st.tab === 'fridge') ? esc(cfg.layout.skins.explain) + ' ' + esc(cfg.layout.skins.noteShort) : '';
    $('#tab-note').style.display = $('#tab-note').innerHTML ? '' : 'none';
    $('#mode-slot').innerHTML = FC.modeToggle(st.mode, { mini: true });
    updateMini();
  }

  function skusFor(styleObj) {
    var td = tabDef(), codes = {};
    td.types.forEach(function (ty, i) { if (st.sub === '' || String(i) === st.sub) FC.typeSkus(ty).forEach(function (s) { codes[s.sku] = 1; }); });
    var q = st.q.trim().toLowerCase();
    var wantDrawers = st.drawers ? +st.drawers : 0;
    var list = cfg.skus.filter(function (s) {
      if (!codes[s.sku]) return false;
      if (!FC.stylesFor(s.sku).some(function (x) { return x.id === styleObj.id; })) return false;
      if (wantDrawers && !(s.kind === 'drawer-base' && s.drawers === wantDrawers)) return false;
      if (q && (s.sku + ' ' + s.description + ' ' + s.w + ' ' + s.h).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (st.sort) list.sort(function (a, b) { return (FC.unitPrice(a.sku, styleObj.id, st.mode) - FC.unitPrice(b.sku, styleObj.id, st.mode)) * (st.sort === 'desc' ? -1 : 1); });
    else list.sort(function (a, b) { return a.subcategory === b.subcategory ? (a.h - b.h || a.w - b.w) : 0; });
    return list;
  }

  function card(s, styleObj) {
    var m = FC.effectiveMode(s, st.mode), url = FC.productURL(s.sku, styleObj.id), key = s.sku + '|' + styleObj.id;
    return '<article class="pcard" data-sku="' + esc(s.sku) + '" data-style="' + esc(styleObj.id) + '">' +
      '<a class="photo" href="' + url + '" aria-label="' + esc(s.description) + '">' + FC.cabPhoto(s, styleObj, { zoom: 0.5 }) + '</a>' +
      '<div class="body"><a class="name" href="' + url + '">' + esc(s.description) + '</a>' +
      '<div class="price-row"><span class="price">' + FC.money0(FC.unitPrice(s.sku, styleObj.id, m)) + '</span><span class="muted small">' + (m === 'assembled' ? 'assembled' : 'RTA') + '</span></div>' +
      '<div class="card-actions"><button type="button" class="btn small add">Add</button>' +
      '<button type="button" class="link-more" data-details="' + esc(key) + '" aria-expanded="' + !!open[key] + '">Details</button></div>' +
      (open[key] ? '<dl class="details"><dt>SKU</dt><dd>' + esc(s.sku) + '</dd><dt>Size</dt><dd>' + esc(FC.dims(s)) + '</dd><dt>Weight</dt><dd>' + FC.unitWeight(s.sku, m) + ' lb (est.)</dd>' +
        '<dd class="full"><a href="' + url + '">More sizes &rarr;</a></dd></dl>' : '') +
      '</div></article>';
  }

  function render() {
    var styles = st.style ? [FC.style(st.style)] : cfg.styles, html = '', total = 0, any = false;
    styles.forEach(function (sty) {
      var list = skusFor(sty); if (!list.length) return; any = true; total += list.length;
      var single = !!st.style, lim = single ? shown : (expanded[sty.id] ? 999 : GROUP_PREVIEW), vis = list.slice(0, lim);
      html += '<section class="style-group">' +
        (single ? '' : '<div class="group-head"><a class="gh-link" href="' + FC.styleURL(sty.id) + '">' + FC.doorImg(sty, 'gh-img', '') + '<h2>' + esc(sty.name) + '</h2></a><span class="muted small">' + list.length + ' sizes</span></div>') +
        '<div class="product-grid">' + vis.map(function (s) { return card(s, sty); }).join('') + '</div>' +
        (list.length > vis.length ? '<div class="more-row"><button type="button" class="btn secondary small" data-more-style="' + sty.id + '">Show all ' + list.length + ' sizes</button></div>' : '') + '</section>';
    });
    results.innerHTML = any ? html : '<div class="card empty"><h3>No matches</h3><p>Try another color or type.</p></div>';
  }

  function refresh() {
    drawFilters(); render();
    var u = new URL(location.href); u.search = '';
    if (st.style) u.searchParams.set('style', st.style);
    if (st.tab !== 'base') u.searchParams.set('type', st.tab);
    if (st.drawers) u.searchParams.set('drawers', st.drawers);
    history.replaceState(null, '', u.pathname.split('/').pop() + u.search);
  }

  $('#filters').addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-color]'))) { st.style = b.dataset.color; shown = SINGLE_PAGE; refresh(); return; }
    if ((b = e.target.closest('[data-tab]'))) { st.tab = b.dataset.tab; st.sub = ''; st.drawers = ''; st.more = tabDef().more === true; shown = SINGLE_PAGE; refresh(); return; }
    if ((b = e.target.closest('[data-more]'))) { st.more = !st.more; if (st.more) { st.tab = tabs.filter(function (t) { return t.more; })[0].id; st.sub = ''; st.drawers = ''; } else { st.tab = 'base'; st.sub = ''; st.drawers = ''; } refresh(); return; }
    if ((b = e.target.closest('[data-drawers]'))) { st.drawers = b.dataset.drawers || ''; shown = SINGLE_PAGE; refresh(); return; }
    if ((b = e.target.closest('[data-mode]')) && !b.disabled) { st.mode = b.dataset.mode; FC.setMode(st.mode); drawFilters(); render(); }
  });
  $('#f-sub').addEventListener('change', function (e) { st.sub = e.target.value; shown = SINGLE_PAGE; refresh(); });
  $('#f-sort').addEventListener('change', function (e) { st.sort = e.target.value; render(); });
  $('#f-q').addEventListener('input', function (e) { st.q = e.target.value; shown = SINGLE_PAGE; render(); });

  results.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-details]'))) { var k = b.dataset.details; open[k] = !open[k]; var y = window.scrollY; render(); window.scrollTo(0, y); return; }
    if ((b = e.target.closest('[data-more-style]'))) {
      if (st.style) shown += SINGLE_PAGE; else expanded[b.dataset.moreStyle] = true; render(); return;
    }
    if (e.target.closest('.add')) {
      var c = e.target.closest('.pcard'), s = FC.sku(c.dataset.sku), m = FC.effectiveMode(s, st.mode);
      FC.addToCart({ sku: s.sku, style: c.dataset.style, mode: m, qty: 1 });
      FC.toast('Added ' + esc(s.sku) + ' (' + (m === 'assembled' ? 'assembled' : 'RTA') + ') <a href="cart.html">View cart</a>');
    }
  });

  function updateMini() {
    var sw = $('#mini-swatch'), lab = $('#mini-label');
    if (!sw) return;
    var sty = st.style && FC.style(st.style), td = tabDef();
    sw.innerHTML = sty ? FC.doorImg(sty, '', '') : 'All';
    var parts = [sty ? sty.name : 'All colors', td.label];
    var subSel = $('#f-sub');
    if (subSel && subSel.value !== '' && subSel.selectedIndex >= 0) parts.push(subSel.options[subSel.selectedIndex].text);
    if (st.drawers) parts.push(drawerLabel(+st.drawers));
    if (st.q.trim()) parts.push('\u201c' + st.q.trim() + '\u201d');
    lab.textContent = parts.join(' \u00b7 ');
  }

  function headerH() {
    var h = document.querySelector('.site-header');
    if (!h) return 64;
    var r = h.getBoundingClientRect();
    return r.bottom > 0 ? Math.round(r.bottom) : 0;
  }
  function syncMiniBar() {
    var f = $('#filters'), mini = $('#filter-mini');
    if (!f || !mini) return;
    var hh = headerH();
    document.documentElement.style.setProperty('--header-h', hh + 'px');
    var fr = f.getBoundingClientRect();
    var on = fr.bottom <= hh + 1;
    document.body.classList.toggle('filters-mini-on', on);
    mini.hidden = !on;
    $('#filter-mini-slot').setAttribute('aria-hidden', on ? 'false' : 'true');
    if (on) {
      var mh = mini.getBoundingClientRect().height || 52;
      document.documentElement.style.setProperty('--mini-h', Math.round(mh) + 'px');
    }
  }
  window.addEventListener('scroll', syncMiniBar, { passive: true });
  window.addEventListener('resize', syncMiniBar);
  $('#mini-filters').addEventListener('click', function () {
    var f = $('#filters');
    var top = window.scrollY + f.getBoundingClientRect().top - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  });

  refresh();
  updateMini();
  syncMiniBar();
});
