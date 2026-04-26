// Binance public REST client (no API key needed for public market data).
// Docs: https://binance-docs.github.io/apidocs/spot/en/

const BASE = "https://api.binance.com";

export type Kline = {
  time: number; // open time (ms)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type SymbolInfo = {
  symbol: string; // e.g. BTCUSDT
  base: string;
  quote: string;
};

export type Ticker24h = {
  symbol: string;
  lastPrice: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  volume: number;
  quoteVolume: number;
};

let symbolsCache: SymbolInfo[] | null = null;

export async function fetchAllSymbols(): Promise<SymbolInfo[]> {
  if (symbolsCache) return symbolsCache;
  const res = await fetch(`${BASE}/api/v3/exchangeInfo`);
  if (!res.ok) throw new Error("Failed to load exchange info");
  const data = await res.json();
  symbolsCache = (data.symbols as any[])
    .filter((s) => s.status === "TRADING" && s.isSpotTradingAllowed)
    .map((s) => ({
      symbol: s.symbol as string,
      base: s.baseAsset as string,
      quote: s.quoteAsset as string,
    }));
  return symbolsCache!;
}

export async function fetchKlines(
  symbol: string,
  interval: string,
  limit = 300,
): Promise<Kline[]> {
  const res = await fetch(
    `${BASE}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
  );
  if (!res.ok) throw new Error(`Failed to fetch klines for ${symbol}`);
  const data = (await res.json()) as any[][];
  return data.map((k) => ({
    time: k[0] as number,
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
  }));
}

export async function fetchTicker24h(symbol: string): Promise<Ticker24h> {
  const res = await fetch(`${BASE}/api/v3/ticker/24hr?symbol=${symbol}`);
  if (!res.ok) throw new Error(`Failed to fetch ticker for ${symbol}`);
  const t = await res.json();
  return {
    symbol: t.symbol,
    lastPrice: parseFloat(t.lastPrice),
    priceChangePercent: parseFloat(t.priceChangePercent),
    highPrice: parseFloat(t.highPrice),
    lowPrice: parseFloat(t.lowPrice),
    volume: parseFloat(t.volume),
    quoteVolume: parseFloat(t.quoteVolume),
  };
}

export async function fetchManyTickers(symbols: string[]): Promise<Ticker24h[]> {
  if (symbols.length === 0) return [];
  const param = encodeURIComponent(JSON.stringify(symbols));
  const res = await fetch(`${BASE}/api/v3/ticker/24hr?symbols=${param}`);
  if (!res.ok) throw new Error("Failed to fetch tickers");
  const arr = (await res.json()) as any[];
  return arr.map((t) => ({
    symbol: t.symbol,
    lastPrice: parseFloat(t.lastPrice),
    priceChangePercent: parseFloat(t.priceChangePercent),
    highPrice: parseFloat(t.highPrice),
    lowPrice: parseFloat(t.lowPrice),
    volume: parseFloat(t.volume),
    quoteVolume: parseFloat(t.quoteVolume),
  }));
}

export function formatPair(symbol: string, symbols: SymbolInfo[]): string {
  const info = symbols.find((s) => s.symbol === symbol);
  if (!info) return symbol;
  return `${info.base}/${info.quote}`;
}
