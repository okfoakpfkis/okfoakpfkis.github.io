'use strict';

const scriptUrl = document.currentScript.src;
const menuLink = document.querySelector('[data-web-menu]');

function hasActiveGame() {
  const isOffline = menuLink.dataset.webMenu === 'offline';
  const isDuel = new URLSearchParams(location.search).get('mode') === 'duel';
  const keys = isOffline ? ['slowolot:offline:v1']
    : isDuel ? ['slowolot:duel-room', 'slowolot:duel-ticket'] : ['slowolot:room'];
  return keys.some(key => JSON.parse(localStorage.getItem(key) || 'null'));
}

if (menuLink) {
  menuLink.addEventListener('click', async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      if (hasActiveGame()) {
        if (!confirm('Opuścić grę i wrócić do wyboru trybu?')) return;
        if (!window.slowolotLeaveForMenu) throw new Error('Zaczekaj na wczytanie gry i spróbuj ponownie.');
        await window.slowolotLeaveForMenu();
      }
      location.assign(menuLink.href);
    } catch (error) {
      const notice = document.getElementById('message');
      notice.textContent = error.message || 'Nie udało się opuścić gry. Spróbuj ponownie.';
      notice.className = 'show';
    }
  });
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', scriptUrl)).catch(() => {});
}
