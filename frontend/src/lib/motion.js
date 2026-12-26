export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A real spring, written out as a CSS easing. Returns timing for element.animate(). */
export function spring(stiffness, damping, mass = 1) {
  const speed = Math.sqrt(stiffness / mass);
  const ratio = damping / (2 * Math.sqrt(stiffness * mass)); // below 1 it passes the end a little and comes back
  const wave = speed * Math.sqrt(1 - ratio * ratio);
  const length = Math.min(1.6, 5.5 / (ratio * speed));
  const at = (t) => 1 - Math.exp(-ratio * speed * t) * (Math.cos(wave * t) + ((ratio * speed) / wave) * Math.sin(wave * t));
  const points = Array.from({ length: 48 }, (_, i) => at((i / 47) * length).toFixed(4));
  points[47] = 1;
  return { duration: Math.round(length * 1000), easing: `linear(${points.join(',')})` };
}

const COLOURS = ['--planned', '--approved', '--paid', '--failed'];

/** Small calendar squares, thrown up from one point and pulled down. Only for the moment a payment lands. */
export function scatter(layer, { x: left, y: top }) {
  const few = layer.parentElement.clientWidth < 640 ? 10 : 16;
  for (let i = 0; i < few; i += 1) {
    const bit = document.createElement('i');
    const angle = (-170 + (160 * i) / (few - 1) + (Math.random() * 12 - 6)) * (Math.PI / 180);
    const reach = 110 + Math.random() * 150;
    const side = 8 + Math.random() * 10;
    bit.style.cssText = `left:${left}px;top:${top}px;width:${side}px;height:${side}px;background:var(${COLOURS[i % 4]})`;
    layer.append(bit);
    const [x, y, turn] = [Math.cos(angle) * reach * 1.3, Math.sin(angle) * reach, Math.random() * 300 - 150];
    bit.animate([
      { transform: 'translate(0, 0) scale(0.4)', easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)' },
      { transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`, offset: 0.42, opacity: 1, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { transform: `translate(${x * 1.25}px, ${y + 230}px) rotate(${turn * 2}deg)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 350, fill: 'both' }).finished.then(() => bit.remove(), () => {});
  }
}
