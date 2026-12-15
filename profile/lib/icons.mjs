// Logos from simple-icons, with simple line icons when a brand isn't there.
import * as si from 'simple-icons';
import { round } from './util.mjs';

// 24x24 line icons (stroke only).
const LINE = {
  code: '<path d="M8 6 2 12l6 6M16 6l6 6-6 6M14 4l-4 16"/>',
  mail: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c3 3 3 16 0 19M12 2.5c-3 3-3 16 0 19"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.6 0l3.5-3.5a4 4 0 0 0-5.6-5.6L12 6.4"/><path d="M14 10a4 4 0 0 0-5.6 0l-3.5 3.5a4 4 0 0 0 5.6 5.6l1.5-1.5"/>',
  person: '<rect x="2.5" y="2.5" width="19" height="19" rx="3"/><path d="M7.5 10.5V17M7.5 7v.01M11.5 17v-6.5M11.5 13.5c0-2 1.3-3 2.8-3s2.7 1 2.7 3V17"/>',
  box: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12h8M12 8v8"/>',
};

// 24x24 solid icons (filled).
const SOLID = {
  heart: '<path d="M12 20.5s-8.5-5-8.5-11A4.75 4.75 0 0 1 12 6.6a4.75 4.75 0 0 1 8.5 2.9c0 6-8.5 11-8.5 11z"/>',
};

const siKey =(slug) => `si${slug.charAt(0).toUpperCase()}${slug.slice(1)}`;

/** Returns { svg, brand } for an icon drawn at (x, y) with the given size. */
export function icon(slug, { x, y, size, color, fallback = 'code' }) {
  const s = round(size / 24, 4);
  const brand = slug ? si[siKey(slug)] : undefined;
  if (brand) {
    return { brand: true, svg: `<path transform="translate(${round(x)} ${round(y)}) scale(${s})" fill="${color}" d="${brand.path}"/>` };
  }
  if (SOLID[slug]) {
    return { brand: false, svg: `<g transform="translate(${round(x)} ${round(y)}) scale(${s})" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round">${SOLID[slug]}</g>` };
  }
  const shape = LINE[slug] ?? LINE[fallback] ?? LINE.code;
  return {
    brand: false,
    svg: `<g transform="translate(${round(x)} ${round(y)}) scale(${s})" fill="none" stroke="${color}" stroke-width="${round(Math.max(1.6, size / 18) / s, 2)}" stroke-linecap="round" stroke-linejoin="round">${shape}</g>`,
  };
}
