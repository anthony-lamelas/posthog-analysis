// Score PostHog engineers from raw_prs.json into an explainable 5-pillar impact model.
import { readFileSync, writeFileSync } from 'node:fs';

const prs = JSON.parse(readFileSync('data/raw_prs.json', 'utf8'));
const WEIGHTS = { CI: 0.29, AO: 0.29, RI: 0.24, TD: 0.18 };

// ---------- bot filter ----------
const BOT = /(\[bot\]|-bot$|^bot-|dependabot|github-actions|sourcery|renovate|snyk|codecov|coderabbit|greptile|imgbot|pre-commit-ci|sweep-ai|gitguardian|scheduled-actions|-app$)/i;
const BOT_LOGINS = new Set(['posthog', 'posthog-bot', 'scheduled-actions-posthog', 'mendral-app', 'posthog-contributions', 'sentry-io']);
const isBot = (login) => !login || BOT.test(login) || BOT_LOGINS.has(login);

// ---------- criticality: structural tier x emergent scrutiny ----------
const TIER3 = ['posthog/hogql', 'posthog/clickhouse', 'posthog/api', 'posthog/models', 'rust/', 'rust', 'ee/', 'ee', 'posthog/temporal', 'posthog/warehouse'];
const TIER3_AREAS = { 'posthog/hogql': 'HogQL / query engine', 'posthog/clickhouse': 'ClickHouse', 'posthog/api': 'API', 'posthog/models': 'Data models', 'rust': 'Rust services (flags/capture)', 'ee': 'Enterprise (ee)' };
function fileTier(p) {
  const l = p.toLowerCase();
  // tier1 peripheral
  if (l.startsWith('docs/') || l.endsWith('.md') || l.includes('/test') || l.includes('test_') || l.includes('.test.') || l.includes('.spec.') ||
      l.includes('__snapshots__') || l.includes('.stories.') || l.includes('/migrations/') || l.endsWith('.lock') ||
      l.startsWith('.github/') || l.endsWith('.snap') || l.includes('/fixtures/')) return 0.3;
  // tier3 core
  for (const pre of TIER3) if (l === pre || l.startsWith(pre.endsWith('/') ? pre : pre + '/')) return 3.0;
  // tier2 product
  if (l.startsWith('products/') || l.startsWith('frontend/src') || l.startsWith('posthog/') || l.startsWith('services/') || l.startsWith('nodejs/') || l.startsWith('common/') || l.startsWith('packages/')) return 1.5;
  return 1.0;
}
function tier3Area(p) {
  const l = p.toLowerCase();
  for (const key of Object.keys(TIER3_AREAS)) if (l === key || l.startsWith(key + '/')) return TIER3_AREAS[key];
  return null;
}
function topArea(p) { const s = p.split('/'); return s.length > 1 ? (['posthog', 'products', 'frontend', 'ee'].includes(s[0]) ? s.slice(0, 2).join('/') : s[0]) : s[0]; }

// ---------- per-PR derived signals ----------
function prDerived(pr) {
  const files = (pr.files?.nodes || []).map((f) => f.path).filter(Boolean);
  const tiers = files.map(fileTier);
  const structural = tiers.length ? 0.6 * Math.max(...tiers) + 0.4 * (tiers.reduce((a, b) => a + b, 0) / tiers.length) : 1.0;
  const reviews = (pr.reviews?.nodes || []).filter((r) => r.author?.login && !isBot(r.author.login) && r.author.login !== pr.author?.login);
  const distinctReviewers = new Set(reviews.map((r) => r.author.login)).size;
  const changesReq = reviews.filter((r) => r.state === 'CHANGES_REQUESTED').length;
  const areas = new Set(files.map(topArea));
  const blast = areas.size;
  const scrutiny = 1 + 0.5 * Math.log2(1 + distinctReviewers) + 0.25 * Math.log2(1 + blast);
  const criticality = structural * scrutiny;
  const size = Math.log10(1 + (pr.additions || 0) + (pr.deletions || 0));
  const t3 = files.map(tier3Area).filter(Boolean);
  return { files, structural, distinctReviewers, changesReq, blast, scrutiny, criticality, size, reviews, t3areas: [...new Set(t3)] };
}

// ---------- accumulate per engineer ----------
const E = new Map();
function eng(login) { if (!E.has(login)) E.set(login, { login, authored: 0, reviewsGiven: 0, ci: 0, autonomySig: 0, autonomyClean: 0, ownership: {}, riCrit: 0, reviewedAuthors: new Set(), reviewedCritPRs: 0, maintCount: 0, maintRaw: 0, netRemoved: 0, ex: { ci: [], ri: [], td: [] } }); return E.get(login); }

// area totals for ownership
const areaPRs = {}; // area -> {total, byEng:{login:count}}
const critMedianArr = [];

const derivedById = new Map();
for (const pr of prs) { derivedById.set(pr.number, prDerived(pr)); critMedianArr.push(derivedById.get(pr.number).criticality); }
critMedianArr.sort((a, b) => a - b); const CRIT_MED = critMedianArr[Math.floor(critMedianArr.length / 2)] || 1;

for (const pr of prs) {
  const d = derivedById.get(pr.number);
  const author = pr.author?.login;
  const url = `https://github.com/PostHog/posthog/pull/${pr.number}`;
  // --- authored pillars ---
  if (author && !isBot(author)) {
    const e = eng(author); e.authored++;
    // Code importance
    const ciContrib = d.criticality * d.size; e.ci += ciContrib;
    e.ex.ci.push({ n: pr.number, url, title: pr.title, crit: +d.criticality.toFixed(2), areas: d.t3areas, add: pr.additions, del: pr.deletions });
    // Autonomy: significant PRs (criticality above median) clean-merged
    if (d.criticality >= CRIT_MED) { e.autonomySig++; if (d.changesReq <= 1) e.autonomyClean++; }
    // Ownership over tier3 areas
    for (const area of d.t3areas) { (areaPRs[area] ||= { total: 0, byEng: {} }); areaPRs[area].total++; areaPRs[area].byEng[author] = (areaPRs[area].byEng[author] || 0) + 1; }
    // Tech debt / maintenance
    const label = (pr.labels?.nodes || []).map((x) => x.name.toLowerCase()).join(' ');
    const tt = (pr.title + ' ' + label).toLowerCase();
    const isMaint = /refactor|chore|cleanup|clean up|deprecat|dead code|tech debt|tech-debt|remove unused|delete unused|simplif|migrate off|drop support/.test(tt);
    const net = (pr.deletions || 0) - (pr.additions || 0);
    if (isMaint) { e.maintCount++; e.maintRaw += d.criticality * d.size; if (net > 0) e.netRemoved += net; e.ex.td.push({ n: pr.number, url, title: pr.title, net }); }
  }
  // --- review pillar ---
  const counted = new Set();
  for (const r of d.reviews) {
    const rv = r.author.login; if (counted.has(rv)) continue; counted.add(rv);
    const e = eng(rv); e.reviewsGiven++; e.riCrit += d.criticality; if (author && author !== rv) e.reviewedAuthors.add(author); if (d.criticality >= CRIT_MED) e.reviewedCritPRs++;
    if (e.ex.ri.length < 30) e.ex.ri.push({ n: pr.number, url, title: pr.title, crit: +d.criticality.toFixed(2), author });
  }
}

// ownership raw per engineer
for (const [area, info] of Object.entries(areaPRs)) {
  for (const [login, c] of Object.entries(info.byEng)) { const share = c / info.total; eng(login).ownership[area] = { share, count: c, total: info.total, primary: false }; }
  const top = Object.entries(info.byEng).sort((a, b) => b[1] - a[1])[0]; if (top) eng(top[0]).ownership[area].primary = true;
}

// ---------- build raw metric vectors ----------
const humans = [...E.values()].filter((e) => !isBot(e.login) && (e.authored >= 3 || e.reviewsGiven >= 10));
function ownershipRaw(e) { let s = 0; for (const [area, o] of Object.entries(e.ownership)) s += o.share * Math.log10(1 + o.total) * (o.primary ? 1.4 : 1); return s; }
function autonomyRaw(e) { const cleanFrac = e.autonomySig ? e.autonomyClean / e.autonomySig : 0; return cleanFrac * Math.log10(1 + e.autonomySig) * 4; }
for (const e of humans) {
  e.raw = {
    CI: e.ci,
    OWN: ownershipRaw(e),
    AUTO: autonomyRaw(e),
    RI: e.riCrit * (1 + 0.15 * Math.log2(1 + e.reviewedAuthors.size)),
    TD: e.maintRaw + 0.002 * e.netRemoved,
  };
}

// ---------- percentile normalize ----------
function pctRank(vals) { const sorted = [...vals].map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const out = new Array(vals.length); const n = vals.length; for (let k = 0; k < n; k++) { const [, i] = sorted[k]; out[i] = n === 1 ? 100 : (k / (n - 1)) * 100; } return out; }
function rankOf(vals) { const sorted = [...vals].sort((a, b) => b - a); return vals.map((v) => sorted.indexOf(v) + 1); }
const keys = ['CI', 'OWN', 'AUTO', 'RI', 'TD'];
const pct = {}, rnk = {};
for (const k of keys) { pct[k] = pctRank(humans.map((e) => e.raw[k])); rnk[k] = rankOf(humans.map((e) => e.raw[k])); }
humans.forEach((e, i) => {
  const CI = pct.CI[i];
  const AO = 0.5 * pct.OWN[i] + 0.5 * pct.AUTO[i];
  const RI = pct.RI[i];
  const TD = pct.TD[i];
  e.pillars = { CI, AO, RI, TD };
  e.subPct = { OWN: +pct.OWN[i].toFixed(1), AUTO: +pct.AUTO[i].toFixed(1) };
  e.rank = { CI: rnk.CI[i], OWN: rnk.OWN[i], AUTO: rnk.AUTO[i], RI: rnk.RI[i], TD: rnk.TD[i] };
  e.score = WEIGHTS.CI * CI + WEIGHTS.AO * AO + WEIGHTS.RI * RI + WEIGHTS.TD * TD;
});

humans.sort((a, b) => b.score - a.score);

// ---------- emit ----------
function ownedAreas(e) { return Object.entries(e.ownership).filter(([, o]) => o.primary).map(([a, o]) => ({ area: a, share: +(o.share * 100).toFixed(0), count: o.count })); }
const top = humans.slice(0, 12).map((e) => {
  // round pillar percentiles first, then derive contributions FROM those rounded values —
  // so every displayed multiplication (weight × pillar) hand-verifies exactly, with no double-rounding drift.
  const pillars = Object.fromEntries(Object.entries(e.pillars).map(([k, v]) => [k, +v.toFixed(1)]));
  const contributions = Object.fromEntries(Object.entries(WEIGHTS).map(([k, w]) => [k, +(w * pillars[k]).toFixed(1)]));
  const score = +Object.values(contributions).reduce((a, b) => a + b, 0).toFixed(1);
  return {
  login: e.login,
  score,
  pillars,
  subPct: e.subPct,
  rank: e.rank,
  totalEngineers: humans.length,
  contributions,
  stats: {
    authored: e.authored, reviewsGiven: e.reviewsGiven,
    ciWeighted: +e.ci.toFixed(0),
    tier3PRs: e.ex.ci.filter((x) => x.areas.length).length,
    autonomySig: e.autonomySig, autonomyCleanPct: e.autonomySig ? Math.round(100 * e.autonomyClean / e.autonomySig) : null,
    ownedAreas: ownedAreas(e),
    reviewedAuthors: e.reviewedAuthors.size, reviewedCritPRs: e.reviewedCritPRs, riRaw: +e.raw.RI.toFixed(0),
    tdRaw: +e.raw.TD.toFixed(0),
    maintCount: e.maintCount, netRemoved: e.netRemoved,
  },
  evidence: {
    ci: e.ex.ci.sort((a, b) => b.crit * Math.log10(1 + a.add + a.del) - a.crit * Math.log10(1 + b.add + b.del)).slice(0, 3),
    ri: e.ex.ri.sort((a, b) => b.crit - a.crit).slice(0, 3),
    td: e.ex.td.slice(0, 2),
  },
  };
});

const humanAuthored = prs.filter((p) => p.author?.login && !isBot(p.author.login)).length;
const out = {
  generatedFor: 'PostHog/posthog',
  window: { start: '2026-04-12', end: '2026-07-11', days: 90 },
  weights: WEIGHTS,
  tiers: { core3x: ['posthog/hogql', 'posthog/clickhouse', 'posthog/api', 'posthog/models', 'rust', 'ee'], product15x: ['products', 'frontend/src', 'posthog', 'services', 'nodejs'], peripheral03x: ['docs', 'tests', 'stories', 'migrations', 'config/locks'] },
  totals: { mergedPRs: prs.length, humanAuthoredPRs: humanAuthored, botPRs: prs.length - humanAuthored, engineersRanked: humans.length },
  top,
};
writeFileSync('data/scores.json', JSON.stringify(out, null, 2));
console.log(`Ranked ${humans.length} engineers from ${prs.length} PRs (${humanAuthored} human-authored).`);
console.log('TOP 5:'); top.slice(0, 5).forEach((t, i) => console.log(`  ${i + 1}. ${t.login}  score=${t.score}  [CI ${t.pillars.CI.toFixed(0)} AO ${t.pillars.AO.toFixed(0)} RI ${t.pillars.RI.toFixed(0)} TD ${t.pillars.TD.toFixed(0)}]  authored=${t.stats.authored} reviews=${t.stats.reviewsGiven}`));
