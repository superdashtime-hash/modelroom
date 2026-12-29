// Themes. "Classic" and "Doodle" keep each lesson's own hue; the color themes give every lesson the same one.
// Each theme's lettering, shapes, scenery and home page colors are in css/app.css under [data-look]; its drawings are in art.js.
export const LOOKS = {
  classic: { name: 'Classic', chips: ['#f4f3f1', '#1e1a1c', '#cdd6e2', '#d5dfc6'] },
  doodle: { name: 'Doodle', fonts: 'Gochi+Hand&family=Patrick+Hand', chips: ['#fdfaf0', '#23242b', '#ffe066', '#ff8a7a'], light: { backdrop: '#fbf7ea' }, dark: { backdrop: '#1f2f29' } },
  ocean: { name: 'Ocean', fonts: 'Fredoka:wght@500;600&family=Nunito:wght@400;600;700;800', chips: ['#e6f1f6', '#0b5f82', '#8fd0e6', '#10303f'], light: { backdrop: '#cbe1ec', accent: '#0b5f82' }, dark: { backdrop: '#0f2633', accent: '#74d0f1' } },
  forest: { name: 'Forest', fonts: 'Source+Sans+3:wght@400;500;600;700&family=Zilla+Slab:wght@600;700', chips: ['#edf3e7', '#2d6533', '#a9cf9a', '#1c3320'], light: { backdrop: '#d5e3cb', accent: '#2d6533' }, dark: { backdrop: '#16271a', accent: '#93dd92' } },
  sunset: { name: 'Sunset', fonts: 'Outfit:wght@400;500;600;700&family=Righteous', chips: ['#fdefe4', '#a83c17', '#ffb48a', '#4a2030'], light: { backdrop: '#f6d9c4', accent: '#a83c17' }, dark: { backdrop: '#2c1820', accent: '#ffa273' } },
  berry: { name: 'Berry', fonts: 'Baloo+2:wght@600;700&family=Quicksand:wght@500;600;700', chips: ['#fbebf3', '#96215e', '#f2a6cb', '#3a1830'], light: { backdrop: '#f0d3e2', accent: '#96215e' }, dark: { backdrop: '#2b1526', accent: '#ff97c8' } },
  galaxy: { name: 'Galaxy', fonts: 'Exo+2:wght@400;500;600;700&family=Oxanium:wght@600;700', chips: ['#eeebfa', '#4f34a3', '#b9a9f2', '#17132e'], light: { backdrop: '#dad5f0', accent: '#4f34a3' }, dark: { backdrop: '#18143a', accent: '#bba6ff' } },
};
export const lookOf = id => (Object.hasOwn(LOOKS, id || '') ? id : 'classic');

// Same hue as the light version, at a brightness that suits a dark page.
export const shade = (hex, sat, light) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), x = Math.max(r, g, b), d = x - Math.min(r, g, b), h = !d ? 0 : x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return `hsl(${Math.round(h * 60)} ${d ? sat : 4}% ${light}%)`; };

// Colors for one lesson. Lessons that are dark by design (space, globes) stay dark in every theme; `flip` is true when a light one is shown dark.
export function lessonColors(id, dark, look) {
  const own = look.tone === 'dark', d = dark || own, t = LOOKS[lookOf(id)][d ? 'dark' : 'light'] || {}, flip = dark && !own;
  return { dark: d, flip, bg: t.backdrop || (flip ? shade(look.backdrop, 24, 15) : look.backdrop), accent: t.accent || (flip ? shade(look.accent, 82, 74) : look.accent) };
}
