// Draws every card in light and dark into profile/cards/ and writes README.md.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as cards from './lib/cards.mjs';
import { loadData } from './lib/data.mjs';
import { makeTheme } from './lib/palette.mjs';
import { photoLevels } from './lib/photo.mjs';
import { readme } from './lib/readme.mjs';

const here = (p) => new URL(p, import.meta.url);

export async function plan() {
  const config = JSON.parse(await readFile(here('./config.json'), 'utf8'));
  const data = await loadData(config);
  const photo = await photoLevels(fileURLToPath(here(config.photo.file)), config.photo.crop);
  const ctx = { config, data, photo };
  const s = data.sample ? ' (sample data)' : '';

  // Each entry: file name, builder, alt text, README width, optional link.
  const rows = [
    [{ file: 'header', build: cards.header, alt: `${config.fullName}: ${config.role}. Based in ${config.location}.`, width: '100%' }],
    [{ file: 'about', build: cards.about, alt: `About: ${config.about.map((a) => `${a.message} (${a.date})`).join('. ')}`, width: '100%' }],
    [{ file: 'stack', build: cards.stack, alt: `Stack: ${config.stack.map((x) => x.name).join(', ')}`, width: '100%' }],
    [
      { file: 'stats', build: cards.stats, alt: `GitHub stats${s}: ${data.totals.commits} commits, ${data.totals.pullRequests} pull requests, ${data.totals.issues} issues, ${data.totals.stars} stars, ${data.totals.repos} repos`, width: '49%' },
      { file: 'languages', build: cards.languages, alt: `Languages${s}: ${data.languages.map((l) => `${l.name} ${l.squares}%`).join(', ')}`, width: '49%' },
    ],
    [{ file: 'streak', build: cards.streak, alt: `${data.calendar.total} contributions in the last year${s}; current streak ${data.streaks.current.length} days, longest streak ${data.streaks.longest.length} days`, width: '100%' }],
    [{ file: 'projects', build: cards.projectsHeading, alt: 'Projects', width: '100%' }],
    ...pairs(
      config.projects.map((p, i) => ({
        file: `project-${i + 1}`,
        build: (c) => cards.project(c, p),
        alt: `${p.name}: ${p.description}`,
        width: '49%',
        href: p.url,
      })),
    ),
    config.links.map((l, i) => ({ file: `link-${i + 1}`, build: (c) => cards.link(c, l), alt: `${l.label}: ${l.handle}`, width: '23%', href: l.url })),
    [{ file: 'footer', build: cards.footer, alt: 'git push origin main: Everything up-to-date', width: '100%' }],
  ];
  return { config, ctx, rows };
}

function pairs(list) {
  const out = [];
  for (let i = 0; i < list.length; i += 2) out.push(list.slice(i, i + 2));
  return out;
}

async function main() {
  const { config, ctx, rows } = await plan();
  const dir = here('./cards/');
  await mkdir(dir, { recursive: true });
  // Start clean so removed projects or links don't leave old files behind.
  for (const f of await readdir(dir)) if (f.endsWith('.svg')) await rm(new URL(f, dir));

  let count = 0;
  for (const mode of ['light', 'dark']) {
    const theme = makeTheme(config.colors, mode);
    for (const card of rows.flat()) {
      const svg = await card.build({ ...ctx, theme }).render();
      await writeFile(new URL(`${card.file}-${mode}.svg`, dir), svg);
      count++;
    }
  }
  await writeFile(here('../README.md'), readme(rows));
  console.log(`Rendered ${count} cards into profile/cards/ and wrote README.md${ctx.data.sample ? ' (sample data)' : ''}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
