FC.boot('trade.html', function (cfg) {
  var $ = FC.$, form = $('#trade-form'), ok = $('#trade-ok');
  function setErr(i, m) { var e = i.parentNode.querySelector('.err-msg'); if (e) e.textContent = m || ''; }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var good = true;
    ['business', 'type', 'state', 'name', 'email'].forEach(function (n) {
      var i = form.elements[n], v = i.value.trim(), m = '';
      if (!v) m = 'Required';
      else if (n === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) m = 'Enter a valid email';
      else if (n === 'state' && !/^[A-Za-z]{2}$/.test(v)) m = 'Use the 2-letter state';
      setErr(i, m); if (m) good = false;
    });
    if (!good) return;
    var data = {}; Array.prototype.forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
    data.submittedAt = new Date().toISOString();
    var done = function (live) {
      var all = []; try { all = JSON.parse(localStorage.getItem('fc_trade_demo')) || []; } catch (x) {}
      all.push(data); localStorage.setItem('fc_trade_demo', JSON.stringify(all.slice(-10)));
      ok.style.display = ''; ok.innerHTML = '<strong>Demo application received.</strong> ' + (live ? 'Sent to the form endpoint.' : 'Nothing was sent anywhere; this is a demo form.') + ' In the live store, you would hear back about your trade account.';
      form.reset(); window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    var ep = cfg.forms && cfg.forms.tradeSignupEndpoint;
    if (ep) fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) }).then(function () { done(true); }).catch(function () { done(false); });
    else done(false);
  });
});
