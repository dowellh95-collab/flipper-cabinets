/* Product photo carousel: catalog diagrams + Premium Choice photos. Vanilla JS. */
(function (FC) {
  'use strict';
  var esc = FC.esc;

  function photoFitsStyle(photo, style) {
    var tags = photo.tags || [];
    var colorTags = ['white', 'gray', 'ashleaf', 'timberwood'];
    var hasColor = tags.some(function (t) { return colorTags.indexOf(t) >= 0; });
    if (!hasColor) return true;
    var id = style.id || '';
    var door = style.door || '';
    if (tags.indexOf('white') >= 0 && (id.indexOf('white') >= 0)) return true;
    if (tags.indexOf('gray') >= 0 && (id.indexOf('gray') >= 0)) return true;
    if (tags.indexOf('ashleaf') >= 0 && id.indexOf('ashleaf') >= 0) return true;
    if (tags.indexOf('timberwood') >= 0 && id.indexOf('timberwood') >= 0) return true;
    return false;
  }

  function isDetailShot(photo) {
    var tags = photo.tags || [];
    return tags.indexOf('dovetail') >= 0 || tags.indexOf('hinge') >= 0 || tags.indexOf('plywood') >= 0;
  }

  FC.gallerySlides = function (sku, style, gallery) {
    var slides = [], seen = {};
    function add(item) {
      if (!item || !item.src || seen[item.src]) return;
      seen[item.src] = 1;
      slides.push(item);
    }
    if (!gallery) return slides;

    var map = gallery.skuMap && gallery.skuMap[sku.sku];
    if (map && gallery.diagrams && gallery.diagrams[map.diagram]) {
      var d = gallery.diagrams[map.diagram];
      add({
        src: d.src, thumb: d.thumb || d.src,
        alt: (d.alt || 'Catalog diagram') + ' — ' + sku.sku,
        caption: sku.sku + ' \u00b7 ' + FC.dims(sku),
        kind: 'diagram',
        match: map.match
      });
    }

    var typeIds = (gallery.typePhotos && gallery.typePhotos[sku.kind]) || [];
    typeIds.forEach(function (id) {
      var p = gallery.photos && gallery.photos[id];
      if (p && photoFitsStyle(p, style)) add({ src: p.src, thumb: p.thumb || p.src, alt: p.alt, caption: p.caption, kind: 'photo' });
    });

    add({
      src: style.image,
      thumb: style.swatchImage || style.image,
      alt: style.name + ' door front',
      caption: style.name + ' door front',
      kind: 'door'
    });

    ((gallery.styleLifestyle && gallery.styleLifestyle[style.id]) || []).forEach(function (id) {
      var p = gallery.photos && gallery.photos[id];
      if (p) add({ src: p.src, thumb: p.thumb || p.src, alt: p.alt, caption: p.caption, kind: 'lifestyle' });
    });

    if (FC.isCabinet(sku) || sku.kind === 'rollout' || sku.kind === 'panel' || sku.kind === 'deco-door' || sku.kind === 'option' || sku.kind === 'kit') {
      (gallery.construction || []).forEach(function (id) {
        var p = gallery.photos && gallery.photos[id];
        if (!p) return;
        if (isDetailShot(p) || photoFitsStyle(p, style)) {
          add({ src: p.src, thumb: p.thumb || p.src, alt: p.alt, caption: p.caption, kind: 'construction' });
        }
      });
    }

    if (slides.length < 2) {
      (gallery.construction || []).forEach(function (id) {
        var p = gallery.photos && gallery.photos[id];
        if (p) add({ src: p.src, thumb: p.thumb || p.src, alt: p.alt, caption: p.caption, kind: 'construction' });
      });
    }
    return slides;
  };

  FC.galleryHTML = function (slides) {
    if (!slides || !slides.length) return '';
    var figures = slides.map(function (s, i) {
      var load = i < 2 ? 'eager' : 'lazy';
      return '<figure class="gallery-slide' + (i === 0 ? ' is-on' : '') + '" data-i="' + i + '">' +
        '<img src="' + esc(s.src) + '" alt="' + esc(s.alt || '') + '" loading="' + load + '" decoding="async">' +
        '</figure>';
    }).join('');
    var thumbs = slides.map(function (s, i) {
      return '<button type="button" class="gallery-thumb' + (i === 0 ? ' on' : '') + '" data-gallery-i="' + i + '" role="tab" aria-selected="' + (i === 0) + '" aria-label="' + esc((s.caption || s.alt || 'Photo') + ' (' + (i + 1) + ' of ' + slides.length + ')') + '">' +
        '<img src="' + esc(s.thumb || s.src) + '" alt="" loading="lazy" decoding="async"></button>';
    }).join('');
    return '<div class="gallery" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Product photos">' +
      '<div class="gallery-main">' +
        '<button type="button" class="gallery-btn prev" data-gallery="prev" aria-label="Previous photo">\u2039</button>' +
        '<div class="gallery-viewport"><div class="gallery-track">' + figures + '</div></div>' +
        '<button type="button" class="gallery-btn next" data-gallery="next" aria-label="Next photo">\u203a</button>' +
      '</div>' +
      '<p class="gallery-caption" data-gallery-caption>' + esc(slides[0].caption || '') + '</p>' +
      (slides.length > 1 ? '<div class="gallery-thumbs" role="tablist" aria-label="Photo thumbnails">' + thumbs + '</div>' : '') +
      '<p class="photo-note">Catalog diagram and Premium Choice photos. Color and grain vary.</p>' +
      '</div>';
  };

  FC.bindGallery = function (root, slides) {
    var el = root.querySelector('.gallery');
    if (!el || !slides || !slides.length) return;
    var i = 0, n = slides.length;
    var track = el.querySelector('.gallery-track');
    var cap = el.querySelector('[data-gallery-caption]');
    var thumbs = el.querySelectorAll('.gallery-thumb');
    var figs = el.querySelectorAll('.gallery-slide');

    function go(to) {
      i = (to + n) % n;
      track.style.transform = 'translateX(' + (-i * 100) + '%)';
      if (cap) cap.textContent = slides[i].caption || '';
      for (var t = 0; t < thumbs.length; t++) {
        thumbs[t].classList.toggle('on', t === i);
        thumbs[t].setAttribute('aria-selected', t === i ? 'true' : 'false');
      }
      for (var f = 0; f < figs.length; f++) figs[f].classList.toggle('is-on', f === i);
    }

    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-gallery], [data-gallery-i]');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.gallery === 'prev') go(i - 1);
      else if (b.dataset.gallery === 'next') go(i + 1);
      else if (b.dataset.galleryI != null) go(+b.dataset.galleryI);
    });

    el.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    });

    var startX = 0, startY = 0, dragging = false;
    var vp = el.querySelector('.gallery-viewport');
    vp.addEventListener('pointerdown', function (e) {
      dragging = true; startX = e.clientX; startY = e.clientY;
      try { vp.setPointerCapture(e.pointerId); } catch (err) {}
    });
    vp.addEventListener('pointerup', function (e) {
      if (!dragging) return;
      dragging = false;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1));
    });
    vp.addEventListener('pointercancel', function () { dragging = false; });
  };
})(window.FC);
