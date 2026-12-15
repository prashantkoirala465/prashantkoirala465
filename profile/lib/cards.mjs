// Every card. Each builder takes { config, data, theme, photo } and returns a Card.
// Rule of thumb: animation classes go on elements without a transform
// attribute (CSS transforms would replace it), so icons get a wrapping <g>.

import { Card, textWidth } from './svg.mjs';
import { pixelWord } from './font5x7.mjs';
import { icon } from './icons.mjs';
import { GRID } from './photo.mjs';
import { fmt, rng, round, shortHash, truncate, wrap } from './util.mjs';

const r = (x, y, w, h, rx, fill, cls = '', extra = '') =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${rx}"${fill ? ` fill="${fill}"` : ''}${cls ? ` class="${cls}"` : ''}${extra ? ` ${extra}` : ''}/>`;

/** A pattern of empty squares: one <rect> instead of hundreds. */
function emptyGrid(c, id, x, y, cols, rows, pitch, size, rx) {
  c.defs.push(
    `<pattern id="${id}" x="${x}" y="${y}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse">${r(0, 0, size, size, rx, c.theme.sq[0])}</pattern>`,
  );
  return r(x, y, cols * pitch - (pitch - size), rows * pitch - (pitch - size), 0, `url(#${id})`);
}

// ------------------------------------------------------------------ 1 header

export function header({ config, theme: t, photo }) {
  const c = new Card({ w: 1280, h: 420, theme: t, T: 13, title: `${config.fullName}: ${config.role}. ${config.location}.` });
  const rand = rng(`header:${config.username}`);
  const pop = c.anim('pop');

  // Photo: 40x40 squares, 7 shades. Light mode maps dark pixels to the deepest
  // red; dark mode maps light pixels to the brightest red. Both read as a face.
  const P = 8.5;
  const S = 7;
  const ox = 40;
  const oy = 40;
  c.add(emptyGrid(c, 'pg', ox, oy, GRID, GRID, P, S, 1.6));
  t.contrast7.forEach((col, i) => c.css.push(`.p${i}{fill:${col}}`));
  const cells = [];
  photo.forEach((v, i) => {
    if (v < 0) return;
    const x = i % GRID;
    const y = (i / GRID) | 0;
    const shade = t.mode === 'light' ? 6 - v : v;
    const delay = ((x + y) / (2 * GRID - 2)) * 1.8 + rand() * 0.12;
    cells.push(r(ox + x * P, oy + y * P, S, S, 1.6, '', `p${shade} ${pop} ${c.d(delay)}`));
  });
  c.add(`<g>${cells.join('')}</g>`);

  // Name grid: starts as a random contribution graph, then the name lights up.
  const COLS = 53;
  const ROWS = 9;
  const GP = 15;
  const GS = 12;
  const gx = 1280 - 40 - COLS * GP + (GP - GS);
  const gy = 104;
  const word = pixelWord(String(config.name).slice(0, 8));
  const offset = Math.floor((COLS - word.width) / 2);
  const lit = new Set(word.cells.map(({ col, row }) => `${col + offset},${row + 1}`));
  c.add(emptyGrid(c, 'ng', gx, gy, COLS, ROWS, GP, GS, 2.5));

  const noise = c.key('k-noise', [
    [0, 'opacity:0;transform:scale(.3)'],
    [0.3, 'opacity:1;transform:scale(1)'],
    [1.1, 'opacity:1;transform:scale(1)'],
    [1.5, 'opacity:0;transform:scale(.7)'],
    ['100%', 'opacity:0;transform:scale(.7)'],
  ]);
  c.css.push('.k-noise{opacity:0}');
  const noiseCells = [];
  const nameCells = [];
  const clipCells = [];
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS; row++) {
      const x = gx + col * GP;
      const y = gy + row * GP;
      const wave = col * 0.035 + row * 0.012;
      const q = rand();
      const level = q < 0.42 ? 0 : q < 0.68 ? 1 : q < 0.84 ? 2 : q < 0.95 ? 3 : 4;
      if (level > 0) noiseCells.push(r(x, y, GS, GS, 2.5, t.sq[level], `${noise} ${c.d(wave)}`));
      if (lit.has(`${col},${row}`)) {
        nameCells.push(r(x, y, GS, GS, 2.5, t.sq[4], `${pop} ${c.d(1.1 + wave)}`));
        clipCells.push(r(x, y, GS, GS, 2.5));
      }
    }
  }
  c.add(`<g>${noiseCells.join('')}</g>`, `<g>${nameCells.join('')}</g>`);

  // A soft light sweeps across the lit squares (twice per loop).
  c.defs.push(
    `<clipPath id="nc">${clipCells.join('')}</clipPath>`,
    `<linearGradient id="sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${t.mode === 'dark' ? 0.6 : 0.5}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
  );
  const sweep = c.key(
    'k-sweep',
    [
      [0, 'transform:translateX(0)'],
      [4.2, 'transform:translateX(0)'],
      [5.6, 'transform:translateX(1060px)'],
      [5.62, 'transform:translateX(0)'],
      [8.0, 'transform:translateX(0)'],
      [9.4, 'transform:translateX(1060px)'],
      ['100%', 'transform:translateX(1060px)'],
    ],
    { ease: 'ease-in-out', box: false },
  );
  c.add(`<g clip-path="url(#nc)">${r(gx - 240, gy, 200, ROWS * GP, 0, 'url(#sh)', sweep)}</g>`);

  // Text.
  const rise = c.anim('rise');
  const prompt = `${config.username} `;
  c.add(
    c.text(gx, 74, prompt, { size: 16, fill: t.accent, cls: `${c.anim('fade')} ${c.d(0.1)}` }),
    c.text(gx + textWidth(prompt, 16), 74, '~ $ whoami', { size: 16, fill: t.muted, cls: `${c.anim('fade')} ${c.d(0.2)}` }),
  );
  let y = gy + ROWS * GP + 54;
  wrap(config.role, Math.floor((COLS * GP) / (24 * 0.6)), 2).forEach((line, i) => {
    c.add(c.text(gx, y, line, { size: 24, weight: 700, cls: `${rise} ${c.d(3.0 + i * 0.12)}` }));
    y += 34;
  });
  y += 8;
  c.add(
    `<g class="${pop} ${c.d(3.3)}">${r(gx, y - 13, 12, 12, 2.5, t.sq[4])}</g>`,
    c.text(gx + 22, y, config.location, { size: 18, fill: t.muted, cls: `${rise} ${c.d(3.35)}` }),
    c.text(gx + 22 + textWidth(`${config.location}   `, 18), y, `github.com/${config.username}`, {
      size: 18,
      fill: t.muted,
      cls: `${rise} ${c.d(3.5)}`,
    }),
  );
  return c;
}

// ------------------------------------------------------------------ 2 about

export function about({ config, theme: t }) {
  const items = config.about;
  const ROW = 56;
  const top = 128;
  const h = top + (items.length - 1) * ROW + 52;
  const c = new Card({ w: 1280, h, theme: t, T: 12, title: `About: ${items.map((i) => `${i.message} (${i.date})`).join('; ')}` });
  c.add(c.titleRow('about.log'));
  c.add(
    c.text(28, 80, '$', { size: 16, fill: t.accent, cls: `${c.anim('fade')} ${c.d(0.15)}` }),
    c.text(28 + textWidth('$ ', 16), 80, 'git log --graph --oneline', { size: 16, fill: t.muted, cls: `${c.anim('fade')} ${c.d(0.2)}` }),
  );

  const gx = 44;
  const step = 0.5;
  const start = 0.45;
  if (items.length > 1) {
    const end = top + (items.length - 1) * ROW;
    const draw = c.key(
      'k-draw',
      [
        [0, 'stroke-dashoffset:1;opacity:1'],
        [start, 'stroke-dashoffset:1;opacity:1'],
        [start + (items.length - 1) * step, 'stroke-dashoffset:0;opacity:1'],
        [c.outAt, 'stroke-dashoffset:0;opacity:1'],
        [c.outAt + c.outDur, 'stroke-dashoffset:0;opacity:0'],
        ['100%', 'stroke-dashoffset:1;opacity:0'],
      ],
      { ease: 'linear', box: false },
    );
    c.add(`<path d="M${gx} ${top} V${end}" pathLength="1" stroke-dasharray="1" stroke="${t.sq[2]}" stroke-width="3" stroke-linecap="square" fill="none" class="${draw}"/>`);
  }

  const pop = c.anim('pop');
  const rise = c.anim('rise');
  const msgX = 82;
  items.forEach((it, i) => {
    const y = top + i * ROW;
    const d = start + i * step;
    const head = i === 0;
    c.add(`<g class="${pop} ${c.d(d)}">${r(gx - 8, y - 8, 16, 16, 3, head ? t.highlight : t.sq[3])}${head ? r(gx - 12, y - 12, 24, 24, 5, 'none', '', `stroke="${t.highlight}" stroke-width="1.5"`) : ''}</g>`);
    const hash = shortHash(it.message);
    const deco = head ? '(HEAD -> main) ' : '';
    const dateW = textWidth(it.date, 15);
    const room = Math.floor((1280 - 40 - dateW - 30 - msgX - textWidth(`${hash} ${deco}`, 17)) / (17 * 0.6));
    const parts = [c.text(msgX, y + 6, hash, { size: 17, fill: t.accent })];
    let x = msgX + textWidth(`${hash} `, 17);
    if (head) {
      parts.push(c.text(x, y + 6, '(HEAD -> main)', { size: 17, weight: 700, fill: t.highlight }));
      x += textWidth(deco, 17);
    }
    parts.push(c.text(x, y + 6, truncate(it.message, room), { size: 17 }));
    parts.push(c.text(1280 - 40, y + 6, it.date, { size: 15, fill: t.muted, anchor: 'end' }));
    c.add(`<g class="${rise} ${c.d(d + 0.1)}">${parts.join('')}</g>`);
  });
  return c;
}

// ------------------------------------------------------------------ 3 stack

export function stack({ config, theme: t }) {
  const items = config.stack.slice(0, 16);
  const PER = 8;
  const PITCH = 150;
  const TW = 136;
  const TH = 118;
  const rows = Math.ceil(items.length / PER);
  const top = 62;
  const c = new Card({ w: 1280, h: top + rows * (TH + 16) + 26, theme: t, T: 12, title: `Stack: ${items.map((i) => i.name).join(', ')}` });
  c.add(c.titleRow('stack'));
  const flip = c.anim('flip');
  items.forEach((it, i) => {
    const col = i % PER;
    const row = Math.floor(i / PER);
    const x = 40 + col * PITCH;
    const y = top + row * (TH + 16);
    const logo = icon(it.icon, { x: x + TW / 2 - 21, y: y + 20, size: 42, color: t.sq[4], fallback: it.fallback });
    c.add(
      `<g class="${flip} ${c.d(0.25 + i * 0.12)}">${r(x, y, TW, TH, 12, t.sq[0])}${logo.svg}${c.text(x + TW / 2, y + 96, truncate(it.name, 14), {
        size: 14,
        anchor: 'middle',
      })}</g>`,
    );
  });
  return c;
}

// ------------------------------------------------------------------ 4 stats

export function stats({ data, theme: t }) {
  const v = data.totals;
  const towers = [
    ['commits', v.commits],
    ['PRs', v.pullRequests],
    ['issues', v.issues],
    ['stars', v.stars],
    ['repos', v.repos],
  ];
  const c = new Card({
    w: 630,
    h: 400,
    theme: t,
    T: 12,
    title: `GitHub stats${data.sample ? ' (sample data)' : ''}: ${towers.map(([l, n]) => `${fmt(n)} ${l}`).join(', ')}`,
  });
  c.add(c.titleRow('stats'), c.sampleBadge(data.sample));

  // Log scale relative to the biggest number, so 11 issues still gets a tower
  // next to 1,000+ commits.
  const MAXR = 10;
  const SQ = 16;
  const GAP = 4;
  const maxLog = Math.log10(Math.max(...towers.map(([, n]) => n)) + 1) || 1;
  const rowsFor = (n) => (n <= 0 ? 0 : Math.max(1, Math.round((MAXR * Math.log10(n + 1)) / maxLog)));
  const base = 322;
  const span = 550 / towers.length;
  const drop = c.anim('drop');
  const pop = c.anim('pop');
  towers.forEach(([label, n], ti) => {
    const cx = 40 + span * ti + span / 2;
    const x0 = cx - (3 * SQ + 2 * GAP) / 2;
    const rows = rowsFor(n);
    const t0 = 0.3 + ti * 0.28;
    if (rows === 0) c.add(r(x0, base - SQ, 3 * SQ + 2 * GAP, SQ, 3, t.sq[0]));
    for (let k = 0; k < rows; k++) {
      const shade = t.sq[1 + Math.min(3, Math.floor((k / Math.max(1, MAXR - 1)) * 4))];
      const y = base - (k + 1) * SQ - k * GAP;
      const blocks = [0, 1, 2].map((j) => r(x0 + j * (SQ + GAP), y, SQ, SQ, 3, shade)).join('');
      c.add(`<g class="${drop} ${c.d(t0 + k * 0.07)}">${blocks}</g>`);
    }
    const topY = base - Math.max(1, rows) * (SQ + GAP) - 12;
    c.add(
      c.text(cx, topY, fmt(n), { size: 20, weight: 700, anchor: 'middle', cls: `${pop} ${c.d(t0 + rows * 0.07 + 0.1)}` }),
      c.text(cx, base + 28, label, { size: 14, fill: t.muted, anchor: 'middle', cls: `${c.anim('fade')} ${c.d(t0)}` }),
    );
  });
  c.add(c.text(630 - 28, 400 - 22, 'all time · log scale', { size: 12, fill: t.muted, anchor: 'end' }));
  return c;
}

// ------------------------------------------------------------------ 5 languages

export function languages({ data, theme: t }) {
  const langs = data.languages;
  const c = new Card({
    w: 630,
    h: 400,
    theme: t,
    T: 13,
    title: `Languages${data.sample ? ' (sample data)' : ''}: ${langs.map((l) => `${l.name} ${l.squares}%`).join(', ')}`,
  });
  c.add(c.titleRow('languages'), c.sampleBadge(data.sample));
  const color = (l, i) => (l.other ? t.other : t.series[i % t.series.length]);
  const P = 26;
  const S = 22;
  const gx = 40;
  const gy = 70;
  c.add(emptyGrid(c, 'lg', gx, gy, 10, 10, P, S, 3.5));
  const pop = c.anim('pop');
  let k = 0;
  langs.forEach((l, li) => {
    for (let s = 0; s < l.squares; s++, k++) {
      c.add(r(gx + (k % 10) * P, gy + Math.floor(k / 10) * P, S, S, 3.5, color(l, li), `${pop} ${c.d(0.3 + k * 0.028)}`));
    }
  });
  const lx = 352;
  const rise = c.anim('rise');
  langs.forEach((l, i) => {
    const y = gy + 22 + i * 38;
    c.add(
      `<g class="${rise} ${c.d(0.4 + i * 0.15)}">${r(lx, y - 13, 14, 14, 3, color(l, i))}${c.text(lx + 26, y, truncate(l.name, 16), { size: 16 })}${c.text(
        630 - 40,
        y,
        `${l.squares}%`,
        { size: 16, weight: 700, anchor: 'end' },
      )}</g>`,
    );
  });
  c.add(c.text(630 - 28, 400 - 22, `1 square = 1% · ${data.repoCount} public repos`, { size: 12, fill: t.muted, anchor: 'end' }));
  return c;
}

// ------------------------------------------------------------------ 6 projects

export function project({ theme: t }, p) {
  const c = new Card({ w: 630, h: 210, theme: t, T: 12, title: `${p.name}: ${p.description} (${p.language}; ${p.tags.join(', ')})` });
  const pop = c.anim('pop');
  const rise = c.anim('rise');
  // 2x2 squares as the repo icon.
  [t.sq[2], t.sq[3], t.sq[3], t.sq[4]].forEach((col, i) => c.add(r(28 + (i % 2) * 11, 30 + Math.floor(i / 2) * 11, 9, 9, 2, col, `${pop} ${c.d(i * 0.08)}`)));
  c.add(c.text(64, 48, truncate(p.name, 30), { size: 22, weight: 700, cls: `${rise} ${c.d(0.2)}` }));
  wrap(p.description, Math.floor((630 - 56) / (15 * 0.6)), 3).forEach((line, i) =>
    c.add(c.text(28, 90 + i * 23, line, { size: 15, fill: t.muted, cls: `${c.anim('fade')} ${c.d(0.4 + i * 0.1)}` })),
  );
  const y = 178;
  c.add(`<g class="${pop} ${c.d(0.8)}">${r(28, y - 12, 13, 13, 3, t.sq[4])}</g>`, c.text(50, y, p.language, { size: 14, cls: `${c.anim('fade')} ${c.d(0.85)}` }));
  let x = 50 + textWidth(p.language, 14) + 22;
  p.tags.slice(0, 3).forEach((tag, i) => {
    const w = textWidth(tag, 12) + 20;
    if (x + w > 630 - 28) return;
    c.add(`<g class="${pop} ${c.d(1.0 + i * 0.12)}">${r(x, y - 17, w, 24, 6, t.sq[0], '', `stroke="${t.border}"`)}${c.text(x + w / 2, y, tag, { size: 12, fill: t.text, anchor: 'middle' })}</g>`);
    x += w + 8;
  });
  return c;
}

// ------------------------------------------------------------------ 7 links

export function link({ theme: t }, l) {
  const c = new Card({ w: 300, h: 80, theme: t, T: 10, title: `${l.label}: ${l.handle}` });
  if (l.highlight) {
    c.frameColor = t.highlight;
    c.frameWidth = 2.5;
  }
  const logo = icon(l.icon, { x: 24, y: 25, size: 30, color: l.highlight ? t.highlight : t.sq[4], fallback: l.fallback });
  c.add(`<g class="${c.anim('pop')} ${c.d(0.1)}">${r(16, 17, 46, 46, 9, t.sq[0])}</g>`, `<g class="${c.anim('pop')} ${c.d(0.25)}">${logo.svg}</g>`);
  c.add(c.text(76, 38, l.label, { size: 18, weight: 700, cls: `${c.anim('rise')} ${c.d(0.35)}` }));
  c.add(c.text(76, 59, truncate(l.handle, 29), { size: 12, fill: t.muted, cls: `${c.anim('fade')} ${c.d(0.5)}` }));
  return c;
}
