import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { InterviewList } from "@/components/InterviewList";
import { Button, Card, ErrorState, Input, PageLoading } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { toast } from "@/stores/toast";
import { formatDateTime } from "@/lib/utils";
import type { Interview } from "@shared/types";

interface InterviewerStats { role: "interviewer"; total: number; upcoming: number; live: number; completed: number; averageScore: number | null; ratedCount: number }
interface CandidateStats { role: "candidate"; upcoming: number; pendingInvitations: number; live: number; completed: number; performance: { roomId: string; title: string; date: string; overallRating: number | null; testsPassed: number; testsTotal: number }[] }

const Stat = ({ label, value, hint }: { label: string; value: string | number; hint?: string }) => (
  <Card className="p-4">
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
  </Card>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2"><h2 className="text-sm font-medium text-muted-foreground">{title}</h2>{children}</section>
);

/** Accepts a bare room id or a full invite URL. */
export function parseInvite(input: string): { roomId: string; code?: string } | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const u = new URL(text);
    const m = u.pathname.match(/\/join\/([^/]+)/);
    if (m) return { roomId: m[1]!, code: u.searchParams.get("code") ?? undefined };
  } catch { /* not a URL */ }
  return /^[a-z0-9-]{3,40}$/i.test(text) ? { roomId: text } : null;
}

export default function Dashboard() {
  const { user } = useAuth();
  const stats = useAsync(() => api<{ stats: InterviewerStats | CandidateStats }>("/stats"), []);
  const list = useAsync(() => api<{ interviews: Interview[] }>("/interviews"), []);
  const navigate = useNavigate();
  const [roomInput, setRoomInput] = useState("");

  if (stats.loading || list.loading) return <PageLoading />;
  if (stats.error || list.error) return <ErrorState message={(stats.error ?? list.error)!} onRetry={() => { void stats.reload(); void list.reload(); }} />;

  const interviews = list.data!.interviews;
  const s = stats.data!.stats;
  const by = (...st: string[]) => interviews.filter((i) => st.includes(i.status));

  const go = (e: FormEvent) => {
    e.preventDefault();
    const p = parseInvite(roomInput);
    if (!p) return toast.error("Enter a room ID or the full invite link");
    navigate(`/join/${p.roomId}${p.code ? `?code=${p.code}` : ""}`);
  };

  if (s.role === "interviewer") {
    return (
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div><h1 className="text-xl font-semibold">Welcome, {user?.name}</h1><p className="text-sm text-muted-foreground">Your interviews at a glance.</p></div>
          <Link to="/interviews/new"><Button><Plus className="h-4 w-4" />New interview</Button></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Total interviews" value={s.total} />
          <Stat label="Upcoming" value={s.upcoming} hint={s.live ? `${s.live} live now` : undefined} />
          <Stat label="Completed" value={s.completed} />
          <Stat label="Average score" value={s.averageScore != null ? s.averageScore.toFixed(1) : "—"} hint={s.ratedCount ? `${s.ratedCount} rated of 5` : "No ratings yet"} />
        </div>
        {by("live").length > 0 && <Section title="Live now"><InterviewList interviews={by("live")} role="interviewer" empty="" /></Section>}
        <Section title="Upcoming"><InterviewList interviews={by("scheduled")} role="interviewer" empty="Nothing scheduled. Create an interview to get an invite link." /></Section>
        <Section title="Recently completed"><InterviewList interviews={by("completed").slice(0, 5)} role="interviewer" empty="Completed interviews and their reports appear here." /></Section>
      </div>
    );
  }

  const pending = interviews.filter((i) => !i.candidateAssigned && i.status === "scheduled");
  return (
    <div className="space-y-8">
      <div><h1 className="text-xl font-semibold">Welcome, {user?.name}</h1><p className="text-sm text-muted-foreground">Join an interview or review your feedback.</p></div>
      <Card className="p-4">
        <form onSubmit={go} className="flex flex-col gap-2 sm:flex-row">
          <Input value={roomInput} onChange={(e) => setRoomInput(e.target.value)} placeholder="Paste a room ID or invite link" aria-label="Room ID or invite link" />
          <Button type="submit" className="sm:w-32">Join room</Button>
        </form>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Upcoming" value={s.upcoming} />
        <Stat label="Pending invitations" value={s.pendingInvitations} />
        <Stat label="Live now" value={s.live} />
        <Stat label="Completed" value={s.completed} />
      </div>
      {by("live").filter((i) => i.candidateAssigned).length > 0 && <Section title="Active interview"><InterviewList interviews={by("live").filter((i) => i.candidateAssigned)} role="candidate" empty="" /></Section>}
      {pending.length > 0 && <Section title="Pending invitations"><InterviewList interviews={pending} role="candidate" empty="" /></Section>}
      <Section title="Upcoming"><InterviewList interviews={interviews.filter((i) => i.candidateAssigned && i.status === "scheduled")} role="candidate" empty="No upcoming interviews. Ask your interviewer for an invite link." /></Section>
      <Section title="Completed"><InterviewList interviews={by("completed")} role="candidate" empty="Completed interviews and shared feedback appear here." /></Section>
      <Section title="Performance history">
        {s.performance.length === 0 ? (
          <p className="text-sm text-muted-foreground">Appears once an interviewer shares an evaluation with you.</p>
        ) : (
          <Card className="divide-y divide-border">
            {s.performance.map((p) => (
              <Link key={p.roomId} to={`/interviews/${p.roomId}/report`} className="flex items-center justify-between p-3 text-sm hover:bg-muted/40">
                <span>{p.title}<span className="ml-2 text-xs text-muted-foreground">{formatDateTime(p.date)}</span></span>
                <span className="tabular-nums text-muted-foreground">{p.testsPassed}/{p.testsTotal} tests · {p.overallRating ?? "—"}/5</span>
              </Link>
            ))}
          </Card>
        )}
      </Section>
    </div>
  );
}
