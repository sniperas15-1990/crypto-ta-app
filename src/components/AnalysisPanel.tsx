import type { Analysis } from "@/lib/analysis";
import { fmtPct, fmtPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Activity, BarChart3, GitBranch, Layers, LineChart, TrendingDown, TrendingUp, Waves } from "lucide-react";

interface Props {
  analysis: Analysis;
  pair: string;
}

function Pill({ tone, children }: { tone: "bull" | "bear" | "neutral" | "warning"; children: React.ReactNode }) {
  const map = {
    bull: "bg-bull/15 text-bull",
    bear: "bg-bear/15 text-bear",
    neutral: "bg-muted text-muted-foreground",
    warning: "bg-warning/15 text-warning",
  };
  return <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", map[tone])}>{children}</span>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 py-1.5 last:border-0 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="num">{children}</span>
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="panel p-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {title}
      </div>
      <div>{children}</div>
    </div>
  );
}

export function AnalysisPanel({ analysis, pair }: Props) {
  const a = analysis;
  const trendTone = a.trend === "Bullish" ? "bull" : a.trend === "Bearish" ? "bear" : "neutral";
  const stackTone = a.ma.stack === "bullish" ? "bull" : a.ma.stack === "bearish" ? "bear" : "neutral";
  const macdTone = a.macd.cross === "bullish" ? "bull" : a.macd.cross === "bearish" ? "bear" : "neutral";
  const rsiTone = a.rsiState === "Overbought" ? "bear" : a.rsiState === "Oversold" ? "bull" : "neutral";

  return (
    <div className="space-y-3">
      <div className="panel p-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">{pair}</div>
            <div className="num text-2xl font-bold tracking-tight">{fmtPrice(a.price)}</div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Pill tone={trendTone}>{a.trend}</Pill>
            <Pill tone="neutral">{a.phase}</Pill>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {a.bos && <Pill tone={trendTone}>BOS</Pill>}
          {a.choch && <Pill tone="warning">CHOCH</Pill>}
          {a.bb.squeeze && <Pill tone="warning">BB Squeeze</Pill>}
          {a.volume.spike && <Pill tone="warning">Volume Spike</Pill>}
          {a.divergence !== "none" && (
            <Pill tone={a.divergence === "bullish" ? "bull" : "bear"}>
              {a.divergence === "bullish" ? "Bull Div" : "Bear Div"}
            </Pill>
          )}
        </div>
      </div>

      <Section icon={<Activity className="h-3.5 w-3.5" />} title="Indicators">
        <Row label="RSI (14)">
          <span className="flex items-center gap-2">
            <span>{a.rsi.toFixed(1)}</span>
            <Pill tone={rsiTone}>{a.rsiState}</Pill>
          </span>
        </Row>
        <Row label="MACD">
          <span className="flex items-center gap-2">
            <span className={cn(a.macd.hist >= 0 ? "text-bull" : "text-bear")}>
              {a.macd.hist >= 0 ? "+" : ""}
              {a.macd.hist.toFixed(4)}
            </span>
            {a.macd.cross !== "none" && <Pill tone={macdTone}>{a.macd.cross}</Pill>}
          </span>
        </Row>
        <Row label="MA Stack">
          <Pill tone={stackTone}>{a.ma.stack}</Pill>
        </Row>
        <Row label="SMA 20 / 50">
          {fmtPrice(a.ma.sma20)} / {fmtPrice(a.ma.sma50)}
        </Row>
        <Row label="EMA 200">{fmtPrice(a.ma.ema200)}</Row>
        <Row label="Bollinger">
          {fmtPrice(a.bb.lower)} – {fmtPrice(a.bb.upper)}
        </Row>
        <Row label="ATR (14)">{fmtPrice(a.atr)}</Row>
        <Row label="Volume / Avg20">
          {a.volume.current.toFixed(0)} / {a.volume.avg20.toFixed(0)}
        </Row>
      </Section>

      <Section icon={<Layers className="h-3.5 w-3.5" />} title="Key Levels">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 flex items-center gap-1 text-xs text-bear">
              <TrendingDown className="h-3 w-3" /> Resistance
            </div>
            {a.resistance.length === 0 ? (
              <div className="text-xs text-muted-foreground">—</div>
            ) : (
              <ul className="space-y-1">
                {a.resistance.map((r, i) => (
                  <li key={i} className="num flex justify-between text-sm">
                    <span>{fmtPrice(r.price)}</span>
                    <span className="text-xs text-muted-foreground">×{r.strength}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1 text-xs text-bull">
              <TrendingUp className="h-3 w-3" /> Support
            </div>
            {a.support.length === 0 ? (
              <div className="text-xs text-muted-foreground">—</div>
            ) : (
              <ul className="space-y-1">
                {[...a.support].reverse().map((r, i) => (
                  <li key={i} className="num flex justify-between text-sm">
                    <span>{fmtPrice(r.price)}</span>
                    <span className="text-xs text-muted-foreground">×{r.strength}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <Section icon={<LineChart className="h-3.5 w-3.5" />} title="Fibonacci Retracement">
        <div className="grid grid-cols-2 gap-x-4 text-sm">
          {Object.entries(a.fib.levels).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-border/60 py-1 last:border-0">
              <span className="text-muted-foreground">{k}</span>
              <span className="num">{fmtPrice(v)}</span>
            </div>
          ))}
        </div>
      </Section>

      {a.fvgs.length > 0 && (
        <Section icon={<Waves className="h-3.5 w-3.5" />} title="Fair Value Gaps">
          <ul className="space-y-1 text-sm">
            {a.fvgs.map((f, i) => (
              <li key={i} className="flex items-center justify-between">
                <Pill tone={f.direction === "bullish" ? "bull" : "bear"}>{f.direction}</Pill>
                <span className="num">
                  {fmtPrice(f.price[0])} – {fmtPrice(f.price[1])}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {a.patterns.length > 0 && (
        <Section icon={<BarChart3 className="h-3.5 w-3.5" />} title="Chart Patterns">
          <div className="flex flex-wrap gap-1.5">
            {a.patterns.map((p) => (
              <Pill key={p} tone="warning">{p}</Pill>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

export function MTFSummary({ rows }: { rows: { interval: string; trend: string; rsi: number; phase: string }[] }) {
  return (
    <div className="panel p-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <GitBranch className="h-3.5 w-3.5" /> Multi-Timeframe
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="text-left font-normal">TF</th>
            <th className="text-left font-normal">Trend</th>
            <th className="text-right font-normal">RSI</th>
            <th className="text-right font-normal">Phase</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const tone = r.trend === "Bullish" ? "text-bull" : r.trend === "Bearish" ? "text-bear" : "text-muted-foreground";
            return (
              <tr key={r.interval} className="border-t border-border/60">
                <td className="py-1.5 font-mono">{r.interval.toUpperCase()}</td>
                <td className={cn("py-1.5", tone)}>{r.trend}</td>
                <td className="num py-1.5 text-right">{isFinite(r.rsi) ? r.rsi.toFixed(0) : "—"}</td>
                <td className="py-1.5 text-right text-muted-foreground">{r.phase}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function fmtPctPrice(_a: number) { return fmtPct(_a); }
