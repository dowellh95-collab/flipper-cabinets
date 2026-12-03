/* ---------------------------------------------------------------------------
   Premium Choice quote XML export.

   Turns a Flipper Cabinets order into the same XML a ProKitchen export produces,
   which the dealer portal imports from New Quote > "Upload From Prokitchen".
   Format reference: flipper-cabinets-src/pc-xml-format.md (private folder).

   Browser:   FC.pcxml.build(order)            -> [{ filename, xml, styleId, mode, items }]
              FC.pcxml.download(file)           -> saves one file
              FC.pcxml.orderSheet(order)        -> plain-text sheet incl. hinge sides
   Webhook:   const pcxml = require('./js/pcxml.js');
              pcxml.build(order, cfg)           (cfg = parsed data/config.json)

   Order shape (what checkout.js buildOrder creates / a Shopify webhook maps to):
     { id, placedAt, customer:{name,email,phone,company}, shipTo:{street,city,state,zip,notes},
       hardwareUpgrade, lines:[{ sku, styleId, mode:'rta'|'assembled', qty, note, hinge:'L'|'R'|'' }] }

   Rules:
   - One XML file per door style x assembly choice. The format holds a single Door Style and a
     single Assembled option per quote. Accessories go with the RTA file when there is one.
   - SKUs are sent bare (B12, BF3), as ProKitchen does. The door style is in the options block.
   - Hinge side is NEVER written to the XML (the portal does not take it). It is listed on the
     order sheet for manual entry.
   - Dealer costs are never used here. price is 0.0 unless opts.priceFor(line) supplies one.
--------------------------------------------------------------------------- */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.FC) {
    root.FC.pcxml = {
      build: function (order, opts) { return api.build(order, root.FC.cfg(), opts); },
      orderSheet: function (order, opts) { return api.orderSheet(order, root.FC.cfg(), opts); },
      download: api.download,
      hingeLines: function (order) { return api.hingeLines(order, root.FC.cfg()); },
      groups: function (order) { return api.groups(order, root.FC.cfg()); }
    };
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

  var DESC = { 'Full Height Base': 'Base Full Height Cabinets', '2-Drawer Base': '2 Drawer Base', '3-Drawer Base': '3 Drawer Base', 'Farm Sink Base': 'Farm Sink Cabinets' };

  function esc(s) { return String(s == null ? '' : s).replace(/\s*[\r\n]+\s*/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function num(n) { n = Number(n) || 0; return Number.isInteger(n) ? n.toFixed(1) : String(n); }
  function el(name, body, d) {
    var pad = new Array(d + 1).join('    ');
    if (body == null || body === '') return pad + '<' + name + '/>\n';
    if (Array.isArray(body)) return pad + '<' + name + '>\n' + body.join('') + pad + '</' + name + '>\n';
    return pad + '<' + name + '>' + esc(body) + '</' + name + '>\n';
  }
  function attrEl(name, attr, body, d) {
    var pad = new Array(d + 1).join('    ');
    return pad + '<' + name + ' ' + attr + '>\n' + body.join('') + pad + '</' + name + '>\n';
  }

  function isOptionSku(s) { return s.category === 'Options & Samples'; }
  function isCabinet(s) { return ['Wall Cabinets', 'Base Cabinets', 'Sink Bases', 'Drawer Bases', 'Vanity Cabinets', 'Tall Cabinets'].indexOf(s.category) >= 0; }

  function describe(s) {
    if (/^REP/.test(s.sku)) return 'Refrigerator End Panel';
    if (/^BP\d/.test(s.sku)) return 'Back Panel';
    if (/^BS\d/.test(s.sku)) return 'Base Skin';
    if (/^WS\d/.test(s.sku)) return 'Wall Skin';
    if (/^TS\d/.test(s.sku)) return 'Tall Skin';
    if (/^BF\d/.test(s.sku)) return 'Base Filler';
    if (/^WF\d/.test(s.sku)) return 'Wall Filler';
    if (/^TF\d/.test(s.sku)) return 'Tall Filler';
    if (isCabinet(s)) return DESC[s.subcategory] || s.subcategory;
    return String(s.description || s.sku).replace(/\s*\(.*$/, '');
  }

  function counts(s) {
    var k = s.kind || '', dr = s.drawers || 0, dd = s.doors || 0;
    if (!isCabinet(s)) return [0, 0, 0];
    if (/^wall/.test(k)) return [dd, 0, dr];
    if (k === 'tall' || k === 'oven') return [Math.ceil(dd / 2), Math.floor(dd / 2), dr];
    return [0, dd, dr];
  }

  function dims(s) {
    var w = s.w, h = s.h, d = s.d;
    if (/^(BS|WS|TS)\d/.test(s.sku) && d === 0.25) { var t = w; w = d; d = t; } /* skins: ProKitchen lists thickness as width */
    return [w, h, d];
  }

  function styleOf(cfg, line) {
    var list = cfg.styles, i;
    for (i = 0; i < list.length; i++) if (list[i].id === line.styleId) return list[i];
    for (i = 0; i < list.length; i++) if (list[i].name === line.style) return list[i];
    return null;
  }
  function skuOf(cfg, code) {
    for (var i = 0; i < cfg.skus.length; i++) if (cfg.skus[i].sku === code) return cfg.skus[i];
    return null;
  }
  function needsHinge(s) { return !!s && isCabinet(s) && s.doors === 1 && !/^vanity-sd/.test(s.kind || ''); }

  /* Split an order into import groups. Returns { groups:[{styleId, style, mode, lines:[{line, sku}]}], manual:[...], unknown:[...] } */
  function groups(order, cfg) {
    var byKey = {}, order_ = [], manual = [], unknown = [];
    (order.lines || []).forEach(function (l) {
      var s = skuOf(cfg, l.sku), st = styleOf(cfg, l);
      if (!s || !st) { unknown.push(l); return; }
      if (isOptionSku(s)) { manual.push({ line: l, sku: s, style: st }); return; }
      var mode = (l.mode === 'assembled' && s.assembledAvailable) ? 'assembled' : 'rta';
      var key = st.id + '|' + (isCabinet(s) ? mode : 'acc');
      if (!byKey[key]) { byKey[key] = { styleId: st.id, style: st, mode: isCabinet(s) ? mode : 'acc', lines: [] }; order_.push(key); }
      byKey[key].lines.push({ line: l, sku: s });
    });
    /* Accessories ride with the RTA file for that style, else the assembled file, else stand alone as RTA. */
    var out = [];
    order_.forEach(function (k) { if (byKey[k].mode !== 'acc') out.push(byKey[k]); });
    order_.forEach(function (k) {
      var g = byKey[k]; if (g.mode !== 'acc') return;
      var host = out.filter(function (x) { return x.styleId === g.styleId && x.mode === 'rta'; })[0] ||
                 out.filter(function (x) { return x.styleId === g.styleId; })[0];
      if (host) host.lines = host.lines.concat(g.lines); else { g.mode = 'rta'; out.push(g); }
    });
    return { groups: out, manual: manual, unknown: unknown };
  }

  function person(first, last, email, phone, company, addr, withInvoice) {
    var a = function (n) {
      return el(n, [el('address', addr.address, 4), el('city', addr.city, 4), el('state', addr.state, 4), el('zip', addr.zip, 4), el('country', addr.country, 4)], 3);
    };
    var kids = [el('firstName', first, 3), el('lastName', last, 3), el('email', email, 3), el('phoneWork', phone, 3), el('phoneHome', '', 3), el('phoneMobile', '', 3), el('fax', '', 3),
      el('company', company, 3), a('mailingAddress'), a('shipmentAddress')];
    if (withInvoice) kids.push(a('invoiceTo'));
    return kids;
  }
  var BLANK_ADDR = { address: '', city: '', state: '', zip: '', country: '' };

  function dateParts(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return [el('mm', String(d.getMonth() + 1), 4), el('dd', String(d.getDate()), 4), el('yyyy', String(d.getFullYear()), 4)];
  }

  function buildGroup(order, cfg, g, opts) {
    opts = opts || {};
    var X = cfg.pcxml, assembled = g.mode === 'assembled', st = g.style;
    var cust = order.customer || {}, ship = order.shipTo || {};
    var nm = String(cust.name || '').trim(), sp = nm.lastIndexOf(' ');
    var first = sp > 0 ? nm.slice(0, sp) : '', last = sp > 0 ? nm.slice(sp + 1) : (nm || 'Unassigned');
    var addr = { address: ship.street || '', city: ship.city || '', state: STATES[String(ship.state || '').toUpperCase()] || ship.state || '', zip: ship.zip || '', country: 'United States' };
    var dealer = opts.dealer || {};
    var dAddr = dealer.address || BLANK_ADDR;
    var notes = [order.id ? 'Flipper Cabinets order ' + order.id : '', ship.notes || ''].filter(Boolean).join(' | ');

    /* Hinge side is not exported, so L and R lines of one SKU collapse into a single XML line. */
    var merged = [], seen = {};
    g.lines.forEach(function (x) {
      var k = x.sku.sku + '|' + (isCabinet(x.sku) ? '' : (x.line.note || ''));
      if (seen[k]) seen[k].line = { qty: seen[k].line.qty + x.line.qty, note: seen[k].line.note, sku: x.line.sku };
      else { seen[k] = { sku: x.sku, line: { qty: x.line.qty, note: x.line.note, sku: x.line.sku } }; merged.push(seen[k]); }
    });
    var items = merged.map(function (x, i) {
      var s = x.sku, c = counts(s), dm = dims(s), price = opts.priceFor ? opts.priceFor(x.line, s) : 0;
      var note = isCabinet(s) ? '' : (x.line.note || '');
      return el('ItemInfo', [
        el('itemNo', String(i + 1), 5), el('sku', s.sku, 5), el('factoryCode', s.sku, 5), el('qty', num(x.line.qty), 5), el('description', describe(s), 5),
        el('note', note, 5), el('width', num(dm[0]), 5), el('height', num(dm[1]), 5), el('depth', num(dm[2]), 5),
        el('numUpperDoors', String(c[0]), 5), el('numLowerDoors', String(c[1]), 5), el('numDrawers', String(c[2]), 5),
        el('hinge', '', 5), el('price', num(price), 5), el('uom', 'each', 5)], 4);
    });

    var opt = function (name, value, code) { return el('option', [el('name', name, 5), el('value', value, 5), el('factoryCode', code || '', 5)], 4); };
    var totals = [];
    if (assembled) totals.push(el('TotalPageOption', [el('name', 'Assembled (' + num(X.assemblyPct) + '%)', 5), el('price', '0.0', 5)], 4));
    totals.push(el('TotalPageOption', [el('name', 'Upgrade to Salices Slides and Hinges (0.0%)', 5), el('price', '0.0', 5)], 4));
    totals.push(el('TotalPageOption', [el('name', 'Rush Shipping (0.0%)', 5), el('price', '0.0', 5)], 4));

    /* ProKitchen writes CRLF line endings; match it. */
    var xml = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + el('xml', [
      attrEl('projectDetails', 'Source="' + esc(X.source) + '"', [
        el('design', [el('contractNo', '', 3), el('orderNo', order.id || '', 3), el('designStatus', '', 3), el('processedBy', '', 3), el('notes', notes, 3),
          el('dateCreated', dateParts(order.placedAt), 3), el('lastModifiedDate', dateParts(order.placedAt), 3)], 2),
        el('dealer', person(dealer.firstName || '', dealer.lastName || '', dealer.email || '', dealer.phone || '', dealer.company || '', dAddr, false), 2),
        el('customer', person(first, last, cust.email || '', String(cust.phone || '').replace(/\D/g, ''), cust.company || '', addr, true), 2),
        el('designer', person('', '', '', '', '', BLANK_ADDR, false), 2),
        el('reviewer', person('', '', '', '', '', BLANK_ADDR, false), 2)
      ], 1),
      el('catalogs', [el('catalog', [
        el('catalogName', X.catalogName, 3), el('originalCatalog', X.catalogName, 3), el('catalogCode', '', 3),
        el('options', [
          opt('Cabinet Line', X.cabinetLine), opt('Door Style', st.name, st.pcCode), opt('Finish', st.name),
          opt('Assembled', assembled ? X.assembledValue : X.rtaValue), opt('Delivery', X.delivery), opt('Job Site Delivery', order.jobSiteDelivery ? 'Yes' : (X.jobSiteDelivery || 'No')),
          opt('Upgrade to Salices Slides and Hinges', X.salice), opt('Rush Shipping', X.rush)], 3),
        el('Items', items, 3), el('TotalPage', totals, 3)], 2)], 1)
    ], 0);
    return xml.replace(/\n/g, '\r\n');
  }

  function filenameFor(order, g) {
    var id = String(order.id || 'order').replace(/[^A-Za-z0-9_-]/g, '');
    return 'PC-' + id + '-' + (g.style.pcCode || g.styleId) + '-' + (g.mode === 'assembled' ? 'ASM' : 'RTA') + '.xml';
  }

  function build(order, cfg, opts) {
    var r = groups(order, cfg);
    return r.groups.map(function (g) {
      return { filename: filenameFor(order, g), xml: buildGroup(order, cfg, g, opts), styleId: g.styleId, styleName: g.style.name, mode: g.mode, items: g.lines.length };
    });
  }

  /* "SKU - qty - Hinge: L/R" lines (single-door cabinets), grouped like the XML files. */
  function hingeLines(order, cfg) {
    var out = [];
    groups(order, cfg).groups.forEach(function (g) {
      g.lines.forEach(function (x) {
        if (!needsHinge(x.sku)) return;
        out.push({ file: filenameFor(order, g), style: g.style.name, mode: g.mode, sku: x.sku.sku, qty: x.line.qty, hinge: x.line.hinge === 'L' || x.line.hinge === 'R' ? x.line.hinge : '?' });
      });
    });
    return out;
  }

  function orderSheet(order, cfg, opts) {
    var r = groups(order, cfg), ship = order.shipTo || {}, cust = order.customer || {}, X = [];
    X.push('PREMIUM CHOICE ENTRY SHEET - Flipper Cabinets order ' + (order.id || ''));
    X.push('Ship to: ' + [cust.company, cust.name].filter(Boolean).join(', ') + ', ' + ship.street + ', ' + ship.city + ', ' + ship.state + ' ' + ship.zip + (cust.phone ? ' | ' + cust.phone : ''));
    if (ship.notes) X.push('Delivery notes: ' + ship.notes);
    X.push('Hinge side is NOT in the XML. Set it by hand in the portal using the lists below.');
    r.groups.forEach(function (g) {
      X.push(''); X.push('=== ' + g.style.name + ' (' + (g.style.pcCode || 'code unknown') + ') - ' + (g.mode === 'assembled' ? 'ASSEMBLED' : 'RTA') + '  [' + filenameFor(order, g) + '] ===');
      var any = false;
      g.lines.forEach(function (x) {
        if (!needsHinge(x.sku)) return; any = true;
        X.push(x.sku.sku + ' - ' + x.line.qty + ' - Hinge: ' + (x.line.hinge === 'L' || x.line.hinge === 'R' ? x.line.hinge : 'NOT SET'));
      });
      if (!any) X.push('(no single-door cabinets: no hinge entry needed)');
    });
    if (r.manual.length) {
      X.push(''); X.push('=== Not in the XML: add by hand ===');
      r.manual.forEach(function (m) { X.push(m.sku.sku + ' - ' + m.line.qty + ' - ' + m.sku.description + ' (' + m.style.name + ')'); });
    }
    if (r.unknown.length) { X.push(''); X.push('=== Unrecognized lines (not exported) ==='); r.unknown.forEach(function (l) { X.push(l.sku + ' - ' + l.qty); }); }
    if (order.hardwareUpgrade) { X.push(''); X.push('Customer asked for the hardware upgrade: select "Upgrade to Salices Slides and Hinges" in the portal.'); }
    return X.join('\n') + '\n';
  }

  function download(file) {
    var blob = new Blob([file.xml], { type: 'application/xml' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  return { build: build, groups: groups, hingeLines: hingeLines, orderSheet: orderSheet, download: download, needsHinge: needsHinge };
});
