import { useEffect, useRef } from "react";

interface Props {
  symbol: string; // e.g. BINANCE:BTCUSDT
  interval: string; // TradingView interval: "1","5","15","60","240","D"
}

const TF_MAP: Record<string, string> = {
  "1m": "1",
  "5m": "5",
  "15m": "15",
  "1h": "60",
  "4h": "240",
  "1d": "D",
};

export function tvInterval(tf: string) {
  return TF_MAP[tf] ?? "60";
}

declare global {
  interface Window {
    TradingView?: any;
  }
}

let tvScriptLoaded: Promise<void> | null = null;
function loadTvScript(): Promise<void> {
  if (tvScriptLoaded) return tvScriptLoaded;
  tvScriptLoaded = new Promise((resolve, reject) => {
    if (window.TradingView) return resolve();
    const s = document.createElement("script");
    s.src = "https://s3.tradingview.com/tv.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load TradingView"));
    document.head.appendChild(s);
  });
  return tvScriptLoaded;
}

export function TradingViewChart({ symbol, interval }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const containerId = useRef(`tv_${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    let cancelled = false;
    loadTvScript().then(() => {
      if (cancelled || !containerRef.current || !window.TradingView) return;
      containerRef.current.innerHTML = "";
      // eslint-disable-next-line new-cap
      new window.TradingView.widget({
        autosize: true,
        symbol,
        interval,
        timezone: "Etc/UTC",
        theme: "dark",
        style: "1",
        locale: "en",
        toolbar_bg: "#0f1115",
        enable_publishing: false,
        hide_side_toolbar: false,
        allow_symbol_change: false,
        container_id: containerId.current,
        studies: ["RSI@tv-basicstudies", "MACD@tv-basicstudies", "BB@tv-basicstudies"],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [symbol, interval]);

  return (
    <div className="h-full w-full overflow-hidden rounded-lg border border-border bg-card">
      <div ref={containerRef} id={containerId.current} className="h-full w-full" />
    </div>
  );
}
