import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Plus, X, Star } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { SymbolInfo, Ticker24h } from "@/lib/binance";
import { getSymbols, getManyTickers, exchangeLabel, type ExchangeId } from "@/lib/exchanges";
import { fmtPct, fmtPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  exchange: ExchangeId;
  symbols: string[];
  active: string;
  onSelect: (s: string) => void;
  onAdd: (s: string) => void;
  onRemove: (s: string) => void;
}

export function Watchlist({ exchange, symbols, active, onSelect, onAdd, onRemove }: Props) {
  const [all, setAll] = useState<SymbolInfo[]>([]);
  const [query, setQuery] = useState("");
  const [tickers, setTickers] = useState<Record<string, Ticker24h>>({});
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAll([]);
    getSymbols(exchange).then(setAll).catch(() => setAll([]));
  }, [exchange]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Refresh tickers periodically
  useEffect(() => {
    let active = true;
    async function load() {
      if (symbols.length === 0) {
        setTickers({});
        return;
      }
      try {
        const ts = await getManyTickers(exchange, symbols);
        if (!active) return;
        const map: Record<string, Ticker24h> = {};
        for (const t of ts) map[t.symbol] = t;
        setTickers(map);
      } catch {
        /* ignore */
      }
    }
    load();
    const id = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [symbols, exchange]);

  const suggestions = useMemo(() => {
    const q = query.trim().toUpperCase().replace("/", "");
    if (!q) return [];
    return all
      .filter((s) => s.symbol.includes(q) || s.base.includes(q))
      .filter((s) => ["USDT", "USDC", "BTC", "ETH", "FDUSD", "BUSD"].includes(s.quote))
      .slice(0, 12);
  }, [query, all]);

  const pretty = (sym: string) => {
    const info = all.find((s) => s.symbol === sym);
    return info ? `${info.base}/${info.quote}` : sym;
  };

  return (
    <aside className="panel flex h-full flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border p-3">
        <Star className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold tracking-wide">Watchlist</h2>
        <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
          {exchangeLabel(exchange)}
        </span>
        <span className="ml-auto rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground num">
          {symbols.length}
        </span>
      </div>

      <div ref={wrapRef} className="relative p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Search BTC, ETH, SOL…"
            className="h-9 pl-9 font-mono text-sm"
          />
        </div>
        {open && suggestions.length > 0 && (
          <div className="absolute left-3 right-3 z-30 mt-1 max-h-72 overflow-auto rounded-lg border border-border bg-popover shadow-xl animate-fade-in">
            {suggestions.map((s) => {
              const already = symbols.includes(s.symbol);
              return (
                <button
                  key={s.symbol}
                  onClick={() => {
                    onAdd(s.symbol);
                    setQuery("");
                    setOpen(false);
                  }}
                  disabled={already}
                  className={cn(
                    "flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-secondary",
                    already && "opacity-50",
                  )}
                >
                  <span className="font-mono">
                    <span className="text-foreground">{s.base}</span>
                    <span className="text-muted-foreground">/{s.quote}</span>
                  </span>
                  {already ? (
                    <span className="text-xs text-muted-foreground">added</span>
                  ) : (
                    <Plus className="h-4 w-4 text-primary" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto px-2 pb-2">
        {symbols.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm text-muted-foreground">
            Search and add a pair to start.
          </div>
        ) : (
          <ul className="space-y-1">
            {symbols.map((sym) => {
              const t = tickers[sym];
              const isActive = sym === active;
              const change = t?.priceChangePercent ?? 0;
              const up = change >= 0;
              return (
                <li key={sym}>
                  <button
                    onClick={() => onSelect(sym)}
                    className={cn(
                      "group flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-2 text-left transition-all",
                      "hover:border-border hover:bg-secondary/60",
                      isActive && "border-primary/40 bg-secondary",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-sm font-semibold">{pretty(sym)}</div>
                      <div className="num text-xs text-muted-foreground">
                        {t ? fmtPrice(t.lastPrice) : "—"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "num rounded px-1.5 py-0.5 text-xs font-medium",
                          up ? "bg-bull/15 text-bull" : "bg-bear/15 text-bear",
                        )}
                      >
                        {fmtPct(change)}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 opacity-0 group-hover:opacity-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(sym);
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
