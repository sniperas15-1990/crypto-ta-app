import type { Kline } from "./binance";
import { atr, bollinger, ema, last, macd, rsi, sma } from "./indicators";

export type Trend = "Bullish" | "Bearish" | "Sideways";
export type Phase = "Accumulation" | "Markup" | "Distribution" | "Markdown";
export type Confidence = "Low" | "Medium" | "High";
export type TradeSide = "LONG" | "SHORT" | "NEUTRAL";
export type TradeType = "Scalp" | "Intraday" | "Swing";

export type Pivot = { index: number; price: number; time: number; type: "H" | "L" };

export type SRZone = { price: number; strength: number; type: "support" | "resistance" };

export type FVG = { from: number; to: number; price: [number, number]; direction: "bullish" | "bearish" };

export type Pattern =
  | "Double Top"
  | "Double Bottom"
  | "Head & Shoulders"
  | "Inverse Head & Shoulders"
  | "Ascending Triangle"
  | "Descending Triangle"
  | "Symmetrical Triangle";

export type TradeSetup = {
  side: TradeSide;
  type: TradeType;
  entry: number;
  stop: number;
  tps: [number, number, number];
  rr: number;
  confidence: Confidence;
  reasoning: string[];
};

export type SpotAction = "Buy" | "Hold" | "Wait" | "Sell";

export type SpotPlan = {
  action: SpotAction;
  confidence: Confidence;
  buyZone: [number, number];
  dca: { price: number; allocPct: number; label: string }[];
  stop: number;
  tps: [number, number, number];
  rr: number;
  horizon: TradeType;
  reasoning: string[];
};

export type Analysis = {
  price: number;
  trend: Trend;
  phase: Phase;
  bos: boolean;
  choch: boolean;
  rsi: number;
  rsiState: "Overbought" | "Oversold" | "Neutral";
  macd: { value: number; signal: number; hist: number; cross: "bullish" | "bearish" | "none" };
  ma: { sma20: number; sma50: number; ema200: number; stack: "bullish" | "bearish" | "mixed" };
  bb: { upper: number; mid: number; lower: number; squeeze: boolean; widthPct: number };
  atr: number;
  volume: { current: number; avg20: number; spike: boolean };
  divergence: "bullish" | "bearish" | "none";
  fib: { high: number; low: number; levels: Record<string, number> };
  fvgs: FVG[];
  support: SRZone[];
  resistance: SRZone[];
  patterns: Pattern[];
  setup: TradeSetup;
  spot: SpotPlan;
};

// --- Pivot detection (fractals) ---
function findPivots(klines: Kline[], left = 3, right = 3): Pivot[] {
  const pivots: Pivot[] = [];
  for (let i = left; i < klines.length - right; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (klines[j].high >= klines[i].high) isHigh = false;
      if (klines[j].low <= klines[i].low) isLow = false;
    }
    if (isHigh) pivots.push({ index: i, price: klines[i].high, time: klines[i].time, type: "H" });
    if (isLow) pivots.push({ index: i, price: klines[i].low, time: klines[i].time, type: "L" });
  }
  return pivots;
}

// --- Cluster pivots into S/R zones ---
function clusterZones(pivots: Pivot[], price: number, type: "H" | "L"): SRZone[] {
  const filtered = pivots.filter((p) => p.type === type).map((p) => p.price);
  if (filtered.length === 0) return [];
  const tol = price * 0.006; // 0.6% cluster tolerance
  const clusters: { sum: number; count: number }[] = [];
  for (const p of filtered) {
    const c = clusters.find((cl) => Math.abs(cl.sum / cl.count - p) <= tol);
    if (c) {
      c.sum += p;
      c.count += 1;
    } else {
      clusters.push({ sum: p, count: 1 });
    }
  }
  return clusters
    .map((c) => ({
      price: c.sum / c.count,
      strength: c.count,
      type: type === "H" ? ("resistance" as const) : ("support" as const),
    }))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 5)
    .sort((a, b) => a.price - b.price);
}

// --- Fair Value Gaps (3-candle imbalance) ---
function findFVGs(klines: Kline[], lookback = 80): FVG[] {
  const out: FVG[] = [];
  const start = Math.max(2, klines.length - lookback);
  for (let i = start; i < klines.length; i++) {
    const a = klines[i - 2];
    const c = klines[i];
    if (c.low > a.high) {
      out.push({ from: a.time, to: c.time, price: [a.high, c.low], direction: "bullish" });
    } else if (c.high < a.low) {
      out.push({ from: a.time, to: c.time, price: [c.high, a.low], direction: "bearish" });
    }
  }
  return out.slice(-5);
}

// --- BOS / CHOCH using last few HH/HL or LL/LH structure ---
function detectStructure(pivots: Pivot[]): { bos: boolean; choch: boolean; trend: Trend } {
  const recent = pivots.slice(-6);
  if (recent.length < 4) return { bos: false, choch: false, trend: "Sideways" };
  const highs = recent.filter((p) => p.type === "H").slice(-2);
  const lows = recent.filter((p) => p.type === "L").slice(-2);
  let trend: Trend = "Sideways";
  if (highs.length === 2 && lows.length === 2) {
    if (highs[1].price > highs[0].price && lows[1].price > lows[0].price) trend = "Bullish";
    else if (highs[1].price < highs[0].price && lows[1].price < lows[0].price) trend = "Bearish";
  }
  // BOS: latest pivot extends in trend direction; CHOCH: latest pivot breaks counter-trend
  const lastP = recent[recent.length - 1];
  const prevSameType = [...recent].reverse().find((p, idx) => idx !== 0 && p.type === lastP.type);
  let bos = false;
  let choch = false;
  if (prevSameType) {
    if (lastP.type === "H" && lastP.price > prevSameType.price) bos = trend === "Bullish";
    if (lastP.type === "L" && lastP.price < prevSameType.price) bos = trend === "Bearish";
    if (lastP.type === "H" && lastP.price > prevSameType.price && trend === "Bearish") choch = true;
    if (lastP.type === "L" && lastP.price < prevSameType.price && trend === "Bullish") choch = true;
  }
  return { bos, choch, trend };
}

// --- Pattern detection (simple, robust heuristics) ---
function detectPatterns(pivots: Pivot[], price: number): Pattern[] {
  const patterns: Pattern[] = [];
  const recent = pivots.slice(-7);
  const highs = recent.filter((p) => p.type === "H");
  const lows = recent.filter((p) => p.type === "L");
  const tol = price * 0.012;

  // Double top / bottom
  if (highs.length >= 2) {
    const [a, b] = highs.slice(-2);
    if (Math.abs(a.price - b.price) <= tol && b.index - a.index > 3) patterns.push("Double Top");
  }
  if (lows.length >= 2) {
    const [a, b] = lows.slice(-2);
    if (Math.abs(a.price - b.price) <= tol && b.index - a.index > 3) patterns.push("Double Bottom");
  }

  // Head & Shoulders
  if (highs.length >= 3) {
    const [l, h, r] = highs.slice(-3);
    if (h.price > l.price && h.price > r.price && Math.abs(l.price - r.price) <= tol * 1.5) {
      patterns.push("Head & Shoulders");
    }
  }
  if (lows.length >= 3) {
    const [l, h, r] = lows.slice(-3);
    if (h.price < l.price && h.price < r.price && Math.abs(l.price - r.price) <= tol * 1.5) {
      patterns.push("Inverse Head & Shoulders");
    }
  }

  // Triangles via slopes of last 2 highs and 2 lows
  if (highs.length >= 2 && lows.length >= 2) {
    const hs = highs.slice(-2);
    const ls = lows.slice(-2);
    const highSlope = (hs[1].price - hs[0].price) / Math.max(1, hs[1].index - hs[0].index);
    const lowSlope = (ls[1].price - ls[0].price) / Math.max(1, ls[1].index - ls[0].index);
    const flat = price * 0.0008;
    if (Math.abs(highSlope) < flat && lowSlope > flat) patterns.push("Ascending Triangle");
    else if (highSlope < -flat && Math.abs(lowSlope) < flat) patterns.push("Descending Triangle");
    else if (highSlope < -flat && lowSlope > flat) patterns.push("Symmetrical Triangle");
  }

  return patterns;
}

// --- RSI divergence (last two pivots vs RSI) ---
function detectDivergence(klines: Kline[], rsiArr: number[], pivots: Pivot[]): "bullish" | "bearish" | "none" {
  const highs = pivots.filter((p) => p.type === "H").slice(-2);
  const lows = pivots.filter((p) => p.type === "L").slice(-2);
  if (highs.length === 2) {
    const [a, b] = highs;
    if (b.price > a.price && rsiArr[b.index] < rsiArr[a.index]) return "bearish";
  }
  if (lows.length === 2) {
    const [a, b] = lows;
    if (b.price < a.price && rsiArr[b.index] > rsiArr[a.index]) return "bullish";
  }
  return "none";
}

// --- Market phase (Wyckoff-lite) ---
function detectPhase(trend: Trend, bbWidthPct: number, rsiVal: number): Phase {
  const lowVol = bbWidthPct < 0.04; // tight range
  if (trend === "Bullish") return "Markup";
  if (trend === "Bearish") return "Markdown";
  return rsiVal < 50 && lowVol ? "Accumulation" : "Distribution";
}

function fibLevels(high: number, low: number) {
  const diff = high - low;
  return {
    "0": high,
    "0.236": high - diff * 0.236,
    "0.382": high - diff * 0.382,
    "0.5": high - diff * 0.5,
    "0.618": high - diff * 0.618,
    "0.786": high - diff * 0.786,
    "1": low,
  };
}

function tradeTypeForInterval(interval: string): TradeType {
  if (["1m", "5m", "15m"].includes(interval)) return "Scalp";
  if (["1h", "2h", "4h"].includes(interval)) return "Intraday";
  return "Swing";
}

function buildSetup(
  price: number,
  trend: Trend,
  rsiVal: number,
  macdCross: "bullish" | "bearish" | "none",
  support: SRZone[],
  resistance: SRZone[],
  atrVal: number,
  patterns: Pattern[],
  divergence: "bullish" | "bearish" | "none",
  bos: boolean,
  choch: boolean,
  interval: string,
): TradeSetup {
  const reasons: string[] = [];
  let bullScore = 0;
  let bearScore = 0;

  if (trend === "Bullish") { bullScore += 2; reasons.push("Higher highs & higher lows (uptrend)"); }
  if (trend === "Bearish") { bearScore += 2; reasons.push("Lower highs & lower lows (downtrend)"); }

  if (rsiVal < 35) { bullScore += 1; reasons.push(`RSI ${rsiVal.toFixed(1)} — oversold rebound zone`); }
  if (rsiVal > 65) { bearScore += 1; reasons.push(`RSI ${rsiVal.toFixed(1)} — overbought exhaustion`); }

  if (macdCross === "bullish") { bullScore += 1; reasons.push("MACD bullish crossover"); }
  if (macdCross === "bearish") { bearScore += 1; reasons.push("MACD bearish crossover"); }

  if (divergence === "bullish") { bullScore += 1; reasons.push("Bullish RSI divergence"); }
  if (divergence === "bearish") { bearScore += 1; reasons.push("Bearish RSI divergence"); }

  if (bos && trend === "Bullish") { bullScore += 1; reasons.push("Break of structure to the upside"); }
  if (bos && trend === "Bearish") { bearScore += 1; reasons.push("Break of structure to the downside"); }
  if (choch) reasons.push("Change of character — possible reversal");

  if (patterns.includes("Double Bottom") || patterns.includes("Inverse Head & Shoulders") || patterns.includes("Ascending Triangle")) {
    bullScore += 1; reasons.push(`Pattern: ${patterns[0]}`);
  }
  if (patterns.includes("Double Top") || patterns.includes("Head & Shoulders") || patterns.includes("Descending Triangle")) {
    bearScore += 1; reasons.push(`Pattern: ${patterns[0]}`);
  }

  const side: TradeSide = bullScore > bearScore + 1 ? "LONG" : bearScore > bullScore + 1 ? "SHORT" : "NEUTRAL";
  const score = Math.max(bullScore, bearScore);
  const confidence: Confidence = score >= 4 ? "High" : score >= 2 ? "Medium" : "Low";

  const nearestSupport = [...support].reverse().find((s) => s.price < price)?.price ?? price - atrVal * 2;
  const nearestResistance = resistance.find((r) => r.price > price)?.price ?? price + atrVal * 2;
  const a = Math.max(atrVal, price * 0.001);

  let entry = price, stop = price, tps: [number, number, number] = [price, price, price];

  if (side === "LONG") {
    entry = Math.min(price, nearestSupport + a * 0.3);
    stop = Math.min(nearestSupport - a * 1.0, entry - a * 1.2);
    const r1 = entry - stop;
    tps = [entry + r1 * 1.5, entry + r1 * 2.5, Math.max(entry + r1 * 4, nearestResistance)];
  } else if (side === "SHORT") {
    entry = Math.max(price, nearestResistance - a * 0.3);
    stop = Math.max(nearestResistance + a * 1.0, entry + a * 1.2);
    const r1 = stop - entry;
    tps = [entry - r1 * 1.5, entry - r1 * 2.5, Math.min(entry - r1 * 4, nearestSupport)];
  } else {
    entry = price;
    stop = price - a * 1.5;
    tps = [price + a, price + a * 2, price + a * 3];
    reasons.push("No high-conviction edge — wait for confirmation");
  }

  const risk = Math.abs(entry - stop);
  const reward = Math.abs(tps[1] - entry);
  const rr = risk > 0 ? reward / risk : 0;

  return {
    side,
    type: tradeTypeForInterval(interval),
    entry,
    stop,
    tps,
    rr,
    confidence,
    reasoning: reasons.slice(0, 6),
  };
}

function buildSpotPlan(
  price: number,
  trend: Trend,
  phase: Phase,
  rsiVal: number,
  macdCross: "bullish" | "bearish" | "none",
  support: SRZone[],
  resistance: SRZone[],
  atrVal: number,
  patterns: Pattern[],
  divergence: "bullish" | "bearish" | "none",
  bos: boolean,
  stack: "bullish" | "bearish" | "mixed",
  interval: string,
): SpotPlan {
  const reasons: string[] = [];
  let bull = 0;
  let bear = 0;

  if (trend === "Bullish") { bull += 2; reasons.push("Uptrend on this timeframe"); }
  if (trend === "Bearish") { bear += 2; reasons.push("Downtrend — buyers not in control"); }
  if (stack === "bullish") { bull += 1; reasons.push("MA stack bullish (20>50>200)"); }
  if (stack === "bearish") { bear += 1; reasons.push("MA stack bearish (20<50<200)"); }
  if (rsiVal < 35) { bull += 1; reasons.push(`RSI ${rsiVal.toFixed(1)} — oversold, accumulation zone`); }
  if (rsiVal > 70) { bear += 1; reasons.push(`RSI ${rsiVal.toFixed(1)} — overbought, take profits`); }
  if (macdCross === "bullish") { bull += 1; reasons.push("MACD bullish crossover"); }
  if (macdCross === "bearish") { bear += 1; reasons.push("MACD bearish crossover"); }
  if (divergence === "bullish") { bull += 1; reasons.push("Bullish RSI divergence"); }
  if (divergence === "bearish") { bear += 1; reasons.push("Bearish RSI divergence"); }
  if (bos && trend === "Bullish") { bull += 1; reasons.push("Bullish break of structure"); }
  if (patterns.includes("Double Bottom") || patterns.includes("Inverse Head & Shoulders") || patterns.includes("Ascending Triangle")) {
    bull += 1; reasons.push(`Bullish pattern: ${patterns[0]}`);
  }
  if (patterns.includes("Double Top") || patterns.includes("Head & Shoulders") || patterns.includes("Descending Triangle")) {
    bear += 1; reasons.push(`Bearish pattern: ${patterns[0]}`);
  }
  if (phase === "Accumulation") { bull += 1; reasons.push("Wyckoff accumulation phase"); }
  if (phase === "Distribution") { bear += 1; reasons.push("Wyckoff distribution phase"); }

  const score = Math.max(bull, bear);
  const confidence: Confidence = score >= 4 ? "High" : score >= 2 ? "Medium" : "Low";

  // Action recommendation
  let action: SpotAction = "Wait";
  if (bull > bear + 1 && rsiVal < 70) action = "Buy";
  else if (bear > bull + 1 && (rsiVal > 60 || trend === "Bearish")) action = "Sell";
  else if (trend === "Bullish" && bull >= bear) action = "Hold";
  else action = "Wait";

  const a = Math.max(atrVal, price * 0.001);
  const nearestSupport = [...support].reverse().find((s) => s.price < price)?.price ?? price - a * 2;
  const deeperSupport = [...support].reverse().find((s) => s.price < nearestSupport)?.price ?? nearestSupport - a * 1.5;
  const nearestResistance = resistance.find((r) => r.price > price)?.price ?? price + a * 2;
  const deeperResistance = resistance.find((r) => r.price > nearestResistance)?.price ?? nearestResistance + a * 2;

  // Buy zone: between nearest support and slightly above it (or current price if below)
  const buyHigh = Math.min(price, nearestSupport + a * 0.5);
  const buyLow = Math.max(nearestSupport - a * 0.3, buyHigh - a * 1.2);
  const buyZone: [number, number] = [buyLow, buyHigh];

  // DCA ladder: 30% market/upper, 30% mid, 40% deeper support
  const dca = [
    { price: buyHigh, allocPct: 30, label: "Initial entry" },
    { price: (buyHigh + buyLow) / 2, allocPct: 30, label: "Add on dip" },
    { price: Math.max(buyLow, deeperSupport + a * 0.2), allocPct: 40, label: "Deep value add" },
  ];

  const avgEntry = dca.reduce((s, d) => s + d.price * d.allocPct, 0) / 100;
  const stop = Math.min(deeperSupport - a * 0.5, buyLow - a * 1.2);
  const tps: [number, number, number] = [
    nearestResistance,
    deeperResistance,
    Math.max(deeperResistance + a * 2, avgEntry + (avgEntry - stop) * 4),
  ];

  const risk = Math.abs(avgEntry - stop);
  const reward = Math.abs(tps[1] - avgEntry);
  const rr = risk > 0 ? reward / risk : 0;

  return {
    action,
    confidence,
    buyZone,
    dca,
    stop,
    tps,
    rr,
    horizon: tradeTypeForInterval(interval),
    reasoning: reasons.slice(0, 6),
  };
}

export function analyze(klines: Kline[], interval: string): Analysis {
  const closes = klines.map((k) => k.close);
  const highs = klines.map((k) => k.high);
  const lows = klines.map((k) => k.low);
  const vols = klines.map((k) => k.volume);
  const price = last(closes);

  const rsiArr = rsi(closes, 14);
  const sma20 = sma(closes, 20);
  const sma50 = sma(closes, 50);
  const ema200 = ema(closes, 200);
  const macdRes = macd(closes);
  const bb = bollinger(closes, 20, 2);
  const atrArr = atr(highs, lows, closes, 14);

  const pivots = findPivots(klines, 3, 3);
  const { bos, choch, trend } = detectStructure(pivots);
  const support = clusterZones(pivots, price, "L");
  const resistance = clusterZones(pivots, price, "H");
  const fvgs = findFVGs(klines);
  const patterns = detectPatterns(pivots, price);
  const divergence = detectDivergence(klines, rsiArr, pivots);

  const rsiVal = last(rsiArr);
  const rsiState: Analysis["rsiState"] = rsiVal > 70 ? "Overbought" : rsiVal < 30 ? "Oversold" : "Neutral";

  const macdVal = last(macdRes.macd);
  const macdSig = last(macdRes.signal);
  const macdHist = last(macdRes.hist);
  const prevHist = macdRes.hist[macdRes.hist.length - 2] ?? 0;
  const macdCross: "bullish" | "bearish" | "none" =
    prevHist <= 0 && macdHist > 0 ? "bullish" : prevHist >= 0 && macdHist < 0 ? "bearish" : "none";

  const sma20Last = last(sma20);
  const sma50Last = last(sma50);
  const ema200Last = last(ema200);
  const stack: "bullish" | "bearish" | "mixed" =
    price > sma20Last && sma20Last > sma50Last && sma50Last > ema200Last
      ? "bullish"
      : price < sma20Last && sma20Last < sma50Last && sma50Last < ema200Last
      ? "bearish"
      : "mixed";

  const widthPct = last(bb.widthPct);
  const widthSeries = bb.widthPct.filter((v) => !isNaN(v)).slice(-50);
  const minWidth = Math.min(...widthSeries);
  const squeeze = widthPct <= minWidth * 1.1;

  const lookback = klines.slice(-100);
  const swingHigh = Math.max(...lookback.map((k) => k.high));
  const swingLow = Math.min(...lookback.map((k) => k.low));
  const fib = { high: swingHigh, low: swingLow, levels: fibLevels(swingHigh, swingLow) };

  const avgVol20 = sma(vols, 20);
  const lastVol = last(vols);
  const lastAvgVol = last(avgVol20);
  const volSpike = lastVol > lastAvgVol * 1.6;

  const phase = detectPhase(trend, widthPct, rsiVal);
  const atrVal = last(atrArr);

  const setup = buildSetup(
    price, trend, rsiVal, macdCross, support, resistance, atrVal, patterns, divergence, bos, choch, interval,
  );

  const spot = buildSpotPlan(
    price, trend, phase, rsiVal, macdCross, support, resistance, atrVal, patterns, divergence, bos, stack, interval,
  );

  return {
    spot,
    price,
    trend,
    phase,
    bos,
    choch,
    rsi: rsiVal,
    rsiState,
    macd: { value: macdVal, signal: macdSig, hist: macdHist, cross: macdCross },
    ma: { sma20: sma20Last, sma50: sma50Last, ema200: ema200Last, stack },
    bb: { upper: last(bb.upper), mid: last(bb.mid), lower: last(bb.lower), squeeze, widthPct },
    atr: atrVal,
    volume: { current: lastVol, avg20: lastAvgVol, spike: volSpike },
    divergence,
    fib,
    fvgs,
    support,
    resistance,
    patterns,
    setup,
  };
}

// Multi-timeframe summary
export type MTFRow = { interval: string; trend: Trend; rsi: number; phase: Phase };
