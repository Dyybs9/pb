const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const root = document.documentElement;
if (!standalone) root.classList.add('browser');
else {
  // Écran d'accueil : la page ne défile plus, seul le contenu défile (voir #scroller).
  root.classList.add('pwa');
  // Hauteur de l'écran : on prend la plus grande hauteur annoncée. On ne la remplace par la hauteur
  // de l'écran que si la page passe sous la barre d'état (marge du haut non nulle) ; sinon (barre
  // d'état « default », notre cas) la page commence sous la barre d'état et la barre d'onglets
  // passait sous l'indicateur d'accueil.
  const probe = (css) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;top:0;left:0;width:0;visibility:hidden;' + css;
    (document.body || root).appendChild(d);
    const r = { h: d.offsetHeight, top: parseFloat(getComputedStyle(d).paddingTop) || 0 };
    d.remove();
    return r;
  };
  const fit = () => {
    let h = Math.max(window.innerHeight, probe('height:100lvh').h);
    const top = probe('height:0;padding-top:env(safe-area-inset-top)').top;
    const full = matchMedia('(orientation: portrait)').matches ? screen.height : screen.width;
    if (top > 0 && full > h && full - h <= 80) h = full;
    root.style.setProperty('--app-h', h + 'px');
  };
  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 300));
  document.addEventListener('DOMContentLoaded', fit);
  addEventListener('load', fit);
}
import { start } from './app.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
