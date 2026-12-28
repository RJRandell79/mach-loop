import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
let toastT = 0;
export function toast(s, ms = 2200) {
  const e = byId('toast');
  e.textContent = s;
  e.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove('on'), ms);
}
on('notify', toast);
export const hideToast = () => byId('toast').classList.remove('on');
