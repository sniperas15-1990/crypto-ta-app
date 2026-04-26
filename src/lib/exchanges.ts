// Unified multi-exchange public market data client.
// Supported: Binance, MEXC, KuCoin, Gate.io. All public REST, no auth.

import type { Kline, SymbolInfo, Ticker24h } from "./binance";
import {
  fetchAllSymbols as binanceSymbols,
  fetchKlines as binanceKlines,
  fetchManyTickers as binanceManyTickers,
  fetchTicker24h as binanceTicker,
} from "./binance";

export type ExchangeId = "binance" | "mexc" | "kucoin" | "gateio";

export const EXCHANGES: { id: ExchangeId; label: string; tvPrefix: string }[] = [
  { id: "binance", label: "Binance", tvPrefix: "BINANCE" },
  { id: "mexc", label: "MEXC", tvPrefix: "MEXC" },
  { id: "kucoin", label: "KuCoin", tvPrefix: "KUCOIN" },
  { id: "gateio", label: "Gate.io", tvPrefix: "GATEIO" },
];

export function tvPrefix(id: ExchangeId): string {
  return EXCHANGES.find((e) => e.id === id)?.tvPrefix ?? "BINANCE";
}

export function exchangeLabel(id: ExchangeId): string {
  return EXCHANGES.find((e) => e.id === id)?.label ?? id;
}

// Map our generic timeframe (1m, 5m, 15m, 1h, 4h, 1d) to per-exchange interval string
const TF_BINANCE: Record<string, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1d": "1d" };
const TF_MEXC: Record<string, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "60m", "4h": "4h", "1d": "1d" };
const TF_KUCOIN: Record<string, string> = {
  "1m": "1min", "5m": "5min", "15m": "15min", "1h": "1hour", "4h": "4hour", "1d": "1day",
};
const TF_GATEIO: Record<string, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1d": "1d" };

// ---------- caches ----------
const symbolsCache: Partial<Record<ExchangeId, SymbolInfo[]>> = {};

// ============================================================
// MEXC — https://mexcdevelop.github.io/apidocs/spot_v3_en/
// ============================================================
const MEXC = "https://api.mexc.com";

async function mexcSymbols(): Promise<SymbolInfo[]> {
  const r = await fetch(`${MEXC}/api/v3/exchangeInfo`);
  if (!r.ok) throw new Error("MEXC exchangeInfo failed");
  const data = await r.json();
  return (data.symbols as any[])
    .filter((s) => s.status === "1" || s.status === "ENABLED" || s.status === "TRADING")
    .map((s) => ({ symbol: s.symbol, base: s.baseAsset, quote: s.quoteAsset }));
}

async function mexcKlines(symbol: string, tf: string, limit: number): Promise<Kline[]> {
  const interval = TF_MEXC[tf] ?? tf;
  const r = await fetch(`${MEXC}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  if (!r.ok) throw new Error(`MEXC klines failed: ${symbol}`);
  const arr = (await r.json()) as any[][];
  return arr.map((k) => ({
    time: k[0] as number,
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
  }));
}

async function mexcTicker(symbol: string): Promise<Ticker24h> {
  const r = await fetch(`${MEXC}/api/v3/ticker/24hr?symbol=${symbol}`);
  if (!r.ok) throw new Error(`MEXC ticker failed: ${symbol}`);
  const t = await r.json();
  return {
    symbol: t.symbol,
    lastPrice: parseFloat(t.lastPrice),
    priceChangePercent: parseFloat(t.priceChangePercent) * (Math.abs(parseFloat(t.priceChangePercent)) < 1 ? 100 : 1),
    highPrice: parseFloat(t.highPrice),
    lowPrice: parseFloat(t.lowPrice),
    volume: parseFloat(t.volume),
    quoteVolume: parseFloat(t.quoteVolume),
  };
}

async function mexcManyTickers(symbols: string[]): Promise<Ticker24h[]> {
  // MEXC supports /ticker/24hr without symbol → all symbols. Filter client-side.
  const r = await fetch(`${MEXC}/api/v3/ticker/24hr`);
  if (!r.ok) throw new Error("MEXC tickers failed");
  const arr = (await r.json()) as any[];
  const set = new Set(symbols);
  return arr
    .filter((t) => set.has(t.symbol))
    .map((t) => ({
      symbol: t.symbol,
      lastPrice: parseFloat(t.lastPrice),
      priceChangePercent: parseFloat(t.priceChangePercent) * (Math.abs(parseFloat(t.priceChangePercent)) < 1 ? 100 : 1),
      highPrice: parseFloat(t.highPrice),
      lowPrice: parseFloat(t.lowPrice),
      volume: parseFloat(t.volume),
      quoteVolume: parseFloat(t.quoteVolume),
    }));
}

// ============================================================
// KuCoin — https://www.kucoin.com/docs/rest/spot-trading/market-data/
// Uses BASE-QUOTE format (e.g. BTC-USDT). We expose unified BTCUSDT externally.
// ============================================================
const KUCOIN = "https://api.kucoin.com";

function toKucoinPair(symbol: string, list: SymbolInfo[]): string {
  const info = list.find((s) => s.symbol === symbol);
  return info ? `${info.base}-${info.quote}` : symbol;
}

async function kucoinSymbols(): Promise<SymbolInfo[]> {
  const r = await fetch(`${KUCOIN}/api/v2/symbols`);
  if (!r.ok) throw new Error("KuCoin symbols failed");
  const data = await r.json();
  return (data.data as any[])
    .filter((s) => s.enableTrading)
    .map((s) => ({
      symbol: `${s.baseCurrency}${s.quoteCurrency}`,
      base: s.baseCurrency,
      quote: s.quoteCurrency,
    }));
}

async function kucoinKlines(symbol: string, tf: string, limit: number): Promise<Kline[]> {
  const list = await getSymbols("kucoin");
  const pair = toKucoinPair(symbol, list);
  const type = TF_KUCOIN[tf] ?? "1hour";
  // KuCoin returns most recent first; no native limit param, but we bound by time window.
  const sec: Record<string, number> = { "1min": 60, "5min": 300, "15min": 900, "1hour": 3600, "4hour": 14400, "1day": 86400 };
  const now = Math.floor(Date.now() / 1000);
  const start = now - sec[type] * (limit + 5);
  const r = await fetch(`${KUCOIN}/api/v1/market/candles?type=${type}&symbol=${pair}&startAt=${start}&endAt=${now}`);
  if (!r.ok) throw new Error(`KuCoin klines failed: ${pair}`);
  const data = await r.json();
  const arr = (data.data as string[][]) ?? [];
  // KuCoin order: [time, open, close, high, low, volume, turnover] — newest first
  return arr
    .slice()
    .reverse()
    .map((k) => ({
      time: parseInt(k[0]) * 1000,
      open: parseFloat(k[1]),
      close: parseFloat(k[2]),
      high: parseFloat(k[3]),
      low: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));
}

async function kucoinAllStats(): Promise<any[]> {
  const r = await fetch(`${KUCOIN}/api/v1/market/allTickers`);
  if (!r.ok) throw new Error("KuCoin tickers failed");
  const data = await r.json();
  return (data.data?.ticker as any[]) ?? [];
}

function kucoinMapTicker(t: any): Ticker24h {
  // symbol comes back as BASE-QUOTE
  const symbol = (t.symbol as string).replace("-", "");
  return {
    symbol,
    lastPrice: parseFloat(t.last),
    priceChangePercent: parseFloat(t.changeRate) * 100,
    highPrice: parseFloat(t.high),
    lowPrice: parseFloat(t.low),
    volume: parseFloat(t.vol),
    quoteVolume: parseFloat(t.volValue),
  };
}

async function kucoinTicker(symbol: string): Promise<Ticker24h> {
  const all = await kucoinAllStats();
  const list = await getSymbols("kucoin");
  const pair = toKucoinPair(symbol, list);
  const t = all.find((x) => x.symbol === pair);
  if (!t) throw new Error(`KuCoin ticker missing: ${pair}`);
  return kucoinMapTicker(t);
}

async function kucoinManyTickers(symbols: string[]): Promise<Ticker24h[]> {
  const all = await kucoinAllStats();
  const set = new Set(symbols);
  return all.map(kucoinMapTicker).filter((t) => set.has(t.symbol));
}

// ============================================================
// Gate.io — https://www.gate.io/docs/developers/apiv4/
// Uses BASE_QUOTE format (e.g. BTC_USDT). Unified BTCUSDT externally.
// ============================================================
const GATEIO = "https://api.gateio.ws/api/v4";

function toGatePair(symbol: string, list: SymbolInfo[]): string {
  const info = list.find((s) => s.symbol === symbol);
  return info ? `${info.base}_${info.quote}` : symbol;
}

async function gateioSymbols(): Promise<SymbolInfo[]> {
  const r = await fetch(`${GATEIO}/spot/currency_pairs`);
  if (!r.ok) throw new Error("Gate.io pairs failed");
  const arr = (await r.json()) as any[];
  return arr
    .filter((s) => s.trade_status === "tradable")
    .map((s) => ({
      symbol: `${s.base}${s.quote}`,
      base: s.base,
      quote: s.quote,
    }));
}

async function gateioKlines(symbol: string, tf: string, limit: number): Promise<Kline[]> {
  const list = await getSymbols("gateio");
  const pair = toGatePair(symbol, list);
  const interval = TF_GATEIO[tf] ?? "1h";
  const r = await fetch(`${GATEIO}/spot/candlesticks?currency_pair=${pair}&interval=${interval}&limit=${Math.min(limit, 1000)}`);
  if (!r.ok) throw new Error(`Gate.io klines failed: ${pair}`);
  const arr = (await r.json()) as string[][];
  // Gate format: [time, quote_volume, close, high, low, open, base_volume, complete?]
  return arr.map((k) => ({
    time: parseInt(k[0]) * 1000,
    open: parseFloat(k[5]),
    high: parseFloat(k[3]),
    low: parseFloat(k[4]),
    close: parseFloat(k[2]),
    volume: parseFloat(k[6] ?? k[1]),
  }));
}

function gateMapTicker(t: any): Ticker24h {
  const symbol = (t.currency_pair as string).replace("_", "");
  return {
    symbol,
    lastPrice: parseFloat(t.last),
    priceChangePercent: parseFloat(t.change_percentage),
    highPrice: parseFloat(t.high_24h),
    lowPrice: parseFloat(t.low_24h),
    volume: parseFloat(t.base_volume),
    quoteVolume: parseFloat(t.quote_volume),
  };
}

async function gateioTicker(symbol: string): Promise<Ticker24h> {
  const list = await getSymbols("gateio");
  const pair = toGatePair(symbol, list);
  const r = await fetch(`${GATEIO}/spot/tickers?currency_pair=${pair}`);
  if (!r.ok) throw new Error(`Gate.io ticker failed: ${pair}`);
  const arr = (await r.json()) as any[];
  if (!arr[0]) throw new Error(`Gate.io ticker empty: ${pair}`);
  return gateMapTicker(arr[0]);
}

async function gateioManyTickers(symbols: string[]): Promise<Ticker24h[]> {
  const r = await fetch(`${GATEIO}/spot/tickers`);
  if (!r.ok) throw new Error("Gate.io tickers failed");
  const arr = (await r.json()) as any[];
  const set = new Set(symbols);
  return arr.map(gateMapTicker).filter((t) => set.has(t.symbol));
}

// ============================================================
// Unified facade
// ============================================================
export async function getSymbols(ex: ExchangeId): Promise<SymbolInfo[]> {
  if (symbolsCache[ex]) return symbolsCache[ex]!;
  let res: SymbolInfo[];
  switch (ex) {
    case "binance": res = await binanceSymbols(); break;
    case "mexc": res = await mexcSymbols(); break;
    case "kucoin": res = await kucoinSymbols(); break;
    case "gateio": res = await gateioSymbols(); break;
  }
  symbolsCache[ex] = res;
  return res;
}

export async function getKlines(ex: ExchangeId, symbol: string, tf: string, limit = 300): Promise<Kline[]> {
  switch (ex) {
    case "binance": return binanceKlines(symbol, TF_BINANCE[tf] ?? tf, limit);
    case "mexc": return mexcKlines(symbol, tf, limit);
    case "kucoin": return kucoinKlines(symbol, tf, limit);
    case "gateio": return gateioKlines(symbol, tf, limit);
  }
}

export async function getTicker(ex: ExchangeId, symbol: string): Promise<Ticker24h> {
  switch (ex) {
    case "binance": return binanceTicker(symbol);
    case "mexc": return mexcTicker(symbol);
    case "kucoin": return kucoinTicker(symbol);
    case "gateio": return gateioTicker(symbol);
  }
}

export async function getManyTickers(ex: ExchangeId, symbols: string[]): Promise<Ticker24h[]> {
  if (symbols.length === 0) return [];
  switch (ex) {
    case "binance": return binanceManyTickers(symbols);
    case "mexc": return mexcManyTickers(symbols);
    case "kucoin": return kucoinManyTickers(symbols);
    case "gateio": return gateioManyTickers(symbols);
  }
}
