'use strict';

window.SlowolotMatchBreak = (() => {
  const origin = 'https://appassets.androidplatform.net';
  const used = new Set();
  let podium = '', screen = '', port = null, pending = null, sequence = 0;

  function update(code, finished) {
    const key = code ? 'slowolot:match-break:' + code : '';
    const next = key + (finished ? ':podium' : ':active');
    if (next === screen) return;
    screen = next;
    podium = finished ? key : '';
    // One room can host several consecutive matches.
    if (key && !finished) {
      used.delete(key);
      try { localStorage.removeItem(key); } catch {}
    }
  }

  function take() {
    if (!podium || used.has(podium) || document.hidden || location.origin !== origin) return false;
    used.add(podium);
    try {
      if (localStorage.getItem(podium) === '1') return false;
      localStorage.setItem(podium, '1');
    } catch {}
    return true;
  }

  function finish(id) {
    if (pending?.id !== id) return;
    const next = pending.next;
    pending = null;
    next();
  }

  window.addEventListener('message', event => {
    if (location.origin !== origin || event.data !== 'slowolot:match-port' || !event.ports[0]) return;
    port?.close();
    port = event.ports[0];
    port.onmessage = message => finish(message.data);
    port.onmessageerror = () => { if (pending) finish(pending.id); };
  });

  function leave(next) {
    if (pending) return;
    if (!take() || !port) return next();
    const id = String(++sequence);
    pending = {id, next};
    try { port.postMessage(id); } catch { finish(id); }
  }

  return {update, take, leave};
})();
