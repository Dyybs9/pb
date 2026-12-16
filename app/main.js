const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const root = document.documentElement;
if (!standalone) root.classList.add('browser');
else {
  // iOS 26, appli de l'écran d'accueil : la hauteur annoncée oublie la barre d'état, ce qui laisse une bande vide
  // sous la barre d'onglets. On mesure l'écart avec l'écran réel et on redescend les éléments fixés en bas.
  const fit = () => {
    const full = matchMedia('(orientation: portrait)').matches ? screen.height : screen.width;
    const gap = full - innerHeight;
    root.style.setProperty('--vgap', (gap > 0 && gap <= 80 ? gap : 0) + 'px');
  };
  fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 300));
}
import { start } from './app.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
