// The number on a monitor: what it says comes from ../main/desk/labels.js.
import { applyTheme } from './themes.js';

const api = window.bobApi, $ = (id) => document.getElementById(id);
api.on('settings', (s) => s.accent && applyTheme(s.accent, s.look));
api.on('desk:show', ({ n, name, main, about }) => {
  $('n').textContent = n;
  $('name').textContent = name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
  $('about').textContent = about;
  $('sign').classList.toggle('main', !!main);
  requestAnimationFrame(() => document.body.classList.add('shown'));
});
api.on('desk:hide', () => document.body.classList.remove('shown'));
