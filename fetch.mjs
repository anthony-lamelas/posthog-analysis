// Fetch all merged PostHog PRs in the 90-day window with reviews + files, via GraphQL.
// Shards by merged-date windows to beat the 1000-result search cap, splits windows that overflow.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const env = readFileSync('.env', 'utf8');
const TOKEN = (env.match(/^GITHUB_TOKEN=(.*)$/m)?.[1] || '').trim().replace(/['"]/g, '');
if (!TOKEN) { console.error('No GITHUB_TOKEN'); process.exit(1); }

const REPO = 'PostHog/posthog';
const START = '2026-04-12';
const END = '2026-07-11';

const QUERY = `query($q:String!,$after:String){
  search(query:$q, type:ISSUE, first:100, after:$after){
    issueCount
    pageInfo{ hasNextPage endCursor }
    nodes{ ... on PullRequest {
      number title mergedAt additions deletions changedFiles
      author{ login }
      labels(first:10){ nodes{ name } }
      files(first:100){ nodes{ path } }
      reviews(first:40){ nodes{ author{ login } state } }
      comments{ totalCount }
      closingIssuesReferences(first:5){ nodes{ number } }
    }}
  }
}`;

async function gql(variables, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: QUERY, variables }),
      });
      const json = await res.json();
      if (json.errors) {
        const msg = JSON.stringify(json.errors);
        if (/rate limit|timeout|502|abuse/i.test(msg) && i < tries - 1) {
          console.error(`  retry ${i + 1} (${msg.slice(0, 80)})`); await sleep(3000 * (i + 1)); continue;
        }
        throw new Error(msg);
      }
      return json.data.search;
    } catch (e) {
      if (i < tries - 1) { console.error(`  net retry ${i + 1}: ${e.message.slice(0, 80)}`); await sleep(3000 * (i + 1)); }
      else throw e;
    }
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function addDays(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

// Build 5-day windows [a,b] inclusive across START..END
function windows(start, end, step = 5) {
  const out = []; let a = start;
  while (a <= end) { let b = addDays(a, step - 1); if (b > end) b = end; out.push([a, b]); a = addDays(b, 1); }
  return out;
}

async function fetchWindow(a, b, depth = 0) {
  const q = `repo:${REPO} is:pr is:merged merged:${a}..${b}`;
  let after = null, all = [], count = null;
  do {
    const s = await gql({ q, after });
    if (count === null) {
      count = s.issueCount;
      if (count >= 1000 && depth < 4) { // overflow: split window in half by days
        const days = Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
        const mid = addDays(a, Math.max(0, Math.floor(days / 2)));
        console.error(`  window ${a}..${b} has ${count} (>=1000) -> split at ${mid}`);
        const left = await fetchWindow(a, mid, depth + 1);
        const right = await fetchWindow(addDays(mid, 1), b, depth + 1);
        return left.concat(right);
      }
    }
    all.push(...s.nodes.filter((n) => n && n.number));
    after = s.pageInfo.hasNextPage ? s.pageInfo.endCursor : null;
  } while (after);
  console.error(`  ${a}..${b}: ${all.length}/${count} PRs`);
  return all;
}

(async () => {
  mkdirSync('data', { recursive: true });
  const wins = windows(START, END, 5);
  console.error(`Fetching ${wins.length} windows ${START}..${END}`);
  let all = [];
  for (const [a, b] of wins) { const r = await fetchWindow(a, b); all = all.concat(r); }
  // dedup by number
  const seen = new Map(); for (const p of all) seen.set(p.number, p);
  const prs = [...seen.values()];
  writeFileSync('data/raw_prs.json', JSON.stringify(prs));
  console.error(`TOTAL merged PRs fetched: ${prs.length}`);
})();
