import { Link } from "react-router-dom";
import { Copy, DoorOpen, FileText } from "lucide-react";
import { Badge, Button, Card, EmptyState, statusTone } from "@/components/ui";
import { useLanguages } from "@/stores/languages";
import { toast } from "@/stores/toast";
import { formatDateTime } from "@/lib/utils";
import type { Interview, Role } from "@shared/types";

export const copyText = async (text: string, okMsg = "Copied to clipboard") => {
  try { await navigator.clipboard.writeText(text); toast.success(okMsg); }
  catch { toast.error("Could not copy automatically. Select and copy the text manually."); }
};

export function InterviewList({ interviews, role, empty }: { interviews: Interview[]; role: Role; empty: string }) {
  const langLabel = useLanguages((s) => s.label);
  if (interviews.length === 0) return <EmptyState title={empty} />;
  return (
    <Card className="divide-y divide-border">
      {interviews.map((i) => {
        const who = role === "interviewer" ? (i.candidate?.name ?? i.candidateEmail ?? "No candidate yet") : `Interviewer: ${i.interviewer?.name ?? "—"}`;
        const joinable = i.status === "scheduled" || i.status === "live";
        return (
          <div key={i.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{i.title}</span>
                <Badge tone={statusTone(i.status)}>{i.status}</Badge>
                {role === "candidate" && !i.candidateAssigned && <Badge tone="warn">invitation</Badge>}
              </div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                {who} · {formatDateTime(i.scheduledAt ?? i.createdAt)} · {i.durationMinutes} min · {langLabel(i.language)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {role === "interviewer" && i.inviteUrl && i.status === "scheduled" && (
                <Button variant="ghost" size="sm" onClick={() => copyText(i.inviteUrl!, "Invite link copied")}><Copy className="h-3.5 w-3.5" />Invite</Button>
              )}
              {joinable && (
                <Link to={role === "candidate" && !i.candidateAssigned ? `/join/${i.roomId}` : `/interviews/${i.roomId}/room`}>
                  <Button size="sm"><DoorOpen className="h-3.5 w-3.5" />{i.status === "live" ? "Enter room" : role === "candidate" && !i.candidateAssigned ? "Accept" : "Open room"}</Button>
                </Link>
              )}
              {i.status === "completed" && (
                <Link to={`/interviews/${i.roomId}/report`}><Button variant="outline" size="sm"><FileText className="h-3.5 w-3.5" />{role === "interviewer" ? "Report" : "Feedback"}</Button></Link>
              )}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
