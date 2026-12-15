// Loads fetched GitHub data (or labelled sample data) and derives what the
// cards draw: the year calendar, streaks and language shares.

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { rng } from './util.mjs';

const DATA_FILE = new URL('../data/github.json', import.meta.url);
const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

export async function loadData(config) {
  if (existsSync(DATA_FILE)) {
    const raw = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    return { sample: false, ...derive(raw, config) };
  }
  console.log('No profile/data/github.json found: drawing sample data (cards will say "Sample data").');
  return { sample: true, ...derive(sampleData(config), config) };
}

function derive(raw, config) {
  return {
    totals: raw.totals,
    calendar: buildCalendar(raw.calendar),
    streaks: computeStreaks(mergeDays(raw.allDays, raw.calendar.days)),
    languages: languageSquares(raw, config.languages ?? {}),
    repoCount: raw.totals.repos,
  };
}

// ---------------------------------------------------------------- calendar

function buildCalendar({ total, days }) {
  const first = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const hasLevels = days.some((d) => d.level);
  const quart = hasLevels ? null : quartiles(days.map((d) => d.count).filter((c) => c > 0));
  const cells = days.map((d, i) => {
    const idx = i + first;
    const level = hasLevels ? LEVELS[d.level] ?? 0 : levelFor(d.count, quart);
    return { ...d, col: Math.floor(idx / 7), row: idx % 7, level };
  });
  return { total, cells, cols: cells.at(-1).col + 1, from: days[0].date, to: days.at(-1).date };
}

function quartiles(counts) {
  const s = [...counts].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 1;
  return [q(0.25), q(0.5), q(0.75)];
}
const levelFor = (c, [a, b, d]) => (c <= 0 ? 0 : c <= a ? 1 : c <= b ? 2 : c <= d ? 3 : 4);

// ---------------------------------------------------------------- streaks

function mergeDays(allDays = [], recent = []) {
  const m = new Map(allDays.map((d) => [d.date, d.count]));
  for (const d of recent) m.set(d.date, d.count);
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
}

export function computeStreaks(days) {
  let longest = { length: 0, start: null, end: null };
  let run = { length: 0, start: null };
  for (const d of days) {
    if (d.count > 0) {
      run = run.length ? { length: run.length + 1, start: run.start } : { length: 1, start: d.date };
      // >= so a tie goes to the most recent streak.
      if (run.length >= longest.length) longest = { length: run.length, start: run.start, end: d.date };
    } else run = { length: 0, start: null };
  }
  // Current streak: today doesn't break it if you haven't contributed yet.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let current = { length: 0, start: null, end: null };
  if (i >= 0 && days[i].count > 0) {
    const end = days[i].date;
    let n = 0;
    while (i >= 0 && days[i].count > 0) {
      n++;
      i--;
    }
    current = { length: n, start: days[i + 1].date, end };
  }
  return { longest, current };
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

function sampleData(config) {
  const rand = rng(`sample:${config.username}`);
  const today = new Date();
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const days = [];
  let mood = 0.5;
  for (let i = 364; i >= 0; i--) {
    mood = Math.min(1, Math.max(0, mood + (rand() - 0.5) * 0.35));
    const active = rand() < 0.25 + mood * 0.6;
    const count = active ? 1 + Math.floor(rand() * rand() * 14) : 0;
    days.push({ date: new Date(end - i * 864e5).toISOString().slice(0, 10), count });
  }
  return {
    totals: { commits: 860, pullRequests: 64, issues: 21, stars: 48, repos: 26, followers: 30 },
    calendar: { total: days.reduce((s, d) => s + d.count, 0), days },
    allDays: days,
    repos: [
      { name: 'a', stars: 0, languages: [{ name: 'TypeScript', size: 420 }, { name: 'CSS', size: 60 }] },
      { name: 'b', stars: 0, languages: [{ name: 'Python', size: 210 }] },
      { name: 'c', stars: 0, languages: [{ name: 'Go', size: 120 }, { name: 'JavaScript', size: 90 }] },
      { name: 'd', stars: 0, languages: [{ name: 'C++', size: 40 }, { name: 'Shell', size: 20 }, { name: 'HTML', size: 40 }] },
    ],
  };
}
