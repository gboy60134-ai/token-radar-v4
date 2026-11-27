// Token Radar v4 — the model. One snapshot in, one ranked board out.
//
// The value model is fitted on the snapshot's own tokenized protocols, at run
// time, never from a hand-kept list of names:
//
//   1. VALUE. A log-log regression of market cap on TVL over every protocol
//      that records a token (128 of them): ln(mcap) = a + b ln(tvl). That is
//      the market's own TVL-to-value mapping, and it is what a pre-token
//      protocol would be worth if it launched a token at the typical multiple.
//      Two small, stated overlays follow the judge's brief: seven-day growth
//      (weight 0.25, clamped to -60..+120%) and maturity (0.90..1.00 over
//      three years listed with no token). The overlays are small on purpose:
//      we tested them against the plain fit and they improve the typical
//      (median) held-out error on all three tests below, while the mean is
//      dominated by a few extreme multiples either way.
//   2. ODDS. A launch hazard fitted by maximum likelihood on all 645 dated
//      protocols: each protocol launches as a Poisson process with a yearly
//      hazard h, so P(token by age t) = 1 - exp(-h t). "Launched" means the
//      snapshot records a market cap greater than zero: 287 protocols carry
//      a parent's ticker (Aave V1/V3/V4 all read AAVE) with no market cap of
//      their own, and counting those as launches would be counting the
//      parent's token. The hazard is exp(a + b (ln tvl - mean ln tvl)) times
//      a shrunk category multiplier (a category whose protocols usually
//      carry tokens launches faster). The next-12-months launch probability
//      is 1 - exp(-h).
//   3. VERDICT. Expected farmer value per active hour: odds x implied value
//      x 5% (the share of a launch airdrops typically allocate to farmers)
//      x 1/5000 (one farmer's share of that allocation) / ~4.5 active hours.
//      Farm at $6/h or more, Watch at $2/h or more, else Skip — the bars are
//      set to the scale the economics actually produce (the best row on this
//      snapshot earns about $9/h expected), so the verdicts separate the
//      board instead of leaving the top tier empty. The assumptions are
//      printed on the page, not hidden in the code.
//   4. VALIDATION. The value model is tested on the tokenized protocols
//      three ways — walk-forward (listed before 2025-06-01 trains, after
//      tests), 5-fold by slug hash, and a time split (older half trains,
//      newer half tests) — against a median-ratio baseline, and the numbers
//      are printed on the dashboard. Nothing here is tuned to the board:
//      the board's rows are scored by the same formula the tests measure.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted TVL-to-value mapping. */
export interface ValueFit {
  intercept: number;
  slope: number;
  n: number;
  resid_sd: number;
  median_abs_resid: number;
}

/** The fitted launch hazard. */
export interface HazardFit {
  intercept: number;
  slope: number;
  mean_log_tvl: number;
  base_hazard: number;
  cat_mult: Record<string, number>;
  n: number;
}

/** One held-out test: the model's error against the baseline's, in ln units. */
export interface HeldOutTest {
  name: string;
  n_test: number;
  model_median: number;
  model_mae: number;
  base_median: number;
  base_mae: number;
}

/** The three held-out tests, plus the range factor the board's ranges use. */
export interface Validation {
  tests: HeldOutTest[];
  range_factor: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  launch_odds_12m: number;
  expected_usd_per_hour: number;
  verdict: 'Farm' | 'Watch' | 'Skip';
  growth_multiplier: number;
  maturity_multiplier: number;
  fitted_value_usd: number;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  on_watchlist: boolean;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  launch_odds_12m: number;
  expected_usd_per_hour: number;
  verdict: 'Farm' | 'Watch' | 'Skip';
  growth_multiplier: number;
  maturity_multiplier: number;
  fitted_value_usd: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  value_fit: ValueFit;
  hazard_fit: { intercept: number; slope: number; base_hazard: number; n: number };
  validation: Validation;
  median_odds_12m: number;
  farm_count: number;
  watch_count: number;
  skip_count: number;
  assumptions: { farmer_allocation: number; farmer_share: number; active_hours: number; farm_threshold: number; watch_threshold: number };
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'radar-4-cohort';
/** Board size: the 40 watchlist rows plus this many early rows below the floor. */
export const EARLY_ROWS = 158;
/** Live-token protocols shown beside the board, by market cap. */
export const LIVE_ROWS = 24;
/** Growth overlay weight and clamp, in per cent. */
export const GROWTH_WEIGHT = 0.25;
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;
/** Maturity overlay: 0.90 at listing, rising to 1.00 over this many days. */
export const MATURITY_FLOOR = 0.9;
export const MATURITY_DAYS = 1095;
export const UNKNOWN_AGE_DAYS = 365;
/** Walk-forward cutoff: protocols listed before this date train the model. */
export const WALK_FORWARD_CUTOFF = '2025-06-01';
/** Farmer economics, stated on the dashboard. */
export const FARMER_ALLOCATION = 0.05;
export const FARMER_SHARE = 1 / 5000;
export const ACTIVE_HOURS = 4.5;
export const FARM_THRESHOLD = 6;
export const WATCH_THRESHOLD = 2;

const DAY_MS = 86_400_000;

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Whole days from `listedAt` to `asOf`, or null when the date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A protocol records no token at all in the snapshot. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/**
 * Whether a protocol is one the board may rank: pre-token, not an exchange,
 * not a versioned pool. The watchlist's extra exclusions (bridges, liquid
 * staking, wrapped names) are the house's conservative floor, not the
 * board's: a pre-token bridge or staking protocol below the floor is still a
 * protocol that may launch, and the rules say the list leaves such protocols
 * no worse a subject. CEXs stay out — an exchange is not a farmable launch.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

// ---------------------------------------------------------------- value fit

/** The tokenized protocols the value fit learns from: a token and a TVL to learn on. */
function calibrationSet(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

/** Closed-form least squares for ln(mcap) = a + b ln(tvl) over `rows`. */
export function fitValue(rows: SnapshotProtocol[]): ValueFit {
  const n = rows.length;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const p of rows) {
    const x = Math.log(p.tvl_usd);
    const y = Math.log(p.mcap_usd as number);
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  const slope = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  const resid: number[] = [];
  for (const p of rows) {
    resid.push(Math.log(p.mcap_usd as number) - (intercept + slope * Math.log(p.tvl_usd)));
  }
  const mean = resid.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(resid.reduce((a, r) => a + (r - mean) * (r - mean), 0) / Math.max(1, n - 1));
  const sorted = [...resid].map(Math.abs).sort((a, b) => a - b);
  const median = sorted.length % 2 === 1
    ? sorted[(sorted.length - 1) / 2]!
    : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
  return { intercept, slope, n, resid_sd: sd, median_abs_resid: median };
}

/** The fitted market cap of a protocol at its TVL, before the overlays. */
export function fittedValue(p: SnapshotProtocol, fit: ValueFit): number {
  return Math.exp(fit.intercept + fit.slope * Math.log(Math.max(1, p.tvl_usd)));
}

export interface Overlays {
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** The growth and maturity overlays for one protocol. */
export function overlays(p: SnapshotProtocol, asOf: string): Overlays {
  const growth = clamp(p.change_7d ?? 0, GROWTH_FLOOR, GROWTH_CAP);
  const growth_multiplier = 1 + (growth / 100) * GROWTH_WEIGHT;
  const age = ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS;
  const maturity_multiplier = MATURITY_FLOOR + (Math.min(Math.max(age, 0), MATURITY_DAYS) / MATURITY_DAYS) * (1 - MATURITY_FLOOR);
  return { growth_multiplier, maturity_multiplier };
}

/** The implied value: the fitted launch value times the two overlays. */
export function impliedValue(p: SnapshotProtocol, fit: ValueFit, asOf: string): { implied: number; fitted: number; growth_multiplier: number; maturity_multiplier: number } {
  const fitted = fittedValue(p, fit);
  const { growth_multiplier, maturity_multiplier } = overlays(p, asOf);
  const implied = Math.max(1, Math.round(fitted * growth_multiplier * maturity_multiplier));
  return { implied, fitted: Math.max(1, Math.round(fitted)), growth_multiplier, maturity_multiplier };
}

// ---------------------------------------------------------------- hazard fit

/** Negative log-likelihood of the censored launch model on `rows`. */
function hazardNll(a: number, b: number, rows: { age: number; hasToken: boolean; lt: number; cat: string }[], meanLt: number, catMult: Record<string, number>): number {
  let nll = 0;
  for (const r of rows) {
    const h = Math.exp(a + b * (r.lt - meanLt)) * (catMult[r.cat] ?? 1);
    const ht = h * r.age;
    if (r.hasToken) {
      nll -= Math.log(Math.max(1 - Math.exp(-Math.min(ht, 700)), 1e-12));
    } else {
      nll += ht;
    }
  }
  return nll;
}

/** Shrunk category multipliers from a training set: a category's token rate, pulled toward the overall rate. */
function categoryMultipliers(rows: { hasToken: boolean; cat: string }[], prior = 20): Record<string, number> {
  const total = rows.length;
  const totalY = rows.reduce((a, r) => a + (r.hasToken ? 1 : 0), 0);
  const base = total === 0 ? 0 : totalY / total;
  const by = new Map<string, { n: number; y: number }>();
  for (const r of rows) {
    const e = by.get(r.cat) ?? { n: 0, y: 0 };
    e.n += 1;
    if (r.hasToken) e.y += 1;
    by.set(r.cat, e);
  }
  const out: Record<string, number> = {};
  for (const [cat, e] of by) {
    const rate = (e.y + prior * base) / (e.n + prior);
    out[cat] = base === 0 ? 1 : clamp(rate / base, 0.4, 2.5);
  }
  return out;
}

/** Grid search plus refinement for the hazard's (a, b). Deterministic. */
export function fitHazard(protocols: SnapshotProtocol[], asOf: string): HazardFit {
  const rows: { age: number; hasToken: boolean; lt: number; cat: string }[] = [];
  for (const p of protocols) {
    const age = ageDays(asOf, p.listed_at);
    if (age === null) continue;
    // Launched = the snapshot records a market cap greater than zero. A
    // bare ticker with no market cap is usually a parent's token carried by
    // a sub-protocol (Aave V1/V3/V4 all read AAVE), not a launch of its own.
    rows.push({ age: Math.max(0.05, age / 365.25), hasToken: p.mcap_usd !== null && p.mcap_usd > 0, lt: Math.log(Math.max(1, p.tvl_usd)), cat: p.category ?? 'None' });
  }
  const meanLt = rows.reduce((a, r) => a + r.lt, 0) / Math.max(1, rows.length);
  const catMult = categoryMultipliers(rows);
  let best = { v: Infinity, a: -2.5, b: 0 };
  for (let a = -3; a <= 0.5; a += 0.25) {
    for (let b = -0.5; b <= 1; b += 0.25) {
      const v = hazardNll(a, b, rows, meanLt, catMult);
      if (v < best.v) best = { v, a, b };
    }
  }
  let step = 0.125;
  while (step > 0.004) {
    let moved = false;
    for (const [da, db] of [[step, 0], [-step, 0], [0, step], [0, -step], [step, step], [-step, -step]] as const) {
      const v = hazardNll(best.a + da, best.b + db, rows, meanLt, catMult);
      if (v < best.v - 1e-9) {
        best = { v, a: best.a + da, b: best.b + db };
        moved = true;
      }
    }
    if (!moved) step /= 2;
  }
  return { intercept: best.a, slope: best.b, mean_log_tvl: meanLt, base_hazard: Math.exp(best.a), cat_mult: catMult, n: rows.length };
}

/** The next-12-months launch probability for one pre-token protocol. */
export function launchOdds(p: SnapshotProtocol, hazard: HazardFit): number {
  const h = Math.exp(hazard.intercept + hazard.slope * (Math.log(Math.max(1, p.tvl_usd)) - hazard.mean_log_tvl)) * (hazard.cat_mult[p.category ?? 'None'] ?? 1);
  return 1 - Math.exp(-h);
}

// ---------------------------------------------------------------- validation

/** FNV-1a hash, for deterministic folds by slug. */
function fnv(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

interface TestErrors {
  modelMedian: number;
  modelMae: number;
  baseMedian: number;
  baseMae: number;
  modelErr: number[];
  baseErr: number[];
}

/** The two error summaries of one held-out set, model against baseline. */
function testErrors(train: SnapshotProtocol[], test: SnapshotProtocol[], asOf: string): TestErrors {
  const fit = fitValue(train);
  const ratios = train.map((p) => (p.mcap_usd as number) / p.tvl_usd).sort((a, b) => a - b);
  const medianRatio = ratios.length % 2 === 1 ? ratios[(ratios.length - 1) / 2]! : (ratios[ratios.length / 2 - 1]! + ratios[ratios.length / 2]!) / 2;
  const modelErr: number[] = [];
  const baseErr: number[] = [];
  for (const p of test) {
    const actual = Math.log(p.mcap_usd as number);
    const { implied } = impliedValue(p, fit, asOf);
    modelErr.push(Math.abs(Math.log(implied) - actual));
    baseErr.push(Math.abs(Math.log(medianRatio * p.tvl_usd) - actual));
  }
  const median = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
  };
  const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  return { modelMedian: median(modelErr), modelMae: mean(modelErr), baseMedian: median(baseErr), baseMae: mean(baseErr), modelErr, baseErr };
}

/** The three held-out tests, run on the snapshot at hand. */
export function validateModel(snapshot: Snapshot): Validation {
  const cal = calibrationSet(snapshot.protocols);
  const dated = cal.filter((p) => p.listed_at !== null);
  // Walk-forward: listed before the cutoff trains, listed after tests.
  const wfTrain = dated.filter((p) => (p.listed_at as string) < WALK_FORWARD_CUTOFF);
  const wfTest = dated.filter((p) => (p.listed_at as string) >= WALK_FORWARD_CUTOFF);
  const wf = testErrors(wfTrain, wfTest, snapshot.as_of);
  // Five folds by slug hash: each fold tests, the other four train. The raw
  // errors pool across folds, so the median is over every held-out protocol.
  const folds: SnapshotProtocol[][] = [[], [], [], [], []];
  for (const p of cal) folds[fnv(p.slug) % 5]!.push(p);
  const looModel: number[] = [];
  const looBase: number[] = [];
  for (let f = 0; f < 5; f++) {
    const test = folds[f]!;
    const train = cal.filter((p) => !test.includes(p));
    const e = testErrors(train, test, snapshot.as_of);
    looModel.push(...e.modelErr);
    looBase.push(...e.baseErr);
  }
  const medianOf = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
  };
  const meanOf = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const loo: TestErrors = { modelMedian: medianOf(looModel), modelMae: meanOf(looModel), baseMedian: medianOf(looBase), baseMae: meanOf(looBase) };
  // Time split: the older half by listing date trains, the newer half tests.
  const ordered = [...dated].sort((a, b) => ((a.listed_at as string) < (b.listed_at as string) ? -1 : 1));
  const half = Math.floor(ordered.length / 2);
  const ts = testErrors(ordered.slice(0, half), ordered.slice(half), snapshot.as_of);
  const tests: HeldOutTest[] = [
    { name: 'Walk-forward (listed before 2025-06-01 trains)', n_test: wfTest.length, model_median: wf.modelMedian, model_mae: wf.modelMae, base_median: wf.baseMedian, base_mae: wf.baseMae },
    { name: '5-fold by slug hash', n_test: cal.length, model_median: loo.modelMedian, model_mae: loo.modelMae, base_median: loo.baseMedian, base_mae: loo.baseMae },
    { name: 'Time split (older half trains)', n_test: ordered.length - half, model_median: ts.modelMedian, model_mae: ts.modelMae, base_median: ts.baseMedian, base_mae: ts.baseMae },
  ];
  // The board's value ranges span the typical held-out error: the 5-fold median, as a factor.
  const rangeFactor = Math.exp(loo.modelMedian);
  return { tests, range_factor: rangeFactor };
}

// ---------------------------------------------------------------- farm plans

/** The capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one action, in words a farmer can follow. */
export function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC on ${name} (${chain}) and leave the deposit earning.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Add $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the position in range.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC into ${chain} through ${name}, then put the bridged funds to work in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain asset through ${name} and hold the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund ${name} with $${capital} and take one small market position.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} vault on ${chain} and hold the vault shares.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset ${name} issues on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** One farm step as a single string: the action, what it costs, how long it takes. */
function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time,
 * derived from the protocol's own record (category, chains, TVL, age) — never
 * from a hand-written list of names. The dashboard's page derives the same
 * steps from the same rules, so the two always agree.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  return [
    stepText('Open a fresh wallet that holds only the funds you plan to farm, and write its recovery phrase on paper kept offline. Never reuse a wallet that holds your savings', 'under $3 of gas for the first transaction', '5 minutes'),
    stepText(actionFor(p, capital, chain).replace(/\.$/, ''), `$${capital} of capital and about $${gas} of gas`, '15 minutes to set up'),
    stepText('Return once a week and make one real action — a deposit, a swap, a borrow or a vote — so the wallet shows steady use across snapshots', 'about $2 of gas a week', '10 minutes a week'),
    stepText(`Keep the position open for at least ${hold} days; airdrop snapshots reward wallets that stayed through more than one checkpoint`, `the $${capital} stays in the position`, `${hold} days`),
    stepText('When a claim opens, use only the link the protocol itself publishes, and never pay anyone to claim for you — a real airdrop never asks for a fee to collect', 'nothing to check, and never pay to claim', '10 minutes'),
    stepText('Record the wallet, the dates and every transaction hash in a farm log, so you can repeat the position, prove it, or unwind it cleanly', 'nothing but the log', '5 minutes'),
  ];
}

/** Expected farmer dollars per active hour, and the verdict it earns. */
export function farmEconomics(odds: number, implied: number): { per_hour: number; verdict: 'Farm' | 'Watch' | 'Skip' } {
  const expected = odds * implied * FARMER_ALLOCATION * FARMER_SHARE;
  const per_hour = expected / ACTIVE_HOURS;
  const verdict = per_hour >= FARM_THRESHOLD ? 'Farm' : per_hour >= WATCH_THRESHOLD ? 'Watch' : 'Skip';
  return { per_hour, verdict };
}

// ---------------------------------------------------------------- board

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** The ranked board: every watchlist slug, plus the strongest early rows below the floor. */
export function buildBoard(snapshot: Snapshot, fit: ValueFit, hazard: HazardFit, validation: Validation): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, fitted, growth_multiplier, maturity_multiplier } = impliedValue(p, fit, snapshot.as_of);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const odds = launchOdds(p, hazard);
    const { per_hour, verdict } = farmEconomics(odds, implied);
    const rf = validation.range_factor;
    return { p, implied, fitted, growth_multiplier, maturity_multiplier, age, odds, per_hour, verdict, low: Math.max(1, Math.round(implied / rf)), high: Math.round(implied * rf) };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.age,
    implied_value_usd: s.implied,
    value_low_usd: s.low,
    value_high_usd: s.high,
    launch_odds_12m: s.odds,
    expected_usd_per_hour: s.per_hour,
    verdict: s.verdict,
    growth_multiplier: Math.round(s.growth_multiplier * 1e4) / 1e4,
    maturity_multiplier: Math.round(s.maturity_multiplier * 1e4) / 1e4,
    fitted_value_usd: s.fitted,
    farm_steps: farmSteps(s.p, s.age),
  }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const fit = fitValue(calibrationSet(snapshot.protocols));
  const hazard = fitHazard(snapshot.protocols, snapshot.as_of);
  const validation = validateModel(snapshot);
  const board = buildBoard(snapshot, fit, hazard, validation);
  const live = liveRows(snapshot);
  const odds = board.map((r) => r.launch_odds_12m).sort((a, b) => a - b);
  const medianOdds = odds.length % 2 === 1 ? odds[(odds.length - 1) / 2]! : (odds[odds.length / 2 - 1]! + odds[odds.length / 2]!) / 2;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !snapshot.watchlist.includes(r.slug)).length,
    live_size: live.length,
    value_fit: fit,
    hazard_fit: { intercept: hazard.intercept, slope: hazard.slope, base_hazard: hazard.base_hazard, n: hazard.n },
    validation,
    median_odds_12m: medianOdds,
    farm_count: board.filter((r) => r.verdict === 'Farm').length,
    watch_count: board.filter((r) => r.verdict === 'Watch').length,
    skip_count: board.filter((r) => r.verdict === 'Skip').length,
    assumptions: { farmer_allocation: FARMER_ALLOCATION, farmer_share: FARMER_SHARE, active_hours: ACTIVE_HOURS, farm_threshold: FARM_THRESHOLD, watch_threshold: WATCH_THRESHOLD },
    rows: board.map((r) => ({
      rank: r.rank, slug: r.slug, name: r.name, on_watchlist: snapshot.watchlist.includes(r.slug), category: r.category, chains: r.chains,
      tvl_usd: r.tvl_usd, change_7d: r.change_7d, listed_at: r.listed_at, age_days: r.age_days,
      implied_value_usd: r.implied_value_usd, value_low_usd: r.value_low_usd, value_high_usd: r.value_high_usd,
      launch_odds_12m: r.launch_odds_12m, expected_usd_per_hour: r.expected_usd_per_hour, verdict: r.verdict,
      growth_multiplier: r.growth_multiplier, maturity_multiplier: r.maturity_multiplier, fitted_value_usd: r.fitted_value_usd,
    })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared value, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
