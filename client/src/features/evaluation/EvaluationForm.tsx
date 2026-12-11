import { useState } from "react";
import { Button, Card, Field, Select, Textarea, Toggle } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { toast } from "@/stores/toast";
import { cn } from "@/lib/utils";
import type { Recommendation } from "@shared/types";

export const CATEGORIES = [
  ["problemSolving", "Problem-solving ability"], ["dsaKnowledge", "DSA knowledge"], ["correctness", "Code correctness"],
  ["codeQuality", "Code quality"], ["timeComplexity", "Time complexity"], ["spaceComplexity", "Space complexity"], ["communication", "Communication"],
] as const;
type CatKey = (typeof CATEGORIES)[number][0];

export interface InterviewerEvaluation {
  status: "draft" | "submitted";
  ratings: Partial<Record<CatKey, number | null>>;
  overallRating: number | null;
  recommendation: Recommendation;
  interviewerNotes: string;
  feedback: string;
  sharedWithCandidate: boolean;
}

const RECS: [Recommendation, string][] = [["strong_hire", "Strong hire"], ["hire", "Hire"], ["undecided", "Undecided"], ["no_hire", "No hire"], ["strong_no_hire", "Strong no hire"]];

function Rating({ label, value, onChange }: { label: string; value: number | null | undefined; onChange: (v: number | null) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-sm">{label}</span>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5`} onClick={() => onChange(value === n ? null : n)}
            className={cn("h-7 w-7 rounded-md border text-xs tabular-nums transition-colors", value === n ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>{n}</button>
        ))}
      </div>
    </div>
  );
}

export function EvaluationForm({ roomId, initial, onSaved }: { roomId: string; initial: InterviewerEvaluation; onSaved: (e: InterviewerEvaluation) => void }) {
  const [f, setF] = useState<InterviewerEvaluation>(initial);
  const [busy, setBusy] = useState<"draft" | "submitted" | null>(null);
  const setRating = (k: CatKey, v: number | null) => setF((s) => ({ ...s, ratings: { ...s.ratings, [k]: v } }));

  const save = async (status: "draft" | "submitted") => {
    setBusy(status);
    try {
      const res = await api<{ evaluation: InterviewerEvaluation }>(`/evaluations/${roomId}`, {
        method: "PUT",
        body: { ratings: f.ratings, overallRating: f.overallRating, recommendation: f.recommendation, interviewerNotes: f.interviewerNotes, feedback: f.feedback, sharedWithCandidate: f.sharedWithCandidate, status },
      });
      setF(res.evaluation); onSaved(res.evaluation);
      toast.success(status === "submitted" ? "Evaluation finalised" : "Draft saved");
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  return (
    <Card className="space-y-5 p-5">
      <div className="flex items-center justify-between"><h2 className="font-semibold">Evaluation</h2><span className="text-xs text-muted-foreground">{f.status === "submitted" ? "Finalised" : "Draft"}</span></div>
      <div className="divide-y divide-border">
        {CATEGORIES.map(([k, label]) => <Rating key={k} label={label} value={f.ratings[k]} onChange={(v) => setRating(k, v)} />)}
        <Rating label="Overall performance" value={f.overallRating} onChange={(v) => setF((s) => ({ ...s, overallRating: v }))} />
      </div>
      <Field label="Recommendation" htmlFor="rec">
        <Select id="rec" value={f.recommendation} onChange={(e) => setF({ ...f, recommendation: e.target.value as Recommendation })}>{RECS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      </Field>
      <Field label="Private notes" htmlFor="notes" hint="Never shown to the candidate."><Textarea id="notes" value={f.interviewerNotes} onChange={(e) => setF({ ...f, interviewerNotes: e.target.value })} className="min-h-[110px]" /></Field>
      <Field label="Written feedback" htmlFor="fb" hint="Shown to the candidate only if you turn on sharing below."><Textarea id="fb" value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} className="min-h-[110px]" /></Field>
      <div className="space-y-1.5 rounded-md border border-border p-3">
        <Toggle label="Share evaluation with the candidate" checked={f.sharedWithCandidate} onChange={(v) => setF({ ...f, sharedWithCandidate: v })} />
        <p className="text-xs text-muted-foreground">They will see the ratings, overall rating, written feedback and test totals. They will not see your private notes, your recommendation, or the activity log.</p>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" loading={busy === "draft"} disabled={busy !== null} onClick={() => save("draft")}>Save draft</Button>
        <Button loading={busy === "submitted"} disabled={busy !== null} onClick={() => save("submitted")}>Finalise</Button>
      </div>
    </Card>
  );
}
