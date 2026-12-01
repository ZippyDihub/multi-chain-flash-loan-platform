import { CheckCircle2, CircleDashed, Clock, Loader2, Send, TimerOff, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ExecutionStatus, SimulationOutcome } from "@/types/database";

const EXEC: Record<ExecutionStatus, { label: string; tone: "neutral" | "primary" | "success" | "warning" | "danger" | "info"; icon: React.ComponentType<{ className?: string }> }> = {
  prepared: { label: "Prepared", tone: "neutral", icon: CircleDashed },
  submitted: { label: "Submitted", tone: "info", icon: Send },
  confirmed: { label: "Confirmed", tone: "success", icon: CheckCircle2 },
  reverted: { label: "Reverted", tone: "danger", icon: XCircle },
  failed: { label: "Failed", tone: "danger", icon: XCircle },
  expired: { label: "Expired", tone: "neutral", icon: TimerOff },
};

/** Execution status derived from verified chain data (see services/executions). */
export function TransactionStatusBadge({ status }: { status: ExecutionStatus }) {
  const s = EXEC[status];
  const Icon = status === "submitted" ? Loader2 : s.icon;
  return (
    <Badge tone={s.tone}>
      <Icon className={status === "submitted" ? "animate-spin" : undefined} />
      {s.label}
    </Badge>
  );
}

const SIM: Record<SimulationOutcome, { label: string; tone: "success" | "danger" | "warning" | "neutral" }> = {
  profitable: { label: "Profitable (estimated)", tone: "success" },
  unprofitable: { label: "Unprofitable", tone: "danger" },
  unavailable: { label: "Unavailable", tone: "warning" },
  error: { label: "Error", tone: "danger" },
};

export function SimulationBadge({ outcome }: { outcome: SimulationOutcome | null | undefined }) {
  if (!outcome)
    return (
      <Badge tone="neutral">
        <Clock />
        Not simulated
      </Badge>
    );
  const s = SIM[outcome];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export type DataLabel = "live" | "estimated" | "simulated" | "approximate" | "realized" | "submitted" | "confirmed";

const LABEL: Record<DataLabel, { text: string; tone: "primary" | "neutral" | "info" | "success" | "warning" }> = {
  live: { text: "Live quote", tone: "primary" },
  estimated: { text: "Estimated", tone: "neutral" },
  simulated: { text: "Simulated", tone: "info" },
  approximate: { text: "Approximate", tone: "warning" },
  realized: { text: "Realized", tone: "success" },
  submitted: { text: "Submitted", tone: "info" },
  confirmed: { text: "Confirmed", tone: "success" },
};

/** Small label clarifying the provenance of a number. */
export function DataLabelBadge({ label }: { label: DataLabel }) {
  const l = LABEL[label];
  return (
    <Badge tone={l.tone} className="px-1.5 py-0 text-[11px]">
      {l.text}
    </Badge>
  );
}
