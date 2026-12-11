import { Badge } from "@/components/ui";
import { cn, formatTime } from "@/lib/utils";
import type { ActivityEvent, ActivitySummary } from "@shared/types";

const dot: Record<string, string> = { info: "bg-muted-foreground/50", low: "bg-primary", medium: "bg-warn", high: "bg-danger" };
const levelTone = { low: "success", moderate: "warn", elevated: "danger" } as const;

const Chip = ({ label, n }: { label: string; n: number }) => (
  <div className="rounded-md bg-muted px-2 py-1.5"><div className="text-lg font-semibold leading-none tabular-nums">{n}</div><div className="mt-1 text-[10px] text-muted-foreground">{label}</div></div>
);

export function ActivityPanel({ events, summary, candidateName, monitoring }: { events: ActivityEvent[]; summary: ActivitySummary | null; candidateName?: string; monitoring: boolean }) {
  if (!monitoring) return <p className="text-xs text-muted-foreground">Activity monitoring is turned off for this interview.</p>;
  const c = summary?.counts ?? {};
  const sorted = [...events].sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp));
  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-md border border-border p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium">Attention level</span>
          <Badge tone={levelTone[summary?.attentionLevel ?? "low"]}>{summary?.attentionLevel ?? "low"} · {summary?.attentionScore ?? 0}</Badge>
        </div>
        <div className="grid grid-cols-4 gap-1.5 text-center">
          <Chip label="tab switches" n={c.tab_hidden ?? 0} />
          <Chip label="focus lost" n={c.window_blur ?? 0} />
          <Chip label="pastes" n={c.paste ?? 0} />
          <Chip label="fullscreen exits" n={c.fullscreen_exited ?? 0} />
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">{summary?.disclaimer ?? "Browser events only. They are context to review with the candidate, not evidence of misconduct."}</p>
      </div>
      {sorted.length === 0 ? <p className="text-xs text-muted-foreground">No events yet{candidateName ? ` for ${candidateName}` : ""}.</p> : (
        <ol className="space-y-1.5" aria-label="Activity timeline">
          {sorted.map((e) => (
            <li key={e.id} className="flex items-start gap-2 text-xs">
              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", dot[e.severity])} aria-label={`${e.severity} severity`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>{e.label}</span>
                  {e.kind === "inferred" && <Badge tone="warn">inferred</Badge>}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formatTime(e.timestamp)}{e.metadata?.length ? ` · ${e.metadata.length} chars${e.metadata.lines ? `, ${e.metadata.lines} lines` : ""}` : ""}{e.metadata?.count ? ` · ${e.metadata.count} switches` : ""}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
