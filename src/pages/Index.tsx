import { useEffect, useMemo, useState } from "react";
import { Activity, RefreshCw, TerminalSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Watchlist } from "@/components/Watchlist";
import { ExchangeSelect } from "@/components/ExchangeSelect";
import { TradingViewChart, tvInterval } from "@/components/TradingViewChart";
import { TimeframeBar, TIMEFRAMES, type Timeframe } from "@/components/TimeframeBar";
import { AnalysisPanel, MTFSummary } from "@/components/AnalysisPanel";
import { TradeSetupCard } from "@/components/TradeSetupCard";
import { SpotTradeCard } from "@/components/SpotTradeCard";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type { SymbolInfo, Ticker24h } from "@/lib/binance";
import { getSymbols, getKlines, getTicker, tvPrefix, type ExchangeId } from "@/lib/exchanges";
import { analyze } from "@/lib/analysis";
import { fmtPct, fmtPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

type WatchMap = Record<ExchangeId, string[]>;
const DEFAULT_WATCH: WatchMap = {
  binance: ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
  mexc: ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
  kucoin: ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
  gateio: ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
};
type ActiveMap = Record<ExchangeId, string>;
const DEFAULT_ACTIVE: ActiveMap = { binance: "BTCUSDT", mexc: "BTCUSDT", kucoin: "BTCUSDT", gateio: "BTCUSDT" };


const Index = () => {
  const [exchange, setExchange] = useLocalStorage<ExchangeId>("qt:exchange", "binance");
  const [watchMap, setWatchMap] = useLocalStorage<WatchMap>("qt:watch-map", DEFAULT_WATCH);
  const [activeMap, setActiveMap] = useLocalStorage<ActiveMap>("qt:active-map", DEFAULT_ACTIVE);
  const [tf, setTf] = useLocalStorage<Timeframe>("qt:tf", "1h");
  const [allSymbols, setAllSymbols] = useState<SymbolInfo[]>([]);
  const [analysis, setAnalysis] = useState<ReturnType<typeof analyze> | null>(null);
  const [mtf, setMtf] = useState<{ interval: string; trend: any; rsi: number; phase: any }[]>([]);
  const [ticker, setTicker] = useState<Ticker24h | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  const watch = watchMap[exchange] ?? [];
  const active = activeMap[exchange] ?? watch[0] ?? "BTCUSDT";
  const setWatch = (next: string[]) => setWatchMap({ ...watchMap, [exchange]: next });
  const setActive = (next: string) => setActiveMap({ ...activeMap, [exchange]: next });

  useEffect(() => {
    setAllSymbols([]);
    getSymbols(exchange).then(setAllSymbols).catch(() => setAllSymbols([]));
  }, [exchange]);

  // Ensure active is in watchlist
  useEffect(() => {
    if (watch.length > 0 && !watch.includes(active)) setActive(watch[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exchange, watch.join(",")]);

  // Run analysis on active pair + timeframe
  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!active) return;
      setLoading(true);
      try {
        const [klines, t] = await Promise.all([
          getKlines(exchange, active, tf, 300),
          getTicker(exchange, active),
        ]);
        if (cancelled) return;
        setAnalysis(analyze(klines, tf));
        setTicker(t);

        // Multi-timeframe summary
        const mtfRes = await Promise.all(
          TIMEFRAMES.map(async (i) => {
            try {
              const k = await getKlines(exchange, active, i, 200);
              const a = analyze(k, i);
              return { interval: i, trend: a.trend, rsi: a.rsi, phase: a.phase };
            } catch {
              return { interval: i, trend: "Sideways" as const, rsi: NaN, phase: "Accumulation" as const };
            }
          }),
        );
        if (!cancelled) setMtf(mtfRes);
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [active, tf, tick, exchange]);


  // Auto-refresh every 30s
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const pretty = useMemo(() => {
    const info = allSymbols.find((s) => s.symbol === active);
    return info ? `${info.base}/${info.quote}` : active;
  }, [allSymbols, active]);

  const tvSymbol = `${tvPrefix(exchange)}:${active}`;
  const change = ticker?.priceChangePercent ?? 0;
  const up = change >= 0;

  return (
    <div className="flex h-screen w-full flex-col bg-background text-foreground">
      {/* Header */}
      <header className="flex items-center gap-4 border-b border-border bg-card/60 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-primary/15 p-1.5 text-primary">
            <TerminalSquare className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight">Quant Terminal</h1>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Pro crypto analysis</p>
          </div>
        </div>

        <ExchangeSelect value={exchange} onChange={setExchange} />

        <div className="ml-1 hidden items-center gap-2 md:flex">
          <span className="pulse-dot" />
          <span className="text-xs text-muted-foreground">Live</span>
        </div>

        {ticker && (
          <div className="ml-auto flex items-center gap-4">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{pretty}</div>
              <div className="num text-base font-bold">{fmtPrice(ticker.lastPrice)}</div>
            </div>
            <div className={cn("num rounded-md px-2 py-1 text-sm font-semibold", up ? "bg-bull/15 text-bull" : "bg-bear/15 text-bear")}>
              {fmtPct(change)}
            </div>
            <div className="hidden text-right md:block">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">24h H/L</div>
              <div className="num text-xs">
                {fmtPrice(ticker.highPrice)} / {fmtPrice(ticker.lowPrice)}
              </div>
            </div>
          </div>
        )}

        <Button size="sm" variant="ghost" onClick={() => setTick((t) => t + 1)} disabled={loading}>
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
        </Button>
      </header>

      {/* Body */}
      <div className="grid flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:grid-cols-[260px_minmax(0,1fr)_360px]">
        <Watchlist
          exchange={exchange}
          symbols={watch}
          active={active}
          onSelect={setActive}
          onAdd={(s) => {
            if (!watch.includes(s)) setWatch([...watch, s]);
            setActive(s);
          }}
          onRemove={(s) => setWatch(watch.filter((x) => x !== s))}
        />

        {/* Center: chart */}
        <main className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TimeframeBar value={tf} onChange={setTf} />
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
                <Activity className="h-3.5 w-3.5" />
                Auto-refresh 30s
              </div>
              <Button
                size="sm"
                variant="default"
                onClick={() => setTick((t) => t + 1)}
                disabled={loading}
                className="gap-1.5"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                {loading ? "Updating analysis…" : "Refresh Analysis"}
              </Button>
            </div>
          </div>
          <div className="min-h-[420px] flex-1">
            <TradingViewChart symbol={tvSymbol} interval={tvInterval(tf)} />
          </div>
        </main>

        {/* Right: analysis */}
        <aside className="flex min-w-0 flex-col gap-3 overflow-y-auto pr-1">
          {analysis ? (
            <>
              <SpotTradeCard plan={analysis.spot} price={analysis.price} />
              <TradeSetupCard setup={analysis.setup} price={analysis.price} />
              <MTFSummary rows={mtf} />
              <AnalysisPanel analysis={analysis} pair={pretty} />
            </>
          ) : (
            <div className="panel flex h-40 items-center justify-center text-sm text-muted-foreground">
              {loading ? "Updating analysis…" : "Select a pair to begin."}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default Index;
