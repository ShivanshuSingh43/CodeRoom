import { Link, useParams } from "react-router-dom";
import { Badge, Card, EmptyState, ErrorState, PageLoading } from "@/components/ui";
import { ActivityPanel } from "@/features/monitoring/ActivityPanel";
import { CATEGORIES, EvaluationForm, type InterviewerEvaluation } from "@/features/evaluation/EvaluationForm";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useLanguages } from "@/stores/languages";
import { formatDateTime, formatDuration } from "@/lib/utils";
import type { ActivityEvent, ActivitySummary, Interview, Language, Problem, RunSummary } from "@shared/types";

interface Submission { id: string; language: Language; sourceCode: string; submittedAt: string; results: RunSummary }
interface Report {
  interview: Interview; problems: Problem[]; submissions: Submission[]; finalCode: string; language: Language;
  hints: { text: string; at: string }[];
  evaluation: (InterviewerEvaluation & { summary?: { durationSeconds?: number; testsPassed?: number; testsTotal?: number } }) | null;
  activity: { events: ActivityEvent[]; summary: ActivitySummary };
}

const Tile = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <Card className="p-4"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-lg font-semibold">{value}</div></Card>
);

export default function ReportPage() {
  const { roomId = "" } = useParams();
  const { user } = useAuth();
  return user?.role === "interviewer" ? <InterviewerReport roomId={roomId} /> : <CandidateFeedback roomId={roomId} />;
}

function InterviewerReport({ roomId }: { roomId: string }) {
  const langLabel = useLanguages((s) => s.label);
  const { data, error, loading, reload, setData } = useAsync(() => api<Report>(`/interviews/${roomId}/report`), [roomId]);
  if (loading) return <PageLoading />;
  if (error || !data) return <ErrorState message={error ?? "Report unavailable"} onRetry={reload} />;
  const { interview: i, evaluation: ev, submissions, activity } = data;
  const last = submissions[submissions.length - 1];
  const done = i.status === "completed";

  return (
    <div className="space-y-6">
      <div>
        <Link to="/interviews" className="text-xs text-muted-foreground hover:text-foreground">← History</Link>
        <h1 className="mt-1 text-xl font-semibold">{i.title}</h1>
        <p className="text-sm text-muted-foreground">{i.candidate?.name ?? i.candidateEmail ?? "No candidate"} · {formatDateTime(i.startedAt ?? i.createdAt)} · {langLabel(data.language)}</p>
      </div>
      {!done && <Card className="border-warn/40 p-4 text-sm text-warn">This interview is {i.status}. The evaluation opens after it has ended.</Card>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Duration" value={ev?.summary?.durationSeconds ? formatDuration(ev.summary.durationSeconds) : "—"} />
        <Tile label="Tests passed (last submission)" value={last ? `${last.results.passed}/${last.results.total}` : "No submission"} />
        <Tile label="Hints given" value={data.hints.length} />
        <Tile label="Attention level" value={<Badge tone={{ low: "success", moderate: "warn", elevated: "danger" }[activity.summary.attentionLevel] as "success"}>{activity.summary.attentionLevel}</Badge>} />
      </div>

      <section className="space-y-2"><h2 className="text-sm font-medium text-muted-foreground">Problems</h2>
        {data.problems.length === 0 ? <p className="text-sm text-muted-foreground">No problems were assigned.</p> : (
          <div className="flex flex-wrap gap-2">{data.problems.map((p) => <Badge key={p.id} tone="primary">{p.title}</Badge>)}</div>)}
      </section>

      <section className="space-y-2"><h2 className="text-sm font-medium text-muted-foreground">Final code</h2>
        <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-card p-4 font-mono text-xs">{data.finalCode || "(empty)"}</pre>
      </section>

      <section className="space-y-2"><h2 className="text-sm font-medium text-muted-foreground">Submissions</h2>
        {submissions.length === 0 ? <EmptyState title="The candidate did not submit" hint="Run results during the interview are not stored; only submissions are." /> : (
          <Card className="divide-y divide-border">
            {[...submissions].reverse().map((s) => (
              <details key={s.id} className="p-4 text-sm">
                <summary className="flex cursor-pointer items-center gap-3">
                  <Badge tone={s.results.passed === s.results.total ? "success" : "danger"}>{s.results.passed}/{s.results.total}</Badge>
                  <span>{formatDateTime(s.submittedAt)}</span><span className="text-muted-foreground">{langLabel(s.language)} · hidden {s.results.hiddenPassed}/{s.results.hiddenTotal}</span>
                </summary>
                {s.results.compileError && <pre className="mt-3 whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs text-danger">{s.results.compileError}</pre>}
                <ul className="mt-3 space-y-1 text-xs">{s.results.cases.map((c, k) => <li key={k} className="flex gap-2"><span className={c.passed ? "text-success" : "text-danger"}>{c.passed ? "✓" : "✗"}</span><span>{c.label}</span><span className="text-muted-foreground">{c.status}{c.timeMs != null ? ` · ${c.timeMs} ms` : ""}</span></li>)}</ul>
                <pre className="mt-3 max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-xs">{s.sourceCode}</pre>
              </details>
            ))}
          </Card>
        )}
      </section>

      <section className="space-y-2"><h2 className="text-sm font-medium text-muted-foreground">Activity</h2>
        <Card className="p-4"><ActivityPanel events={activity.events} summary={activity.summary} candidateName={i.candidate?.name} monitoring={i.settings.monitoringEnabled} /></Card>
      </section>

      {data.hints.length > 0 && (
        <section className="space-y-2"><h2 className="text-sm font-medium text-muted-foreground">Hints</h2>
          <Card className="divide-y divide-border">{data.hints.map((h, k) => <div key={k} className="p-3 text-sm"><p className="whitespace-pre-wrap">{h.text}</p><p className="text-xs text-muted-foreground">{formatDateTime(h.at)}</p></div>)}</Card></section>
      )}

      {done && ev && (
        <EvaluationForm key={ev.status + String(ev.sharedWithCandidate)} roomId={i.roomId} initial={ev} onSaved={(e) => setData({ ...data, evaluation: { ...data.evaluation!, ...e } })} />
      )}
    </div>
  );
}

interface CandidateEval { ratings: Record<string, number | null>; overallRating: number | null; feedback: string; summary: { durationSeconds: number; language: string; testsPassed: number; testsTotal: number } }

function CandidateFeedback({ roomId }: { roomId: string }) {
  const { data, error, loading, reload } = useAsync(() => api<{ evaluation: CandidateEval }>(`/evaluations/${roomId}`), [roomId]);
  if (loading) return <PageLoading />;
  if (error) {
    return (
      <div className="space-y-3">
        <Link to="/dashboard" className="text-xs text-muted-foreground hover:text-foreground">← Dashboard</Link>
        <EmptyState title="No feedback has been shared yet" hint="Your interviewer decides whether and when to share their evaluation. Check back later." />
        <button className="text-xs text-muted-foreground underline" onClick={reload}>Refresh</button>
      </div>
    );
  }
  const e = data!.evaluation;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div><Link to="/dashboard" className="text-xs text-muted-foreground hover:text-foreground">← Dashboard</Link><h1 className="mt-1 text-xl font-semibold">Interview feedback</h1></div>
      <div className="grid grid-cols-3 gap-3">
        <Tile label="Overall" value={e.overallRating ? `${e.overallRating}/5` : "—"} />
        <Tile label="Tests passed" value={`${e.summary.testsPassed}/${e.summary.testsTotal}`} />
        <Tile label="Duration" value={e.summary.durationSeconds ? formatDuration(e.summary.durationSeconds) : "—"} />
      </div>
      <Card className="divide-y divide-border">
        {CATEGORIES.map(([k, label]) => <div key={k} className="flex items-center justify-between px-4 py-2.5 text-sm"><span>{label}</span><span className="tabular-nums text-muted-foreground">{e.ratings[k] ? `${e.ratings[k]}/5` : "—"}</span></div>)}
      </Card>
      <Card className="p-4"><h2 className="mb-2 text-sm font-medium">Written feedback</h2><p className="whitespace-pre-wrap text-sm">{e.feedback || "No written feedback was provided."}</p></Card>
    </div>
  );
}