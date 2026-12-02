/* SVG cabinet front-elevation drawings, filled with the real door-style textures (assets/doors/tex).
   Structure/pulls/shape are original line art; the door color and grain come from the door images. */
(function (FC) {
  'use strict';
  function hex(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function toHex(a) { return '#' + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function shade(h, f) { var c = hex(h); return toHex(c.map(function (v) { return f < 0 ? v * (1 + f) : v + (255 - v) * f; })); }
  var uid = 0, FILL = null; // FILL: current door fill (pattern url or color)

  function r2(n) { return Math.round(n * 100) / 100; }
  function rect(x, y, w, h, fill, stroke, sw, extra) {
    return '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="' + fill + '"' +
      (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw >= 0.7 ? 1.2 : 0.8) + '" vector-effect="non-scaling-stroke"' : '') + (extra || '') + '/>';
  }

  /* One door / drawer front. o.pull: v-right v-left b-right b-left h-center none ; o.glass: bool */
  function panel(x, y, w, h, st, o) {
    var c = st.swatch, edge = shade(c, -0.38), out = '';
    var rail = Math.min(w, h) * 0.17;
    out += rect(x, y, w, h, FILL, edge, 0.7);
    var inner = function (r, sw, dark) {
      if (w - 2 * r < 2.5 || h - 2 * r < 2.5) return '';
      return rect(x + r, y + r, w - 2 * r, h - 2 * r, o.glass ? 'rgba(150,190,215,.55)' : FILL, edge, sw) +
        (o.glass ? '' : rect(x + r, y + r, w - 2 * r, h - 2 * r, '#000', null, 0, ' opacity="' + dark + '"'));
    };
    if (st.door === 'shaker') out += inner(rail, 0.6, 0.05);
    else if (st.door === 'slim') out += inner(Math.min(w, h) * 0.09, 0.6, 0.05);
    else if (st.door === 'inset') out += inner(rail, 0.6, 0.07) + rect(x + 0.6, y + 0.6, w - 1.2, h - 1.2, 'none', shade(c, 0.3), 0.5);
    else if (st.door === 'beveled') out += inner(rail * 0.9, 0.6, 0.03) + inner(rail * 1.4, 0.5, 0.06);
    else out += inner(rail, 0.6, 0.05);
    if (o.pull && o.pull !== 'none') {
      var pc = '#2b2f33', ph = Math.min(11, h * 0.28), pt = Math.min(5, h * 0.12), side = rail * 0.75 + 0.2;
      if (o.pull === 'h-center') { var pw = Math.min(w * 0.4, 14); out += rect(x + w / 2 - pw / 2, y + h / 2 - 0.55, pw, 1.1, pc, null, 0, ' rx="0.55"'); }
      else if (o.pull === 'v-right') out += rect(x + w - side - 1.1, y + pt, 1.1, ph, pc, null, 0, ' rx="0.55"');
      else if (o.pull === 'v-left') out += rect(x + side, y + pt, 1.1, ph, pc, null, 0, ' rx="0.55"');
      else if (o.pull === 'b-right') out += rect(x + w - side - 1.1, y + h - pt - ph, 1.1, ph, pc, null, 0, ' rx="0.55"');
      else if (o.pull === 'b-left') out += rect(x + side, y + h - pt - ph, 1.1, ph, pc, null, 0, ' rx="0.55"');
    }
    return out;
  }

  function drawCabinet(s, st) {
    var w = s.w, h = s.h, out = '', gap = 0.35, toe = 4.5, kind = s.kind, c = st.swatch;
    var frame = shade(c, -0.25), dark = '#2a2a2e';
    var body = function (ww, hh, x) {
      var bx = x || 0, bw = ww == null ? w : ww;
      return rect(bx, 0, bw, hh, FILL, shade(c, -0.55), 0.7) + rect(bx, 0, bw, hh, '#000', null, 0, ' opacity="0.12"');
    };
    var doorsRow = function (x0, y0, ww, hh, n, hint, glass) {
      var o = '', dw = (ww - gap * (n + 1)) / n, i, pull;
      for (i = 0; i < n; i++) {
        if (n === 1) pull = hint; else pull = i % 2 === 0 ? (hint[0] === 'b' ? 'b-right' : 'v-right') : (hint[0] === 'b' ? 'b-left' : 'v-left');
        o += panel(x0 + gap + i * (dw + gap), y0, dw, hh, st, { pull: pull, glass: glass });
      }
      return o;
    };
    var toeKick = function (top) { return rect(1, top, w - 2, toe, dark, null, 0, ' opacity="0.88"'); };
    var openBox = function (ww, hh, shelves, x) {
      x = x || 0; var o = body(ww, hh, x);
      o += rect(x + 1.2, 1.2, ww - 2.4, hh - 2.4, '#3a3835', null, 0);
      for (var i = 1; i <= shelves; i++) o += rect(x + 1.2, (hh * i) / (shelves + 1), ww - 2.4, 0.9, frame, null, 0);
      return o;
    };
    var wedge = function (x0, x1, hh, left) { // slanted side face for diagonal corner cabinets
      var pts = left ? [x0, 0, x1, 2, x1, hh - 2, x0, hh] : [x1, 0, x0, 2, x0, hh - 2, x1, hh];
      return '<polygon points="' + pts.join(' ') + '" fill="' + shade(c, -0.3) + '" stroke="' + shade(c, -0.55) + '" stroke-width="1" vector-effect="non-scaling-stroke"/>';
    };

    switch (kind) {
      case 'filler': case 'panel':
        out += rect(0, 0, w, h, FILL, shade(c, -0.4), 0.8);
        if (kind === 'panel' && w > 5 && h > 8) out += rect(w * 0.12, h * 0.04, w * 0.76, h * 0.92, '#000', shade(c, -0.3), 0.5, ' opacity="0.05"');
        return out;
      case 'molding':
        out += rect(0, 0, w, h, FILL, shade(c, -0.45), 0.6) + rect(0, h * 0.2, w, h * 0.12, '#000', null, 0, ' opacity="0.18"') +
          rect(0, h * 0.62, w, h * 0.1, '#fff', null, 0, ' opacity="0.22"');
        return out;
      case 'valance': case 'valance-rp': {
        out += '<path d="M0 0 H' + w + ' V' + (h * 0.55) + ' Q' + (w * 0.75) + ' ' + (h * 1.35) + ' ' + (w / 2) + ' ' + (h * 0.55) + ' Q' + (w * 0.25) + ' ' + (h * 1.35) + ' 0 ' + (h * 0.55) + ' Z" fill="' + FILL + '" stroke="' + shade(c, -0.45) + '" stroke-width="1" vector-effect="non-scaling-stroke"/>';
        if (kind === 'valance-rp') out += rect(w * 0.06, h * 0.12, w * 0.88, h * 0.4, '#000', shade(c, -0.3), 0.5, ' opacity="0.06"');
        return out;
      }
      case 'decor': case 'kit':
        out += '<path d="M' + (w * 0.15) + ' 0 H' + (w * 0.85) + ' V' + (h * 0.3) + ' Q' + (w * 0.85) + ' ' + h + ' ' + (w * 0.2) + ' ' + h + ' V' + (h * 0.75) + ' Q' + (w * 0.6) + ' ' + (h * 0.7) + ' ' + (w * 0.15) + ' ' + (h * 0.3) + ' Z" fill="' + FILL + '" stroke="' + shade(c, -0.45) + '" stroke-width="1" vector-effect="non-scaling-stroke"/>';
        return out;
      case 'deco-door':
        return panel(0, 0, w, h, st, { pull: 'none' });
      case 'knee':
        return body(w, h) + panel(gap, gap, w - 2 * gap, h - 2 * gap, st, { pull: 'h-center' });
      case 'rollout':
        out += rect(0, h * 0.35, w, h * 0.65, FILL, shade(c, -0.45), 0.7) + rect(0, 0, w, h * 0.4, '#000', shade(c, -0.45), 0.6, ' opacity="0.18"');
        return out;
      case 'wall-open': case 'base-open':
        return openBox(w, h, kind === 'base-open' ? 1 : Math.max(1, Math.round(h / 14)));
      case 'wall-x':
        out += openBox(w, h, 0) + '<line x1="1.2" y1="1.2" x2="' + (w - 1.2) + '" y2="' + (h - 1.2) + '" stroke="' + shade(c, -0.1) + '" stroke-width="1.6"/>' +
          '<line x1="' + (w - 1.2) + '" y1="1.2" x2="1.2" y2="' + (h - 1.2) + '" stroke="' + shade(c, -0.1) + '" stroke-width="1.6"/>';
        return out;
      case 'wall': case 'wall-glass':
        out += body(w, h) + doorsRow(0, gap, w, h - 2 * gap, s.doors || 1, 'b-right', kind === 'wall-glass');
        return out;
      case 'wall-micro': {
        var oh = h * 0.8;
        out += body(w, h) + rect(gap + 1, h - oh + 1, w - 2 * gap - 2, oh - 2, '#2d2f33', null, 0);
        out += panel(gap, gap, w - 2 * gap, h - oh - gap * 1.5 + 0.4, st, { pull: 'none' });
        return out;
      }
      case 'wall-blind': {
        var bw = w * 0.4;
        out += body(w, h) + rect(gap, gap, bw - gap, h - 2 * gap, '#000', shade(c, -0.3), 0.5, ' opacity="0.14"');
        out += panel(bw + gap, gap, w - bw - 2 * gap, h - 2 * gap, st, { pull: 'b-left' });
        return out;
      }
      case 'wall-diag': {
        var dw = Math.min(w * 0.55, 15.5), sx = (w - dw) / 2;
        out += wedge(0, sx, h, true) + wedge(w - sx, w, h, false) + body(dw, h, sx) +
          panel(sx + gap, gap, dw - 2 * gap, h - 2 * gap, st, { pull: 'b-right' });
        return out;
      }
      case 'tall': case 'oven': {
        out += body(w, h);
        if (kind === 'oven') {
          var topH = h * 0.38, ovH = 30;
          out += doorsRow(0, gap, w, topH - gap, 2, 'b-right');
          out += rect(gap + 1.5, topH + 1, w - 2 * gap - 3, ovH, '#2d2f33', null, 0);
          var bt = topH + ovH + 2, bh = h - toe - bt - gap;
          out += panel(gap, bt, w - 2 * gap, bh / 2 - gap / 2, st, { pull: 'h-center' }) + panel(gap, bt + bh / 2 + gap / 2, w - 2 * gap, bh / 2 - gap / 2, st, { pull: 'h-center' });
          return out + toeKick(h - toe);
        }
        var split = h * 0.46, lowerTop = h - toe - split, pairs = s.doors === 4 ? 2 : 1;
        out += doorsRow(0, gap, w, lowerTop - gap * 1.5, pairs, 'b-right') + doorsRow(0, lowerTop + gap * 0.5, w, split - gap * 1.5, pairs, 'v-right');
        return out + toeKick(h - toe);
      }
      case 'drawer-base': {
        out += body(w, h);
        var n = s.drawers, i;
        var avail = h - toe - gap * (n + 1);
        for (i = 0; i < n; i++) {
          var dh = n === 3 ? (i === 0 ? avail * 0.26 : avail * 0.37) : avail / n;
          var yy = gap + (n === 3 ? (i === 0 ? 0 : avail * 0.26 + (i - 1) * avail * 0.37 + gap * i) : i * (dh + gap));
          out += panel(gap, yy, w - 2 * gap, dh, st, { pull: 'h-center' });
        }
        return out + toeKick(h - toe);
      }
      case 'vanity-sd-l': case 'vanity-sd-r': {
        out += body(w, h);
        var bank = w * 0.42, left = kind === 'vanity-sd-l', dx = left ? 0 : w - bank, avail2 = h - toe - gap * 4, k;
        for (k = 0; k < 3; k++) out += panel(dx + gap, gap + k * (avail2 / 3 + gap), bank - 2 * gap, avail2 / 3, st, { pull: 'h-center' });
        var fx = left ? bank : 0, fw = w - bank;
        out += panel(fx + gap, gap, fw - 2 * gap, 5, st, { pull: 'none' }) + panel(fx + gap, gap * 2 + 5, fw - 2 * gap, h - toe - 5 - gap * 3, st, { pull: left ? 'v-right' : 'v-left' });
        return out + toeKick(h - toe);
      }
      case 'vanity-sd-c': {
        out += body(w, h);
        var cw = Math.min(w * 0.3, 23), cx = (w - cw) / 2, ad = h - toe - gap * 3;
        out += panel(cx + gap, gap, cw - 2 * gap, ad / 2, st, { pull: 'h-center' }) + panel(cx + gap, gap * 2 + ad / 2, cw - 2 * gap, ad / 2, st, { pull: 'h-center' });
        var sideW = cx, nd = s.doors === 4 ? 2 : 1;
        out += doorsRow(0, gap, sideW, h - toe - gap * 2, nd, 'v-right') + doorsRow(w - sideW, gap, sideW, h - toe - gap * 2, nd, 'v-left');
        return out + toeKick(h - toe);
      }
      case 'base-diag': {
        var dd = Math.min(w * 0.6, 24), ex = (w - dd) / 2;
        out += wedge(0, ex, h, true) + wedge(w - ex, w, h, false) + body(dd, h, ex) +
          doorsRow(ex, gap, dd, h - toe - gap * 2, 2, 'v-right') + rect(1, h - toe, w - 2, toe, dark, null, 0, ' opacity="0.88"');
        return out;
      }
      case 'base-micro': {
        out += body(w, h) + rect(gap + 1.5, gap + 1, w - 2 * gap - 3, 13.25, '#2d2f33', null, 0);
        out += panel(gap, 17, w - 2 * gap, h - toe - 17 - gap, st, { pull: 'h-center' });
        return out + toeKick(h - toe);
      }
      case 'base-pull':
        return body(w, h) + panel(gap, gap, w - 2 * gap, h - toe - 2 * gap, st, { pull: 'v-right' }) + toeKick(h - toe);
      case 'base-spice': {
        out += body(w, h);
        var ah = h - toe - gap * 5;
        for (var q = 0; q < 4; q++) out += panel(gap, gap + q * (ah / 4 + gap), w - 2 * gap, ah / 4, st, { pull: 'none' });
        return out + toeKick(h - toe);
      }
      default: break;
    }
    // ----- base family: base, base-fh, sink, farm, base-ls, base-blind -----
    out += body(w, h);
    var topH2 = 5, dy;
    if (kind === 'sink') { out += panel(gap, gap, w - 2 * gap, topH2 + 0.5, st, { pull: 'none' }); dy = gap * 2 + topH2 + 0.5; }
    else if (kind === 'farm') { out += rect(gap + 2, gap, w - 2 * gap - 4, 5.5, '#2d2f33', null, 0); dy = gap * 2 + 5.5; }
    else if (kind !== 'base-fh' && s.drawers) { out += panel(gap, gap, w - 2 * gap, topH2, st, { pull: 'h-center' }); dy = gap * 2 + topH2; }
    else dy = gap;
    var dhh = h - toe - dy - gap;
    if (kind === 'base-ls') out += doorsRow(0, dy, w, dhh, 2, 'v-right');
    else if (kind === 'base-blind') {
      var b2 = w * 0.34;
      out += rect(gap, dy, b2 - gap, dhh, '#000', shade(c, -0.3), 0.5, ' opacity="0.14"') + panel(b2 + gap, dy, w - b2 - 2 * gap, dhh, st, { pull: 'v-left' });
    } else out += doorsRow(0, dy, w, dhh, s.doors || 1, 'v-right');
    return out + toeKick(h - toe);
  }

  function cabinetSVG(sku, style, opts) {
    opts = opts || {};
    var s = typeof sku === 'string' ? FC.sku(sku) : sku;
    var st = typeof style === 'string' ? FC.style(style) : style;
    var VW = 220, VH = 240, pad = 22, id = ++uid;
    var drawS = s;
    if (s.kind === 'molding') drawS = Object.assign({}, s, { h: Math.max(s.h, 7) });
    else if (s.kind === 'valance' || s.kind === 'valance-rp') drawS = Object.assign({}, s, { h: Math.max(s.h, 6) });
    // very thin/small accessories: draw at a legible minimum size
    var dw = Math.max(drawS.w, 3), dh = Math.max(drawS.h, 3);
    var wide = dw / dh > 4;
    var sc = Math.min((VW - 2 * pad) / dw, (VH - 2 * pad) / dh);
    if (!wide) sc = Math.min(sc, 9);
    if (dw < 8 && dh < 14) sc = Math.min(sc, 12);
    var cw = dw * sc, ch = dh * sc;
    var ox = (VW - cw) / 2, oy = wide ? (VH - ch) / 2 : VH - pad - ch - 6;
    FILL = st.texture ? 'url(#tx' + id + ')' : st.swatch;
    var tex = st.texture ? '<pattern id="tx' + id + '" patternUnits="userSpaceOnUse" width="24" height="24"><image href="' + st.texture + '" xlink:href="' + st.texture + '" width="24" height="24" preserveAspectRatio="none"/></pattern>' : '';
    var g = drawCabinet(Object.assign({}, drawS, { w: dw, h: dh }), st);
    return '<svg class="cab-svg" viewBox="0 0 ' + VW + ' ' + VH + '" role="img" aria-label="' + FC.esc(s.description + ' in ' + st.name) + ' illustration" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
      '<defs><linearGradient id="bg' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f1ea"/><stop offset="1" stop-color="#e3ded3"/></linearGradient>' + tex + '</defs>' +
      '<rect width="' + VW + '" height="' + VH + '" fill="url(#bg' + id + ')"/>' +
      '<rect y="' + (VH - pad + 2) + '" width="' + VW + '" height="' + (pad - 2) + '" fill="#d6d0c3"/>' +
      '<ellipse cx="' + (VW / 2) + '" cy="' + (VH - pad + 3) + '" rx="' + (cw / 2 + 6) + '" ry="4" fill="#000" opacity="0.14"/>' +
      '<g transform="translate(' + ox.toFixed(2) + ',' + oy.toFixed(2) + ') scale(' + sc.toFixed(4) + ')">' + g + '</g></svg>';
  }

  function swatchImg(st, cls) {
    return '<img class="' + (cls || 'swatch-img') + '" src="' + st.swatchImage + '" alt="' + FC.esc(st.name) + ' door" loading="lazy" width="60" height="60">';
  }

  FC.art = { cabinetSVG: cabinetSVG, swatchImg: swatchImg };
})(window.FC);
