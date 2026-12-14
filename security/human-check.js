// Human check on the sign-up screen (Cloudflare Turnstile), code team 13.12. Contract: security/README.md.
// OFF while the key for this server is empty: nothing loads, no widget shows, and the sign-up request is unchanged.
// Switch on: node tools/human-check-on.mjs --live <site key> (it also opens the page's security policy to Cloudflare).
(function () {
  'use strict';
  var KEYS = { live: '', next: '' }; // public site keys; the server holds the matching secrets (TURNSTILE_SECRET, TURNSTILE_SECRET_NEXT)
  var SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var key = KEYS[/[?&]api=api-next(&|$)/.test(location.search) ? 'next' : 'live'] || '';
  var token = '', id = null, box = null, loading = null;
  function load() {
    if (loading) return loading;
    loading = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = SRC; s.async = true; s.onload = ok;
      s.onerror = function () { loading = null; no(); }; document.head.appendChild(s);
    });
    return loading;
  }
  function reset() { token = ''; if (window.turnstile && id !== null) try { window.turnstile.reset(id); } catch (e) {} }
  function mount(el) {
    if (el === box) return; box = el; token = '';
    load().then(function () {
      if (!window.turnstile || box !== el || !document.body.contains(el)) return;
      if (id !== null) try { window.turnstile.remove(id); } catch (e) {}
      // interaction-only: most people never see it; a box to tick shows only when Cloudflare isn't sure
      id = window.turnstile.render(el, { sitekey: key, action: 'join', language: 'he', appearance: 'interaction-only', 'response-field': false,
        callback: function (t) { token = t; }, 'expired-callback': function () { reset(); }, 'error-callback': function () { token = ''; } });
    }).catch(function () {});
  }
  // the sign-up form is drawn again on each screen change, so the widget follows its place (#hc) whenever it appears
  function watch() { var el = document.getElementById('hc'); if (el) mount(el); else box = null; }
  if (key) { new MutationObserver(watch).observe(document.documentElement, { childList: true, subtree: true }); watch(); }
  window.HumanCheck = {
    on: function () { return !!key; },
    // the token, once Cloudflare has one, waiting up to ms for it; '' if none came
    wait: function (ms) {
      return new Promise(function (done) { var t0 = Date.now(); (function look() { if (token || Date.now() - t0 >= ms) done(token); else setTimeout(look, 200); })(); });
    },
    reset: reset, // a token works once: take a fresh one after every sign-up try
  };
})();
