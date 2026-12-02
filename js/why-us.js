FC.boot('why-us.html', function (cfg) {
  var esc = FC.esc;
  var specs = (cfg.whyUs && cfg.whyUs.qualitySpecs) || [];
  var list = document.getElementById('quality-specs');
  if (list) {
    list.innerHTML = specs.map(function (s) { return '<li>' + esc(s.text) + '</li>'; }).join('');
  }
  var doors = document.getElementById('why-doors');
  if (doors) {
    doors.innerHTML = '<p class="lbl">Framed door styles</p><div class="why-door-row">' +
      cfg.styles.map(function (st) {
        return '<a class="why-door" href="' + FC.styleURL(st.id) + '">' + FC.doorImg(st, '', st.name) + '<span>' + esc(st.name) + '</span></a>';
      }).join('') + '</div>';
  }
  var lead = document.getElementById('lead-typical');
  if (lead) lead.textContent = FC.leadText('rta') + '.';
  if (location.hash) {
    var el = document.getElementById(location.hash.slice(1));
    if (el) el.scrollIntoView();
  }
});
