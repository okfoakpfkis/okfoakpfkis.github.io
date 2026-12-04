'use strict';
globalThis.SlowolotFlight = (() => {
  const orbit = '<svg class="flight-orbits" viewBox="0 0 320 300" fill="none" aria-hidden="true"><g stroke="currentColor"><circle cx="160" cy="150" r="114"/><ellipse cx="160" cy="150" rx="48" ry="114" transform="rotate(-22 160 150)"/><ellipse cx="160" cy="150" rx="114" ry="42" transform="rotate(-22 160 150)"/><path stroke-dasharray="2 6" d="M3 195C42 268 133 279 227 214S322 78 294 55"/></g><g fill="#ffbb83"><circle cx="52" cy="187" r="4"/><circle cx="267" cy="111" r="3"/></g><g class="paper-plane" stroke="#24362f" stroke-width="1.6" stroke-linejoin="round"><path fill="#eff9af" d="m0 13 40-13-9 33-10-13-8 6 2-10Z"/><path fill="#90b679" d="m15 16 25-16-19 20-8 6Z"/></g></svg>';

  function countdown(app, key, round, total, detail, remaining) {
    let panel = app.querySelector('.flight-countdown');
    if (!panel || panel.dataset.roundKey !== key) {
      app.innerHTML = '<section class="flight-countdown" aria-labelledby="flight-title"><p class="flight-round"></p><h1 id="flight-title">Start rundy</h1><div class="flight-stage">'+orbit+'<div class="tile-shadow"><div class="count-tile"><span class="tile-grain" aria-hidden="true">✦</span><strong class="flight-count" role="status" aria-live="polite" aria-atomic="true"></strong></div></div></div><div class="flight-steps" aria-hidden="true"><i></i><i></i><i></i></div><p class="flight-detail"></p></section>';
      panel = app.firstElementChild;
      panel.dataset.roundKey = key;
      panel.querySelector('.flight-round').textContent = 'Runda '+round+' z '+total;
      panel.querySelector('.flight-detail').textContent = detail;
      window.scrollTo(0, 0);
    }
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    const value = seconds > 3 ? 'Gotowi?' : seconds ? String(seconds) : 'Start!';
    const count = panel.querySelector('.flight-count');
    if (count.textContent === value) return;
    count.textContent = value;
    panel.dataset.step = String(Math.min(seconds, 4));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      count.animate?.([{transform:'translateY(6px) scale(.88)',opacity:.65},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'});
    }
  }

  function roundHeader(round, total, detail) {
    // The caller escapes the player name; round letters and numbers come from the game engine.
    return '<header class="play-header flight-hud"><div class="flight-letter"><span>Litera</span><b>'+round.letter+'</b></div><div class="hud-round"><span class="eyebrow">Runda '+round.number+' / '+total+'</span><h1>'+detail+'</h1></div><div class="hud-clock"><span>Czas</span><strong id="timer" role="timer"></strong></div></header><div class="time-track"><i id="time-fill"></i></div>';
  }
  return { countdown, roundHeader };
})();
