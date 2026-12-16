const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const root = document.documentElement;
if (!standalone) root.classList.add('browser');
import { start } from './app.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
