import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EXCHANGES, type ExchangeId } from "@/lib/exchanges";
import { Building2 } from "lucide-react";

interface Props {
  value: ExchangeId;
  onChange: (v: ExchangeId) => void;
}

export function ExchangeSelect({ value, onChange }: Props) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as ExchangeId)}>
      <SelectTrigger className="h-8 w-[130px] gap-1.5 text-xs">
        <Building2 className="h-3.5 w-3.5 text-primary" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {EXCHANGES.map((e) => (
          <SelectItem key={e.id} value={e.id} className="text-xs">
            {e.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
