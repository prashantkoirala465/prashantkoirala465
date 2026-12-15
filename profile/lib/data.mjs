// Loads fetched GitHub data (or labelled sample data) and derives what the
// cards draw: totals and language shares.

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

const DATA_FILE = new URL('../data/github.json', import.meta.url);

export async function loadData(config) {
  if (existsSync(DATA_FILE)) {
    const raw = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    return { sample: false, ...derive(raw, config) };
  }
  console.log('No profile/data/github.json found: drawing sample data (cards will say "Sample data").');
  return { sample: true, ...derive(sampleData(), config) };
}

function derive(raw, config) {
  return {
    totals: raw.totals,
    languages: languageSquares(raw, config.languages ?? {}),
    repoCount: raw.totals.repos,
  };
}

// ---------------------------------------------------------------- languages

/**
 * Decides how much each language counts toward the 10x10 grid.
 *
 * @param {Array<{name:string, stars:number, languages:Array<{name:string,size:number}>}>} repos
 *        every public, non-fork repo you own, with GitHub's byte count per language
 * @param {Set<string>} exclude  languages listed in config.languages.exclude
 * @returns {Map<string, number>} language name -> weight (any scale; it gets turned into percentages)
 *
 * Raw bytes let one repo with a committed virtualenv or vendored library
 * swamp everything (one repo made Python 91%). Instead each repo gets one
 * vote, split by its own language mix, and bigger repos count a little more
 * on a log scale: a 1 MB repo counts about twice a 1 KB one, not 1000 times.
 */
export function weighLanguages(repos, exclude) {
  const weights = new Map();
  for (const repo of repos) {
    const langs = repo.languages.filter((l) => !exclude.has(l.name) && l.size > 0);
    const total = langs.reduce((s, l) => s + l.size, 0);
    if (!total) continue;
    const vote = Math.log10(total + 10);
    for (const { name, size } of langs) {
      weights.set(name, (weights.get(name) ?? 0) + (size / total) * vote);
    }
  }
  return weights;
}

function languageSquares(raw, { exclude = [], max = 5 }) {
  const ex = new Set(exclude);
  // Older data files only have totals; treat them as a single repo.
  const repos = raw.repos ?? [{ name: '*', stars: 0, languages: raw.languages }];
  const weights = [...weighLanguages(repos, ex)].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
  const total = weights.reduce((s, [, w]) => s + w, 0) || 1;
  const top = weights.slice(0, max);
  const rest = weights.slice(max).reduce((s, [, w]) => s + w, 0);
  const rows = top.map(([name, w]) => ({ name, share: w / total }));
  if (rest > 0) rows.push({ name: 'Other', share: rest / total, other: true });
  // Largest remainder: whole squares that add up to exactly 100.
  const floors = rows.map((r) => Math.floor(r.share * 100));
  let left = 100 - floors.reduce((s, n) => s + n, 0);
  rows
    .map((r, i) => ({ i, rem: r.share * 100 - floors[i] }))
    .sort((a, b) => b.rem - a.rem)
    .forEach(({ i }) => left-- > 0 && floors[i]++);
  return rows.map((r, i) => ({ ...r, squares: floors[i] })).filter((r) => r.squares > 0);
}

// ---------------------------------------------------------------- sample

function sampleData() {
  return {
    totals: { commits: 860, pullRequests: 64, issues: 21, stars: 48, repos: 26, followers: 30 },
    repos: [
      { name: 'a', stars: 0, languages: [{ name: 'TypeScript', size: 420 }, { name: 'CSS', size: 60 }] },
      { name: 'b', stars: 0, languages: [{ name: 'Python', size: 210 }] },
      { name: 'c', stars: 0, languages: [{ name: 'Go', size: 120 }, { name: 'JavaScript', size: 90 }] },
      { name: 'd', stars: 0, languages: [{ name: 'C++', size: 40 }, { name: 'Shell', size: 20 }, { name: 'HTML', size: 40 }] },
    ],
  };
}
