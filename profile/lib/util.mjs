import { createHash } from 'node:crypto';

export const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Short git-style hash made from a piece of text. */
export const shortHash = (text) => createHash('sha1').update(String(text)).digest('hex').slice(0, 7);

/** Small deterministic PRNG so renders never change unless the data does. */
export function rng(seedText) {
  let a = parseInt(createHash('sha1').update(String(seedText)).digest('hex').slice(0, 8), 16);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const fmt = (n) => Number(n).toLocaleString('en-US');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (i) => MONTHS[i];

/** "2026-03-04" -> "Mar 4, 2026" (dates are calendar days, so parse as UTC). */
export function fmtDate(iso, { year = true } = {}) {
  const d = new Date(`${iso}T00:00:00Z`);
  const s = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return year ? `${s}, ${d.getUTCFullYear()}` : s;
}

export function fmtRange(a, b) {
  if (!a) return '';
  if (a === b) return fmtDate(a);
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  return `${fmtDate(a, { year: !sameYear })} - ${fmtDate(b)}`;
}

/** Greedy word wrap by character count (the font is monospace). */
export function wrap(text, maxChars, maxLines = Infinity) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length <= maxChars) line = next;
    else {
      if (line) lines.push(line);
      line = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncate(`${kept[maxLines - 1]} ${lines[maxLines]}`, maxChars);
    return kept;
  }
  return lines;
}

export const truncate = (s, n) => (s.length <= n ? s : `${s.slice(0, Math.max(0, n - 1)).trimEnd()}…`);

export const round = (n, p = 2) => Number(n.toFixed(p));
