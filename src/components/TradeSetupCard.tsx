import type { TradeSetup } from "@/lib/analysis";
import { fmtPct, fmtPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Crosshair, ShieldAlert, Target, TrendingUp } from "lucide-react";

interface Props {
  setup: TradeSetup;
  price: number;
}

export function TradeSetupCard({ setup, price }: Props) {
  const isLong = setup.side === "LONG";
  const isShort = setup.side === "SHORT";
  const sideTone = isLong ? "bg-bull/15 text-bull border-bull/30" : isShort ? "bg-bear/15 text-bear border-bear/30" : "bg-muted text-muted-foreground border-border";
  const confTone =
    setup.confidence === "High" ? "bg-bull/15 text-bull" :
    setup.confidence === "Medium" ? "bg-warning/15 text-warning" :
    "bg-muted text-muted-foreground";

  const pctFromPrice = (target: number) => ((target - price) / price) * 100;

  return (
    <div className="panel overflow-hidden">
      <div
        className={cn("flex items-center justify-between border-b border-border px-4 py-3")}
        style={{ background: isLong ? "var(--gradient-bull)" : isShort ? "var(--gradient-bear)" : undefined }}
      >
        <div className="flex items-center gap-2">
          <span className={cn("rounded-md border px-2 py-0.5 text-xs font-bold tracking-wide", sideTone)}>
            {setup.side}
          </span>
          <span className="text-xs text-muted-foreground">{setup.type}</span>
        </div>
        <span className={cn("rounded px-2 py-0.5 text-xs font-semibold", confTone)}>
          {setup.confidence} confidence
        </span>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        <Stat icon={<Crosshair className="h-3 w-3" />} label="Entry" value={fmtPrice(setup.entry)} sub={fmtPct(pctFromPrice(setup.entry))} />
        <Stat icon={<ShieldAlert className="h-3 w-3" />} label="Stop" value={fmtPrice(setup.stop)} sub={fmtPct(pctFromPrice(setup.stop))} tone="bear" />
        <Stat icon={<TrendingUp className="h-3 w-3" />} label="R:R" value={`1 : ${setup.rr.toFixed(2)}`} sub={`TP2 basis`} />
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        {setup.tps.map((tp, i) => (
          <Stat
            key={i}
            icon={<Target className="h-3 w-3" />}
            label={`TP${i + 1}`}
            value={fmtPrice(tp)}
            sub={fmtPct(pctFromPrice(tp))}
            tone="bull"
          />
        ))}
      </div>

      <div className="p-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Reasoning
        </div>
        {setup.reasoning.length === 0 ? (
          <p className="text-sm text-muted-foreground">No actionable signal yet — wait for confirmation.</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {setup.reasoning.map((r, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 flex-none rounded-full bg-primary" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone?: "bull" | "bear";
}) {
  return (
    <div className="px-3 py-2.5">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <div className="num text-base font-semibold">{value}</div>
      {sub && (
        <div className={cn("num text-xs", tone === "bull" ? "text-bull" : tone === "bear" ? "text-bear" : "text-muted-foreground")}>
          {sub}
        </div>
      )}
    </div>
  );
}
