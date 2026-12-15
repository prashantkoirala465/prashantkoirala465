// Builds a full theme (light or dark) from the colours in config.json.

const hex = (h) => {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
};
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

/** Sample `n` colours evenly along a list of colour stops. */
function ramp(stops, n) {
  return Array.from({ length: n }, (_, i) => {
    const p = (i / (n - 1)) * (stops.length - 1);
    const k = Math.min(Math.floor(p), stops.length - 2);
    return mix(stops[k], stops[k + 1], p - k);
  });
}

/** WCAG contrast ratio between two hex colours. */
export function contrast(a, b) {
  const lum = (h) => {
    const [r, g, bl] = hex(h).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export function makeTheme(colors, mode) {
  const c = colors[mode];
  const sq = c.squares; // 5 shades: empty -> full
  // One step past "full", pushed toward the text colour: deepest red in light
  // mode, brightest red in dark mode. Gives the extra contrast the photo needs.
  const beyond = mix(sq[4], c.text, 0.45);
  // Ordered from lowest contrast against the card to highest. In light mode
  // that runs pale -> deep, in dark mode dim -> bright.
  const contrast7 = ramp([sq[1], sq[2], sq[3], sq[4], beyond], 7);
  return {
    mode,
    bg: c.background,
    border: c.border,
    text: c.text,
    muted: c.muted,
    sq,
    beyond,
    contrast7,
    // Language colours: strongest first, "Other" uses the border colour.
    series: [beyond, sq[4], sq[3], sq[2], sq[1]],
    other: c.border,
    // Accent for *text* (hashes, prompts, big numbers): the first square shade
    // from slot 3 up that reaches 4.5:1 against the background.
    accent: [sq[3], sq[4], beyond].find((s) => contrast(s, c.background) >= 4.5) ?? c.text,
    // Stronger version for emphasis (big numbers, "Everything up-to-date").
    accentStrong: [sq[4], beyond].find((s) => contrast(s, c.background) >= 4.5) ?? c.text,
    // Second colour for the one thing on a card that should stand out
    // (HEAD, longest streak, most popular project, donate).
    highlight: c.highlight ?? sq[4],
  };
}
