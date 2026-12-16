const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const root = document.documentElement;
if (!standalone) root.classList.add('browser');
else {
  // Écran d'accueil : la page ne défile plus, seul le contenu défile (voir #scroller). iOS 26 annonce une hauteur
  // trop courte de la barre d'état : on prend la vraie hauteur de l'écran (même correctif que le TCG dashboard).
  root.classList.add('pwa');
  const fit = () => {
    let h = innerHeight; const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;top:0;height:100lvh;width:0;visibility:hidden';
    (document.body || root).appendChild(probe); h = Math.max(h, probe.offsetHeight); probe.remove();
    const full = matchMedia('(orientation: portrait)').matches ? screen.height : screen.width;
    if (full > h && full - h <= 80) h = full;
    root.style.setProperty('--app-h', h + 'px');
  };
  fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 300));
  document.addEventListener('DOMContentLoaded', fit); addEventListener('load', fit);
}
import { start } from './app.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
