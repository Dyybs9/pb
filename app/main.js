const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const root = document.documentElement;
if (!standalone) root.classList.add('browser');
else {
  // Écran d'accueil : la page ne défile plus, seul le contenu défile (voir #scroller).
  root.classList.add('pwa');
  // Même réglage que le tableau de bord TCG : la page passe sous la barre d'état (« black-translucent ») et,
  // depuis iOS 26, la hauteur annoncée est alors trop courte de la hauteur de la barre d'état : on prend la
  // hauteur de l'écran. MAIS une icône ajoutée avant ce réglage garde l'ancien (« default ») : la page commence
  // alors sous la barre d'état (marge du haut nulle) et forcer la hauteur de l'écran poussait la barre
  // d'onglets sous le bord. On ne force donc que si la page passe vraiment sous la barre d'état.
  const probe = (css) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;top:0;left:0;width:0;visibility:hidden;' + css;
    (document.body || root).appendChild(d);
    const r = { h: d.offsetHeight, pt: parseFloat(getComputedStyle(d).paddingTop) || 0, pb: parseFloat(getComputedStyle(d).paddingBottom) || 0 };
    d.remove(); return r;
  };
  const fit = () => {
    let h = Math.max(window.innerHeight, probe('height:100lvh').h);
    const safe = probe('height:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)');
    const full = matchMedia('(orientation: portrait)').matches ? screen.height : screen.width;
    const under = safe.pt > 0;
    if (under && full > h && full - h <= 80) h = full;
    root.style.setProperty('--app-h', h + 'px');
    window.__fit = { inner: window.innerHeight, lvh: probe('height:100lvh').h, screen: full, top: safe.pt, bottom: safe.pb, appH: h, under };
  };
  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 300));
  document.addEventListener('DOMContentLoaded', fit);
  addEventListener('load', fit);
}
// Safari ignore user-scalable=no : on bloque aussi le pincement et le double toucher.
['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// Double toucher : désactivé par touch-action: manipulation (styles.css), sans retarder les vrais touchers.
import { start } from './app.js?v=104';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
