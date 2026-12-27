// Small bits of motion that CSS cannot do alone. Everything here does nothing when motion is reduced (body.still).
export const still = () => document.body.classList.contains('still');
const out = t => 1 - (1 - t) ** 3;
// Calls fn(0..1) every frame for `ms`. The page already holds the final value, so stopping early is harmless.
export function tween(ms, fn, wait = 0) {
  if (still()) return; const t0 = performance.now() + wait; fn(0);
  const step = now => { const t = Math.min(1, Math.max(0, (now - t0) / ms)); fn(out(t)); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
// A short burst of paper from an element, for mastering a topic.
export function confetti(from) {
  if (still()) return; const b = from.getBoundingClientRect(), box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const colors = ['var(--accent)', 'var(--ink)', '#e9b44c', '#3f8f8a', '#d9764a'], end = [];
  for (let i = 0; i < 44; i++) {
    const s = document.createElement('i'), a = -Math.PI / 2 + (Math.random() - .5) * 2.2, v = 130 + Math.random() * 230, x = Math.cos(a) * v, y = Math.sin(a) * v, r = (Math.random() - .5) * 900;
    s.style.background = colors[i % 5]; box.append(s);
    end.push(s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px,${y}px) rotate(${r / 2}deg)`, opacity: 1, offset: .35, easing: 'ease-in' }, { transform: `translate(${x * 1.35}px,${y + 420}px) rotate(${r}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'both' }).finished);
  }
  box.style.left = `${b.left + Math.min(b.width / 2, 220)}px`; box.style.top = `${b.top + b.height / 2}px`; document.body.append(box); Promise.allSettled(end).then(() => box.remove());
}
