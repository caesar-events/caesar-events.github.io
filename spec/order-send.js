// Folder spec/: spec.js builds the spec page and its download, order-send.js sends the order to the rep through api. Loaded by index.html.
// Sending an order safely on a weak phone connection.
// Each spec gets one order key (a UUID). The key is kept in local storage until the server confirms the order, so a
// retry, a second tap or a reload after a lost answer sends the same key, and the server returns the order it
// already has instead of making a second one (contract.md, "Order key"). A changed order gets a new key.
// Exposes window.CaesarOrder, and module.exports for Node tests.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.CaesarOrder = f(); })(this, function () {
  const STORE = 'ks_ok', TIMEOUT = 30000, RETRIES = 2;
  const uuid = () => { try { return crypto.randomUUID(); } catch (e) { return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); } };
  // a short fingerprint of the order, so the key follows the spec and not the tab (the seating picture is left out:
  // it is drawn again on each tap and adds nothing the rest of the order doesn't already say)
  const sig = o => { const s = JSON.stringify(o, (k, v) => (k === 'plan_png' ? undefined : v)); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + ':' + s.length; };
  // UX 28.12: one phone can hold more than one event (Noam: "שאוכל להזמין עוד אירוע ולא לשנות את הקיים"). The store keeps a
  // key for each spec not yet confirmed (up to KEEP), so going back to the first event after an answer that was lost still
  // sends the first key, and the server gives back the order it already has instead of a second spec to the rep.
  const KEEP = 5;
  const keys = store => { let o = null; try { o = JSON.parse(store.getItem(STORE) || 'null'); } catch (e) { } return Array.isArray(o) ? o.filter(x => x && x.k && x.g) : o && o.k && o.g ? [o] : []; };
  const put = (store, a) => { try { a.length ? store.setItem(STORE, JSON.stringify(a.slice(0, KEEP))) : store.removeItem(STORE); } catch (e) { } };
  // ev: the event's own id (UX 28.12), so two events with the same content (two dinners for 20) are two orders,
  // while sending the same event again is still one
  const gOf = (order, ev) => sig(order) + (ev ? '|' + ev : '');
  function keyFor(order, store, ev) {
    const g = gOf(order, ev), a = keys(store), f = a.find(x => x.g === g);
    if (f) return f.k;
    const k = uuid(); put(store, [{ k, g }].concat(a)); return k;
  }
  // the server confirmed this order: its key is dropped, the other events' keys stay (no order: all of them)
  function done(store, order, ev) { if (order === undefined) { try { store.removeItem(STORE); } catch (e) { } return; } const g = gOf(order, ev); put(store, keys(store).filter(x => x.g !== g)); }
  // before a retry: no network, wait for it (up to 90 s); else a short pause (26.12)
  const WAIT_MAX = 90000;
  function netWait(nav, ms) {
    return new Promise((ok) => {
      if (!nav || nav.onLine !== false || typeof addEventListener !== 'function') return setTimeout(ok, ms == null ? 1500 : Math.min(ms, 1500));
      let t = 0; const go = () => { clearTimeout(t); removeEventListener('online', go); setTimeout(ok, 800); };
      t = setTimeout(go, ms == null ? WAIT_MAX : ms); addEventListener('online', go);
    });
  }
  // post(body, signal) -> Promise<{ok, status, d}>. Retries only when no answer came back (timeout or network error):
  // an answer from the server, good or bad, is final.
  async function send(post, order, opt) {
    opt = opt || {}; const store = opt.store || localStorage, timeout = opt.timeout || TIMEOUT, retries = opt.retries == null ? RETRIES : opt.retries;
    const order_key = keyFor(order, store, opt.ev), until = Date.now() + WAIT_MAX; let err = null; // all retries share one 90 s wait for the network
    for (let i = 0; i <= retries; i++) {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
      try {
        const r = await post(opt.ev ? { order, order_key, ev: opt.ev } : { order, order_key }, ac.signal); // release 10: the event id rides beside the order, so the content signature stays the same
        if (r && r.ok) done(store, order, opt.ev);
        // the server says this key belongs to another customer (e.g. a shared phone): drop it and send once with a new key
        if (r && r.status === 409 && r.d && r.d.error === 'order_key' && !opt._fresh) { done(store, order, opt.ev); return send(post, order, Object.assign({}, opt, { _fresh: true })); }
        return Object.assign({ tries: i + 1, order_key }, r);
      } catch (e) { err = e; } finally { clearTimeout(t); }
      if (i < retries) { if (opt.onRetry) opt.onRetry(i + 1); await (opt.wait || (() => netWait(typeof navigator !== 'undefined' ? navigator : null, Math.max(0, until - Date.now()))))(i + 1); }
    }
    return { ok: false, status: 0, d: {}, tries: retries + 1, order_key, error: err && (err.name || String(err)) };
  }
  return { send, keyFor, done, sig, uuid, netWait, STORE, TIMEOUT, RETRIES, WAIT_MAX };
});
