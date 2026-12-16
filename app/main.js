const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
if (!standalone) document.documentElement.classList.add('browser');
import { start } from './app.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
