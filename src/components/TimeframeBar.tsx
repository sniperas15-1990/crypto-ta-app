import { cn } from "@/lib/utils";

const TFS = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type Timeframe = (typeof TFS)[number];

interface Props {
  value: Timeframe;
  onChange: (v: Timeframe) => void;
}

export function TimeframeBar({ value, onChange }: Props) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
      {TFS.map((tf) => (
        <button
          key={tf}
          onClick={() => onChange(tf)}
          className={cn(
            "rounded-md px-3 py-1 text-xs font-medium transition-all",
            value === tf
              ? "bg-primary text-primary-foreground shadow"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tf.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export const TIMEFRAMES = TFS;
