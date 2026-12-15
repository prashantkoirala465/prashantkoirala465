// Draws every card in light and dark into profile/cards/ and writes README.md.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as cards from './lib/cards.mjs';
import { loadData } from './lib/data.mjs';
import { makeTheme } from './lib/palette.mjs';
import { photoLevels } from './lib/photo.mjs';
import { readme } from './lib/readme.mjs';
import { ROW_GAP, slot } from './lib/svg.mjs';

const here = (p) => new URL(p, import.meta.url);

export async function plan() {
  const config = JSON.parse(await readFile(here('./config.json'), 'utf8'));
  const data = await loadData(config);
  const photo = await photoLevels(fileURLToPath(here(config.photo.file)), config.photo.crop);
  const ctx = { config, data, photo };
  const s = data.sample ? ' (sample data)' : '';

  // Each row is a list of cards: file name, builder, alt text, optional link.
  // A row is always the full README width; its cards split it equally.
  const rows = [
    [{ file: 'header', build: cards.header, alt: `${config.fullName}: ${config.role}. Based in ${config.location}.` }],
    [{ file: 'about', build: cards.about, alt: `About: ${config.about.map((a) => `${a.message} (${a.date})`).join('. ')}` }],
    [{ file: 'stack', build: cards.stack, alt: `Stack: ${config.stack.map((x) => x.name).join(', ')}` }],
    [
      { file: 'stats', build: cards.stats, alt: `GitHub stats${s}: ${data.totals.commits} commits, ${data.totals.pullRequests} pull requests, ${data.totals.issues} issues, ${data.totals.stars} stars, ${data.totals.repos} repos` },
      { file: 'languages', build: cards.languages, alt: `Languages${s}: ${data.languages.map((l) => `${l.name} ${l.squares}%`).join(', ')}` },
    ],
    config.links.map((l, i) => ({ file: `link-${i + 1}`, build: (c) => cards.link(c, l), alt: `${l.label}: ${l.handle}`, href: l.url })),
  ];
  rows.forEach((row, r) =>
    row.forEach((card, i) => {
      card.width = `${100 / row.length}%`;
      // Each card's slot in its row, plus the gap under every row but the last.
      card.layout = { ...slot(i, row.length), padBottom: r < rows.length - 1 ? ROW_GAP : 0 };
    }),
  );
  return { config, ctx, rows };
}

async function main() {
  const { config, ctx, rows } = await plan();
  const dir = here('./cards/');
  await mkdir(dir, { recursive: true });
  // Start clean so removed cards or links don't leave old files behind.
  for (const f of await readdir(dir)) if (f.endsWith('.svg')) await rm(new URL(f, dir));

  let count = 0;
  for (const mode of ['light', 'dark']) {
    const theme = makeTheme(config.colors, mode);
    for (const card of rows.flat()) {
      const svg = await Object.assign(card.build({ ...ctx, theme }), card.layout).render();
      await writeFile(new URL(`${card.file}-${mode}.svg`, dir), svg);
      count++;
    }
  }
  await writeFile(here('../README.md'), readme(rows));
  console.log(`Rendered ${count} cards into profile/cards/ and wrote README.md${ctx.data.sample ? ' (sample data)' : ''}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
