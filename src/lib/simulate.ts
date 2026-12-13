// Monte Carlo projection of a stock's price path. Shared by the projection
// chart (in the browser) and the backtest (scripts/precedents.ts), so what is
// tested is exactly what is shown.
//
// Noise: a stationary block bootstrap of the stock's own daily log returns over
// the past year, demeaned so last year's trend is not projected forward. Blocks
// (average 10 days) keep volatility clusters and fat-tailed days intact, so the
// range can be lopsided where the stock really is. Other modes:
//   normal          i.i.d. normal days with the past year's volatility
//   studentT        fat-tailed days (Student t), tail thickness fitted to the
//                   stock's own past-year kurtosis, same volatility
//   ewma            normal days, volatility blending the last few weeks
//                   (RiskMetrics EWMA, lambda 0.94) 50/50 with the full year
//   bootstrapScaled the bootstrap, with each day's spread rescaled to match
//                   the past year's volatility × √t (keeps shape, fixes width)
//
// Policy: each path takes effect with probability p and gets that scenario's
// expected move m1(t); otherwise m0(t).

export type NoiseMode = "bootstrap" | "normal" | "studentT" | "ewma" | "bootstrapScaled";

export interface SimulationInput {
  /** Daily log returns, most recent last (about a year). */
  returns: number[];
  /** Trading days to simulate. */
  horizon: number;
  /** Chance the policy takes effect. */
  p: number;
  /** Expected cumulative log move at day t if it takes effect / if it fails. */
  effect: (t: number) => [number, number];
  paths?: number;
  seed?: number;
  meanBlock?: number;
  mode?: NoiseMode;
  /** Drawdown that counts as a "large drop" (log terms), default 20%. */
  dropLevel?: number;
  /** How many raw paths to return for drawing. */
  samples?: number;
  /** Days at which to return every path's value, sorted (to rank any path against all of them). */
  finalsAt?: number[];
}

export interface SimulationDay {
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  /** Share of paths above today's price. */
  above: number;
  /** Share of paths that have fallen `dropLevel` below their running peak at some point by this day. */
  drop: number;
}

export interface SimulationResult {
  /** Index t = 0..horizon; values are cumulative log returns from today. */
  days: SimulationDay[];
  samples: number[][];
  /** Sorted values of all paths at each requested day. */
  finals: Record<number, Float64Array>;
}

/** Small deterministic PRNG, so the same inputs always draw the same chart. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFrom(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function gaussian(rand: () => number) {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

function quantileSorted(xs: Float64Array, q: number) {
  const pos = (xs.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.min(xs.length - 1, lo + 1);
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo);
}

export function simulate(input: SimulationInput): SimulationResult {
  const { horizon: T, p, effect } = input;
  const N = input.paths ?? 2000;
  const L = input.meanBlock ?? 10;
  const mode = input.mode ?? "bootstrap";
  const drop = input.dropLevel ?? Math.log(0.8);
  const rand = mulberry32(input.seed ?? 1);

  const raw = input.returns.filter(Number.isFinite);
  const mean = raw.reduce((a, b) => a + b, 0) / Math.max(1, raw.length);
  const r = raw.map((x) => x - mean);
  const sd = Math.sqrt(r.reduce((a, b) => a + b * b, 0) / Math.max(1, r.length - 1));
  const M = r.length;

  const m1 = Array.from({ length: T + 1 }, (_, t) => effect(t)[0]);
  const m0 = Array.from({ length: T + 1 }, (_, t) => effect(t)[1]);

  // values[t * N + i] = log return of path i at day t
  const values = new Float64Array((T + 1) * N);
  const dropHit = new Int32Array(N).fill(T + 1); // first day each path hits the drop level
  const samples: number[][] = [];
  const keep = input.samples ?? 0;

  // Fat tails: excess kurtosis k of a Student t with ν degrees of freedom is 6 / (ν − 4).
  const kurt = M > 3 && sd > 0 ? r.reduce((a, b) => a + b ** 4, 0) / M / sd ** 4 - 3 : 0;
  const nu = kurt > 0.2 ? Math.min(30, Math.max(4.5, 4 + 6 / kurt)) : 30;
  const tScale = Math.sqrt((nu - 2) / nu); // unit variance
  const studentT = () => {
    // t = Z / sqrt(χ²_ν / ν); χ²_ν as a sum of squared normals (ν rounded) is fine here.
    const k = Math.round(nu);
    let chi = 0;
    for (let j = 0; j < k; j++) chi += gaussian(rand) ** 2;
    return (gaussian(rand) / Math.sqrt(chi / k)) * tScale;
  };
  // Recent volatility: EWMA over the past year, blended with the plain yearly figure.
  let ewVar = sd * sd;
  for (const x of r) ewVar = 0.94 * ewVar + 0.06 * x * x;
  const sdEwma = Math.sqrt(0.5 * ewVar + 0.5 * sd * sd);

  // Pass 1: noise only (cumulative), so the scaled bootstrap can fix each day's spread.
  const noise = new Float64Array((T + 1) * N);
  const takes = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    takes[i] = rand() < p ? 1 : 0;
    let acc = 0;
    let idx = Math.floor(rand() * M);
    for (let t = 1; t <= T; t++) {
      if (M < 20 || mode === "normal") acc += sd * gaussian(rand);
      else if (mode === "studentT") acc += sd * studentT();
      else if (mode === "ewma") acc += sdEwma * gaussian(rand);
      else {
        // Stationary bootstrap: continue the current block, or jump to a random day.
        idx = rand() < 1 / L ? Math.floor(rand() * M) : (idx + 1) % M;
        acc += r[idx];
      }
      noise[t * N + i] = acc;
    }
  }
  if (mode === "bootstrapScaled" && M >= 20) {
    for (let t = 1; t <= T; t++) {
      let m = 0;
      for (let i = 0; i < N; i++) m += noise[t * N + i];
      m /= N;
      let v = 0;
      for (let i = 0; i < N; i++) v += (noise[t * N + i] - m) ** 2;
      const scale = v > 0 ? (sd * Math.sqrt(t)) / Math.sqrt(v / (N - 1)) : 1;
      for (let i = 0; i < N; i++) noise[t * N + i] *= scale;
    }
  }

  // Pass 2: add the policy effect, track drops and keep samples.
  for (let i = 0; i < N; i++) {
    let peak = 0;
    const sample = i < keep ? [0] : null;
    for (let t = 1; t <= T; t++) {
      const v = noise[t * N + i] + (takes[i] ? m1[t] : m0[t]);
      values[t * N + i] = v;
      if (v > peak) peak = v;
      if (dropHit[i] > T && v - peak <= drop) dropHit[i] = t;
      sample?.push(v);
    }
    if (sample) samples.push(sample);
  }

  const finals: Record<number, Float64Array> = {};
  for (const t of input.finalsAt ?? []) {
    if (t < 0 || t > T) continue;
    const col = values.slice(t * N, (t + 1) * N);
    col.sort();
    finals[t] = col;
  }

  const hitsByDay = new Int32Array(T + 2);
  for (let i = 0; i < N; i++) hitsByDay[dropHit[i]]++;
  const days: SimulationDay[] = [];
  let cumHits = 0;
  const col = new Float64Array(N);
  for (let t = 0; t <= T; t++) {
    cumHits += hitsByDay[t];
    let above = 0;
    for (let i = 0; i < N; i++) {
      col[i] = values[t * N + i];
      if (col[i] > 0) above++;
    }
    col.sort();
    days.push({
      p10: quantileSorted(col, 0.1),
      p25: quantileSorted(col, 0.25),
      p50: quantileSorted(col, 0.5),
      p75: quantileSorted(col, 0.75),
      p90: quantileSorted(col, 0.9),
      above: t === 0 ? 0.5 : above / N,
      drop: cumHits / N,
    });
  }
  return { days, samples, finals };
}

/** Share of all simulated paths ending below `value` (0–1). */
export function rankAmong(sorted: Float64Array, value: number) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return sorted.length ? lo / sorted.length : 0.5;
}
