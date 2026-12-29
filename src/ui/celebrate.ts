import { reducedMotion } from './html';

const COLORS = ['#ff5a0a', '#ffb000', '#f6f1ec', '#ff2d00'];

/** Ledakan konfeti singkat saat sesi latihan selesai. */
export function celebrate() {
  if (reducedMotion()) return;
  for (let i = 0; i < 48; i++) {
    const el = document.createElement('i');
    el.className = 'confetti';
    el.setAttribute('aria-hidden', 'true');
    el.style.background = COLORS[i % COLORS.length]!;
    document.body.append(el);
    const angle = Math.random() * Math.PI * 2, far = 90 + Math.random() * 220;
    const x = Math.cos(angle) * far, y = Math.sin(angle) * far;
    el.animate([
      { transform: 'translate(0, 0) rotate(0)', opacity: 1 },
      { transform: `translate(${x}px, ${y - 80}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${x * 1.15}px, ${y + 140}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }).onfinish = () => el.remove();
  }
}
