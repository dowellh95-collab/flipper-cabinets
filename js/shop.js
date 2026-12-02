FC.boot('shop.html', function (cfg) {
  var $ = FC.$, esc = FC.esc, PAGE = 100, PER_STYLE = 8;
  var state = { style: FC.qs('style') || 'all', cat: FC.qs('cat') || 'all', q: FC.qs('q') || '', sort: FC.qs('sort') || '', mode: FC.getMode() };
  if (state.style !== 'all' && !FC.style(state.style)) state.style = 'all';
  if (state.cat !== 'all' && cfg.categories.indexOf(state.cat) < 0) state.cat = 'all';

  $('#f-style').innerHTML = '<option value="all">All door styles (' + cfg.styles.length + ')</option>' + cfg.styles.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
  $('#f-cat').innerHTML = '<option value="all">All categories</option>' + cfg.categories.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('#f-style').value = state.style; $('#f-cat').value = state.cat; $('#f-q').value = state.q; $('#f-sort').value = state.sort;
  $('#mode-slot').innerHTML = FC.modeToggle(state.mode);
  FC.wireCards($('#results'));

  var queue = [], shown = 0, grid = null;

  function matchSku(s) {
    if (state.cat !== 'all' && s.category !== state.cat) return false;
    var q = state.q.toLowerCase().replace(/["']/g, '').trim();
    if (!q) return true;
    var hay = (s.sku + ' ' + s.description + ' ' + s.subcategory + ' ' + s.category).toLowerCase().replace(/["']/g, '');
    return q.split(/\s+/).every(function (t) { return hay.indexOf(t) >= 0; });
  }
  function sync() {
    var p = new URLSearchParams();
    if (state.style !== 'all') p.set('style', state.style);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.q) p.set('q', state.q);
    if (state.sort) p.set('sort', state.sort);
    history.replaceState(null, '', 'shop.html' + (p.toString() ? '?' + p : ''));
  }

  function build() {
    queue = []; shown = 0; grid = null;
    var skus = cfg.skus.filter(matchSku), total = 0;
    var res = $('#results'); res.innerHTML = '';
    if (state.style === 'all' && !state.sort) {
      cfg.styles.forEach(function (st) {
        var list = skus.filter(function (s) { return !s.onlyStyles || s.onlyStyles.indexOf(st.id) >= 0; });
        if (!list.length) return;
        total += list.length;
        queue.push({ head: { style: st, count: list.length } });
        list.slice(0, PER_STYLE).forEach(function (s) { queue.push({ sku: s.sku, style: st.id }); });
      });
    } else {
      var items = [];
      var styles = state.style === 'all' ? cfg.styles : [FC.style(state.style)];
      styles.forEach(function (st) { skus.forEach(function (s) { if (!s.onlyStyles || s.onlyStyles.indexOf(st.id) >= 0) items.push({ sku: s.sku, style: st.id, cat: s.category, sub: s.subcategory }); }); });
      total = items.length;
      if (state.sort) {
        items.sort(function (a, b) { var d = FC.unitPrice(a.sku, a.style, state.mode) - FC.unitPrice(b.sku, b.style, state.mode); return state.sort === 'asc' ? d : -d; });
        queue = items;
      } else {
        var lastCat = null, lastSub = null;
        items.forEach(function (it) {
          if (it.cat !== lastCat) { queue.push({ cathead: it.cat }); lastCat = it.cat; lastSub = null; }
          if (it.sub !== lastSub && it.sub !== it.cat) { queue.push({ subhead: it.sub }); lastSub = it.sub; }
          queue.push(it);
        });
      }
    }
    $('#shop-sub').textContent = total ? total.toLocaleString() + ' item' + (total === 1 ? '' : 's') + (state.style === 'all' && !state.sort ? ' across ' + cfg.styles.length + ' door styles. Showing the first ' + PER_STYLE + ' in each; pick a style to see everything.' : '') : 'No matches';
    if (!total) res.innerHTML = '<div class="empty card">No cabinets match. Try clearing the search or picking another category.</div>';
    render();
  }

  function newGrid() { var g = document.createElement('div'); g.className = 'product-grid'; $('#results').appendChild(g); return g; }

  function render() {
    var res = $('#results'), count = 0, wrap;
    while (shown < queue.length && count < PAGE) {
      var it = queue[shown++];
      if (it.head) {
        var sec = document.createElement('div'); sec.className = 'style-group';
        sec.innerHTML = '<div class="group-head"><h2>' + FC.art.swatchImg(it.head.style) + esc(it.head.style.name) + '</h2>' +
          '<button class="btn secondary small" type="button" data-style="' + it.head.style.id + '">View all ' + it.head.count + '</button></div>';
        res.appendChild(sec); grid = document.createElement('div'); grid.className = 'product-grid'; sec.appendChild(grid);
      } else if (it.cathead) {
        var h = document.createElement('div'); h.className = 'group-head'; h.innerHTML = '<h2>' + esc(it.cathead) + '</h2>'; res.appendChild(h); grid = newGrid();
      } else if (it.subhead) {
        var sh = document.createElement('div'); sh.className = 'sub-head'; sh.textContent = it.subhead; res.appendChild(sh); grid = newGrid();
      } else {
        if (!grid) grid = newGrid();
        grid.insertAdjacentHTML('beforeend', FC.productCard(it.sku, it.style, state.mode));
        count++;
      }
    }
    $('#more-row').style.display = shown < queue.length ? '' : 'none';
  }

  $('#more-btn').addEventListener('click', render);
  $('#results').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-style]');
    if (b) { state.style = b.dataset.style; $('#f-style').value = state.style; sync(); build(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
  $('#f-style').addEventListener('change', function () { state.style = this.value; sync(); build(); });
  $('#f-cat').addEventListener('change', function () { state.cat = this.value; sync(); build(); });
  $('#f-sort').addEventListener('change', function () { state.sort = this.value; sync(); build(); });
  var qt; $('#f-q').addEventListener('input', function () { var v = this.value; clearTimeout(qt); qt = setTimeout(function () { state.q = v; sync(); build(); }, 200); });
  $('#mode-slot').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    state.mode = b.dataset.mode; FC.setMode(state.mode); $('#mode-slot').innerHTML = FC.modeToggle(state.mode); build();
  });
  build();
});
