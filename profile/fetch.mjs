// Reads public GitHub data for the username in config.json and saves it to
// profile/data/github.json. Needs GITHUB_TOKEN; without one it exits quietly.

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set, so nothing was fetched. render.mjs will use sample data.');
  process.exit(0);
}

const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
const login = config.username;

async function gql(query, variables) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
      body: JSON.stringify({ query, variables }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && !body.errors) return body.data;
    const msg = body.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    if (attempt >= 3 || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
      throw new Error(`GitHub API error: ${msg}`);
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

// 1. Profile totals and the last-year calendar (what github.com shows).
const { user } = await gql(
  `query($login:String!){ user(login:$login){
    login name createdAt
    followers{ totalCount }
    pullRequests{ totalCount }
    issues{ totalCount }
    contributionsCollection{
      contributionYears
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } }
    }
  } }`,
  { login },
);
if (!user) throw new Error(`No GitHub user called "${login}"`);
const cc = user.contributionsCollection;

// 2. Every year: commits and daily counts (for all-time streaks).
const now = new Date();
let commits = 0;
const dayMap = new Map();
for (const year of cc.contributionYears) {
  const from = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const to = end > now ? now : end;
  const { user: u } = await gql(
    `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
      contributionsCollection(from:$from,to:$to){
        totalCommitContributions
        contributionCalendar{ weeks{ contributionDays{ date contributionCount } } }
      }
    } }`,
    { login, from: from.toISOString(), to: to.toISOString() },
  );
  const c = u.contributionsCollection;
  commits += c.totalCommitContributions;
  for (const w of c.contributionCalendar.weeks) {
    for (const d of w.contributionDays) dayMap.set(d.date, d.contributionCount);
  }
}

// A private profile hides contributions from every token but your own. Stop
// here rather than overwrite good cards with zeros.
const allTime = [...dayMap.values()].reduce((s, n) => s + n, 0);
if (allTime === 0 && cc.contributionCalendar.totalContributions === 0) {
  throw new Error(
    'GitHub returned no contributions at all. If your profile is private, add a personal access token ' +
      'as the PROFILE_TOKEN repository secret so the workflow reads your data as you.',
  );
}

// 3. Owned public repos (not forks): stars and language sizes.
let stars = 0;
let repoCount = 0;
const langs = new Map();
const repos = [];
let cursor = null;
do {
  const { user: u } = await gql(
    `query($login:String!,$cursor:String){ user(login:$login){
      repositories(first:100, after:$cursor, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
        totalCount
        pageInfo{ hasNextPage endCursor }
        nodes{ name stargazerCount languages(first:20, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
      }
    } }`,
    { login, cursor },
  );
  const r = u.repositories;
  repoCount = r.totalCount;
  for (const repo of r.nodes) {
    stars += repo.stargazerCount;
    repos.push({ name: repo.name, stars: repo.stargazerCount, languages: repo.languages.edges.map((e) => ({ name: e.node.name, size: e.size })) });
    for (const e of repo.languages.edges) {
      const prev = langs.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0, repos: 0 };
      prev.size += e.size;
      prev.repos += 1;
      langs.set(e.node.name, prev);
    }
  }
  cursor = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
} while (cursor);

const data = {
  login: user.login,
  fetchedAt: now.toISOString(),
  createdAt: user.createdAt,
  totals: {
    commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: repoCount,
    followers: user.followers.totalCount,
  },
  calendar: {
    total: cc.contributionCalendar.totalContributions,
    days: cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: d.contributionLevel }))),
  },
  allDays: [...dayMap].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
  repos,
};

await mkdir(new URL('./data/', import.meta.url), { recursive: true });
await writeFile(new URL('./data/github.json', import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
console.log(
  `Saved profile/data/github.json: ${data.calendar.total} contributions this year, ${commits} commits, ` +
    `${data.totals.pullRequests} PRs, ${data.totals.issues} issues, ${stars} stars, ${repoCount} repos.`,
);
