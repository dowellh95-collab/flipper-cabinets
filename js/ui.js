/* Shared UI pieces: toast, RTA/Assembled toggle, real-photo cabinet fronts, door tiles. */
(function (FC) {
  'use strict';
  var $ = FC.$, esc = FC.esc;

  FC.toast = function (html) {
    var t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = html; t.classList.add('show');
    clearTimeout(FC._tt); FC._tt = setTimeout(function () { t.classList.remove('show'); }, 3200);
  };

  /* Segmented RTA / Assembled control. Returns html. */
  FC.modeToggle = function (mode, opts) {
    opts = opts || {};
    var dis = opts.disabledAssembled ? ' disabled title="Ships as-is"' : '';
    return '<div class="seg' + (opts.mini ? ' mini' : '') + '" role="group" aria-label="Assembly">' +
      '<button type="button" data-mode="rta" class="' + (mode === 'rta' ? 'on' : '') + '" aria-pressed="' + (mode === 'rta') + '">RTA</button>' +
      '<button type="button" data-mode="assembled" class="' + (mode === 'assembled' ? 'on' : '') + '" aria-pressed="' + (mode === 'assembled') + '"' + dis + '>Assembled</button></div>';
  };

  FC.styleURL = function (style) { return 'shop.html?style=' + encodeURIComponent(style); };
  FC.productURL = function (sku, style) { return 'product.html?sku=' + encodeURIComponent(sku) + '&style=' + encodeURIComponent(style); };

  /* Real door photo for a style. */
  FC.doorImg = function (style, cls, alt) {
    return '<img class="' + (cls || '') + '" src="' + esc(style.image) + '" alt="' + esc(alt === undefined ? style.name + ' door' : alt) + '" loading="lazy" decoding="async">';
  };

  /* Cabinet "front" built from the real door photo: one photo per door, cropped to the cabinet's proportions.
     scale = px per inch of width; kind decides which part of the door photo shows (wall = door panel, others = drawer + door). */
  var SCALE = { wall: 7, base: 8, tall: 3.3, other: 8 };
  FC.cabPhoto = function (sku, style, opts) {
    opts = opts || {};
    if (!FC.isCabinet(sku)) {
      /* flat pieces: a strip of the real door photo, sized to the piece */
      var maxH = 300 * (opts.zoom || 1), hp = Math.round(Math.min(maxH, Math.max(40, sku.h * 6 * (opts.zoom || 1)))), wp = Math.round(Math.min(maxH * 0.9, Math.max(22, sku.w * hp / sku.h)));
      if (sku.kind === 'molding') { hp = Math.round(40 * (opts.zoom || 1)); wp = Math.round(Math.min(maxH, 220 * (opts.zoom || 1))); }
      return '<div class="cabphoto kind-panel" role="img" aria-label="' + esc(style.name + ' ' + sku.description) + '" style="width:' + wp + 'px;height:' + hp + 'px"><img src="' + esc(style.image) + '" alt="" loading="lazy" decoding="async" style="object-position:50% 70%"></div>';
    }
    var kind = sku.kind === 'wall' ? 'wall' : sku.kind === 'tall' ? 'tall' : 'base';
    var k = opts.scale ? opts.scale : (SCALE[kind] || 8) * (opts.zoom || 1);
    var w = Math.max(70, Math.round(sku.w * k)), h = Math.round(sku.h * k);
    var n = Math.max(1, Math.min(4, sku.doors || (sku.w >= 24 ? 2 : 1)));
    var pos = kind === 'wall' ? '50% 92%' : kind === 'tall' ? '50% 50%' : '50% 0%';
    var imgs = '';
    for (var i = 0; i < n; i++) imgs += '<img src="' + esc(style.image) + '" alt="" loading="lazy" decoding="async" style="object-position:' + pos + '">';
    return '<div class="cabphoto kind-' + kind + '" role="img" aria-label="' + esc(style.name + ' ' + sku.description) + '" style="width:' + w + 'px;aspect-ratio:' + sku.w + '/' + sku.h + '">' + imgs + '</div>';
  };

  /* Big door tile linking to the shop filtered to that color. */
  FC.doorTile = function (st) {
    return '<a class="door-tile" href="' + FC.styleURL(st.id) + '" data-style="' + esc(st.id) + '">' +
      '<span class="door-photo">' + FC.doorImg(st, '', st.name + ' door front') + '</span>' +
      '<span class="door-name">' + esc(st.name) + '</span></a>';
  };
})(window.FC);
