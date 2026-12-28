import './graphics.css';
import { currentProfile, setProfile } from '../core/view.js';
/* Graphics on the title screen: Auto adjusts as you fly, Performance favours a steady frame rate, Quality never gives way */
const choices = [...document.querySelectorAll('[data-graphics]')],
  show = () => {
    for (const b of choices) b.setAttribute('aria-pressed', b.dataset.graphics === currentProfile());
  };
for (const b of choices)
  b.onclick = () => {
    setProfile(b.dataset.graphics);
    show();
  };
show();
