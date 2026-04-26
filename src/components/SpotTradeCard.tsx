import type { SpotPlan } from "@/lib/analysis";
import { fmtPct, fmtPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Coins, Layers, ShieldAlert, Target, TrendingUp, Wallet } from "lucide-react";

interface Props {
  plan: SpotPlan;
  price: number;
}

export function SpotTradeCard({ plan, price }: Props) {
  const actionTone =
    plan.action === "Buy" ? "bg-bull/15 text-bull border-bull/30" :
    plan.action === "Sell" ? "bg-bear/15 text-bear border-bear/30" :
    plan.action === "Hold" ? "bg-primary/15 text-primary border-primary/30" :
    "bg-warning/15 text-warning border-warning/30";

  const confTone =
    plan.confidence === "High" ? "bg-bull/15 text-bull" :
    plan.confidence === "Medium" ? "bg-warning/15 text-warning" :
    "bg-muted text-muted-foreground";

  const pctFromPrice = (target: number) => ((target - price) / price) * 100;
  const avgEntry = plan.dca.reduce((s, d) => s + d.price * d.allocPct, 0) / 100;

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-border bg-card/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-primary/15 p-1.5 text-primary">
            <Coins className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold tracking-wide">SPOT TRADE MODE</div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{plan.horizon} horizon · no leverage</div>
          </div>
        </div>
        <span className={cn("rounded-md border px-2.5 py-1 text-xs font-bold tracking-wide", actionTone)}>
          {plan.action.toUpperCase()}
        </span>
      </div>

      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</span>
        <span className={cn("rounded px-2 py-0.5 text-xs font-semibold", confTone)}>{plan.confidence}</span>
      </div>

      {/* Buy Zone */}
      <div className="border-b border-border px-4 py-3">
        <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
          <Wallet className="h-3 w-3" /> Suggested Buy Zone
        </div>
        <div className="num text-base font-semibold">
          {fmtPrice(plan.buyZone[0])} <span className="text-muted-foreground">—</span> {fmtPrice(plan.buyZone[1])}
        </div>
        <div className="num text-xs text-muted-foreground">
          Avg entry plan: {fmtPrice(avgEntry)} ({fmtPct(pctFromPrice(avgEntry))})
        </div>
      </div>

      {/* DCA Ladder */}
      <div className="border-b border-border px-4 py-3">
        <div className="mb-2 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
          <Layers className="h-3 w-3" /> DCA / Capital Allocation
        </div>
        <div className="space-y-1.5">
          {plan.dca.map((d, i) => (
            <div key={i} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  {d.allocPct}%
                </span>
                <span className="text-xs text-muted-foreground">{d.label}</span>
              </div>
              <div className="num font-semibold">{fmtPrice(d.price)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* TPs */}
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        {plan.tps.map((tp, i) => (
          <div key={i} className="px-3 py-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
              <Target className="h-3 w-3" /> TP{i + 1}
            </div>
            <div className="num text-sm font-semibold">{fmtPrice(tp)}</div>
            <div className="num text-xs text-bull">{fmtPct(pctFromPrice(tp))}</div>
          </div>
        ))}
      </div>

      {/* Stop + RR */}
      <div className="grid grid-cols-2 divide-x divide-border border-b border-border">
        <div className="px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            <ShieldAlert className="h-3 w-3" /> Stop Loss (optional)
          </div>
          <div className="num text-sm font-semibold">{fmtPrice(plan.stop)}</div>
          <div className="num text-xs text-bear">{fmtPct(pctFromPrice(plan.stop))}</div>
        </div>
        <div className="px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            <TrendingUp className="h-3 w-3" /> Risk : Reward
          </div>
          <div className="num text-sm font-semibold">1 : {plan.rr.toFixed(2)}</div>
          <div className="text-xs text-muted-foreground">TP2 basis</div>
        </div>
      </div>

      {/* Reasoning */}
      <div className="p-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Why this plan
        </div>
        {plan.reasoning.length === 0 ? (
          <p className="text-sm text-muted-foreground">No clear edge — wait for confirmation before adding.</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {plan.reasoning.map((r, i) => (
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
