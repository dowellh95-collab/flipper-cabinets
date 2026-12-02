/* ---------------------------------------------------------------------------
   Checkout provider adapter.
   The checkout page only talks to FC.checkout.provider() through this interface:

     mountPayment(el, ctx)  -> render the payment UI into el (Stripe Elements, Shopify, etc.)
     createOrder(order)     -> Promise<{ id, status, ... }>  (charge + create the order)

   To go live, add a provider below (e.g. 'stripe' or 'shopify') and set
   "checkout.provider" in data/config.json. Nothing else in the site needs to change:
     - Stripe:  mountPayment mounts a Payment Element; createOrder calls your server
                endpoint that creates a PaymentIntent / Checkout Session, then confirms.
     - Shopify: build a cart/checkout via the Storefront API from order.lines and redirect
                to the returned checkoutUrl (resolve with { redirect: url }).
   The `order` object shape is documented in checkout.js (buildOrder).
--------------------------------------------------------------------------- */
(function (FC) {
  'use strict';
  var ORDERS_KEY = 'fc_orders_demo', LAST_KEY = 'fc_last_order_demo';

  var providers = {
    demo: {
      label: 'Demo (no payment)',
      mountPayment: function (el) {
        el.innerHTML = '<div class="paybox"><strong>Demo mode: no payment is taken.</strong>' +
          '<p class="small" style="margin:6px 0 0">No card details are collected on this site. In the live store, your payment form (Stripe or Shopify checkout) appears here. ' +
          'Placing this demo order just creates a sample confirmation.</p></div>';
      },
      createOrder: function (order) {
        return new Promise(function (resolve) {
          var id = 'DEMO-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 5).toUpperCase();
          var saved = Object.assign({}, order, { id: id, status: 'DEMO ORDER - no payment taken', placedAt: new Date().toISOString() });
          var all = []; try { all = JSON.parse(localStorage.getItem(ORDERS_KEY)) || []; } catch (e) {}
          all.push(saved); localStorage.setItem(ORDERS_KEY, JSON.stringify(all.slice(-20)));
          localStorage.setItem(LAST_KEY, id);
          setTimeout(function () { resolve(saved); }, 450);
        });
      },
      getOrder: function (id) {
        var all = []; try { all = JSON.parse(localStorage.getItem(ORDERS_KEY)) || []; } catch (e) {}
        return all.filter(function (o) { return o.id === id; })[0] || null;
      }
      // After a live provider takes over, keep getOrder if you still want a local confirmation page.
    }
    // stripe: { label: 'Stripe', mountPayment: function (el, ctx) {...}, createOrder: function (order) {...} },
    // shopify: { label: 'Shopify', mountPayment: function (el) { el.innerHTML = 'You will pay on Shopify.'; }, createOrder: function (order) {...} }
  };

  FC.checkout = {
    provider: function () { var name = (FC.cfg().checkout || {}).provider || 'demo'; return providers[name] || providers.demo; },
    providerName: function () { return (FC.cfg().checkout || {}).provider || 'demo'; },
    lastOrderId: function () { return localStorage.getItem(LAST_KEY); }
  };
})(window.FC);
