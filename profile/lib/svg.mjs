// Card: a tiny SVG builder that tracks which characters each card uses (for
// font subsetting) and owns the card's animation timeline.

import { readFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import { esc, round } from './util.mjs';

const FONT_DIR = new URL('../../node_modules/@fontsource/jetbrains-mono/files/', import.meta.url);
const fontFiles = new Map();
const subsetCache = new Map();

async function fontData(weight, chars) {
  const key = `${weight}:${chars}`;
  if (subsetCache.has(key)) return subsetCache.get(key);
  if (!fontFiles.has(weight)) {
    fontFiles.set(weight, await readFile(new URL(`jetbrains-mono-latin-${weight}-normal.woff2`, FONT_DIR)));
  }
  const buf = await subsetFont(fontFiles.get(weight), chars, { targetFormat: 'woff2' });
  const b64 = buf.toString('base64');
  subsetCache.set(key, b64);
  return b64;
}

// Layout: every README row is exactly FULL units wide. Cards that share a row
// are drawn on a FULL/n wide canvas with the frame shifted inside it, so the
// gaps between cards are part of the SVGs and the outer edges line up.
export const FULL = 1280;
export const GAP = 16;
// Extra space under each row. GitHub already leaves a few pixels below inline
// images (the text line's descent), so this tops it up to roughly match GAP.
export const ROW_GAP = 7;
/** Frame width of a card that shares a row with n - 1 others. */
export const cellWidth = (n) => (FULL - (n - 1) * GAP) / n;
/** Canvas width and frame offset for the i-th of n cards in a row. */
export const slot = (i, n) => ({ canvasW: FULL / n, offsetX: (i * GAP) / n });

/** JetBrains Mono advance width is 600/1000 em. */
export const textWidth = (str, size) => String(str).length * size * 0.6;

const EASE = 'cubic-bezier(.2,.75,.25,1)';

export class Card {
  /**
   * @param {object} o
   * @param {number} o.w width, @param {number} o.h height
   * @param {object} o.theme from makeTheme
   * @param {number} o.T loop length in seconds (10-14)
   * @param {string} o.title accessible title
   */
  constructor({ w, h, theme, T = 12, title }) {
    Object.assign(this, { w, h, theme, T, title });
    this.parts = [];
    this.defs = [];
    this.css = [];
    this.frameWidth = 1.5;
    this.frameColor = null; // null = theme border
    // Set by render.mjs: canvas size and where the frame sits inside it.
    this.canvasW = w;
    this.offsetX = 0;
    this.padBottom = 0;
    this.chars = { 400: new Set(), 700: new Set() };
    this.keyframes = new Map();
    this.delays = new Set();
    // Every element leaves at the same *local* time, so the clear ripples in
    // the same order as the build. The gap before the next build is T - out - fade.
    this.inDur = 0.45;
    this.outAt = T - 1.9;
    this.outDur = 0.45;
  }

  add(...s) {
    this.parts.push(...s);
    return this;
  }

  /** Records characters for the font subset and returns a <text> element. */
  text(x, y, str, { size = 14, weight = 400, fill = this.theme.text, anchor = 'start', cls = '', attrs = '' } = {}) {
    for (const ch of String(str)) this.chars[weight].add(ch);
    const a = anchor === 'start' ? '' : ` text-anchor="${anchor}"`;
    const c = cls ? ` class="${cls}"` : '';
    const wgt = weight === 700 ? ' font-weight="700"' : '';
    return `<text x="${round(x)}" y="${round(y)}" font-size="${size}"${wgt} fill="${fill}"${a}${c}${attrs ? ` ${attrs}` : ''}>${esc(str)}</text>`;
  }

  /** Delay class, quantised to 20ms so cards share a small set of rules. */
  d(sec) {
    const q = Math.max(0, Math.round(sec * 50));
    this.delays.add(q);
    return `d${q}`;
  }

  pct(t) {
    return `${round(Math.min(100, Math.max(0, (t / this.T) * 100)), 3)}%`;
  }

  /**
   * Registers keyframes from [seconds, css] stops (local time of one loop).
   * Returns the class name that plays them.
   */
  key(name, stops, { ease = EASE, box = true } = {}) {
    if (!this.keyframes.has(name)) {
      const body = stops.map(([t, css]) => `${typeof t === 'string' ? t : this.pct(t)}{${css}}`).join('');
      const boxCss = box ? 'transform-box:fill-box;transform-origin:center;' : '';
      this.keyframes.set(name, `@keyframes ${name}{${body}}.${name}{${boxCss}animation:${name} ${this.T}s ${ease} infinite both}`);
    }
    return name;
  }

  /** Standard build / hold / clear animations. */
  anim(kind) {
    const { inDur: a, outAt: o, outDur: f } = this;
    const hidden = {
      pop: 'opacity:0;transform:scale(.15)',
      fade: 'opacity:0',
      rise: 'opacity:0;transform:translateY(10px)',
      drop: 'opacity:0;transform:translateY(-70px)',
      flip: 'opacity:0;transform:scaleX(0)',
      grow: 'opacity:0;transform:scaleX(0)',
    }[kind];
    const shown = {
      pop: 'opacity:1;transform:scale(1)',
      fade: 'opacity:1',
      rise: 'opacity:1;transform:translateY(0)',
      drop: 'opacity:1;transform:translateY(0)',
      flip: 'opacity:1;transform:scaleX(1)',
      grow: 'opacity:1;transform:scaleX(1)',
    }[kind];
    const over = {
      pop: 'opacity:1;transform:scale(1.18)',
      drop: 'opacity:1;transform:translateY(3px)',
      flip: 'opacity:1;transform:scaleX(-.15)',
    }[kind];
    const stops = [[0, hidden]];
    if (over) stops.push([a * 0.6, over]);
    stops.push([a, shown], [o, shown], [o + f, hidden], ['100%', hidden]);
    const name = `k-${kind}`;
    if (kind === 'grow') {
      this.key(name, stops, { box: false });
      return `${name} grow`;
    }
    return this.key(name, stops);
  }

  sampleBadge(show, { x = this.w - 28, y = 34 } = {}) {
    if (!show) return '';
    const label = 'Sample data';
    const w = textWidth(label, 12) + 20;
    return `<g>${`<rect x="${round(x - w)}" y="${y - 15}" width="${round(w)}" height="22" rx="5" fill="none" stroke="${this.theme.sq[3]}" stroke-dasharray="3 3"/>`}${this.text(x - w / 2, y + 0.5, label, { size: 12, fill: this.theme.accent, anchor: 'middle' })}</g>`;
  }

  /** Small title row: three squares and a file-like name. */
  titleRow(label, { x = 28, y = 34 } = {}) {
    const t = this.theme;
    const sq = [t.sq[2], t.sq[3], t.sq[4]]
      .map((c, i) => `<rect x="${x + i * 14}" y="${y - 10}" width="10" height="10" rx="2" fill="${c}" class="${this.anim('pop')} ${this.d(i * 0.08)}"/>`)
      .join('');
    return sq + this.text(x + 50, y, label, { size: 14, fill: t.muted, cls: `${this.anim('fade')} ${this.d(0.1)}` });
  }

  async render() {
    const t = this.theme;
    const fonts = [];
    for (const w of [400, 700]) {
      const chars = [...this.chars[w]].join('');
      if (!chars) continue;
      const b64 = await fontData(w, chars);
      fonts.push(`@font-face{font-family:'JBM';font-weight:${w};src:url(data:font/woff2;base64,${b64}) format('woff2')}`);
    }
    const delays = [...this.delays].sort((a, b) => a - b).map((q) => `.d${q}{animation-delay:${round(q / 50)}s}`);
    const css = [
      ...fonts,
      `text{font-family:'JBM',ui-monospace,Menlo,monospace;white-space:pre}`,
      '.grow{transform-box:fill-box;transform-origin:left center}',
      ...this.keyframes.values(),
      ...this.css,
      ...delays,
      '@media (prefers-reduced-motion:reduce){*{animation:none!important}}',
    ].join('');
    const W = round(this.canvasW);
    const H = this.h + this.padBottom;
    const fw = this.frameWidth;
    const shifted = this.offsetX !== 0;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">`,
      `<title id="t">${esc(this.title)}</title>`,
      `<style>${css}</style>`,
      shifted ? `<g transform="translate(${round(this.offsetX)} 0)">` : '',
      this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '',
      `<rect x="${fw / 2}" y="${fw / 2}" width="${this.w - fw}" height="${this.h - fw}" rx="16" fill="${t.bg}" stroke="${this.frameColor ?? t.border}" stroke-width="${fw}"/>`,
      ...this.parts,
      shifted ? '</g>' : '',
      '</svg>',
    ].join('\n');
  }
}
