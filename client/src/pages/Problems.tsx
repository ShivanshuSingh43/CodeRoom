import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageLoading, Select, Textarea, difficultyTone } from "@/components/ui";
import { ProblemView } from "@/features/workspace/ProblemView";
import { useAsync } from "@/hooks/useAsync";
import { api, errorMessage } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { toast } from "@/stores/toast";
import { TOPIC_LABELS } from "@/lib/utils";
import type { Difficulty, Problem } from "@shared/types";

const TOPICS = Object.keys(TOPIC_LABELS);

export default function Problems() {
  const { user } = useAuth();
  const isInterviewer = user?.role === "interviewer";
  const [q, setQ] = useState(""); const [topic, setTopic] = useState(""); const [difficulty, setDifficulty] = useState("");
  const [open, setOpen] = useState<Problem | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Problem | null>(null);
  const { data, error, loading, reload } = useAsync(() => {
    const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(topic ? { topic } : {}), ...(difficulty ? { difficulty } : {}) }).toString();
    return api<{ problems: Problem[] }>(`/problems${qs ? `?${qs}` : ""}`);
  }, [q, topic, difficulty]);

  const remove = async () => {
    if (!deleting) return;
    try { await api(`/problems/${deleting.id}`, { method: "DELETE" }); toast.success("Problem deleted"); setDeleting(null); void reload(); }
    catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Problem library</h1>
        {isInterviewer && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Custom problem</Button>}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Input placeholder="Search by title" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search problems" />
        <Select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic"><option value="">All topics</option>{TOPICS.map((t) => <option key={t} value={t}>{TOPIC_LABELS[t]}</option>)}</Select>
        <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty"><option value="">Any difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></Select>
      </div>
      {loading ? <PageLoading /> : error ? <ErrorState message={error} onRetry={reload} /> : data!.problems.length === 0 ? (
        <EmptyState title="No problems found" hint="Adjust the filters, or run `npm run seed` on the server to load the library." />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {data!.problems.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-3 hover:bg-muted/40">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(p)}>
                <div className="flex items-center gap-2"><span className="truncate font-medium">{p.title}</span>{p.isCustom && <Badge tone="primary">custom</Badge>}</div>
                <div className="mt-1 flex flex-wrap gap-1">{p.topics.map((t) => <Badge key={t}>{TOPIC_LABELS[t] ?? t}</Badge>)}</div>
              </button>
              <Badge tone={difficultyTone(p.difficulty)}>{p.difficulty}</Badge>
              {p.isCustom && <Button variant="ghost" size="icon" aria-label={`Delete ${p.title}`} onClick={() => setDeleting(p)}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          ))}
        </div>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ""} wide>{open && <ProblemView problem={open} />}</Modal>
      <ConfirmDialog open={!!deleting} title="Delete custom problem" body={`Delete "${deleting?.title}"? Past interviews keep their records.`} confirmLabel="Delete" danger onConfirm={remove} onClose={() => setDeleting(null)} />
      {creating && <CreateProblem onClose={() => setCreating(false)} onCreated={() => { setCreating(false); void reload(); }} />}
    </div>
  );
}

function CreateProblem({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [f, setF] = useState({ title: "", description: "", difficulty: "medium" as Difficulty, topics: [] as string[], constraints: "", inputFormat: "", outputFormat: "" });
  const [examples, setExamples] = useState([{ input: "", output: "" }]);
  const [hidden, setHidden] = useState<{ input: string; expectedOutput: string }[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      await api("/problems", { method: "POST", body: {
        ...f, constraints: f.constraints.split("\n").map((s) => s.trim()).filter(Boolean),
        examples: examples.filter((x) => x.input.trim() || x.output.trim()), hiddenTestCases: hidden.filter((x) => x.input.trim()),
      } });
      toast.success("Problem created"); onCreated();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Custom problem" wide>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title"><Input required minLength={3} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Statement"><Textarea required minLength={10} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Difficulty"><Select value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value as Difficulty })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></Select></Field>
          <Field label="Topics (max 5)"><div className="flex flex-wrap gap-1">{TOPICS.map((t) => (
            <button type="button" key={t} aria-pressed={f.topics.includes(t)} onClick={() => setF({ ...f, topics: f.topics.includes(t) ? f.topics.filter((x) => x !== t) : f.topics.length < 5 ? [...f.topics, t] : f.topics })}
              className={`rounded px-1.5 py-0.5 text-[11px] ${f.topics.includes(t) ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>{TOPIC_LABELS[t]}</button>))}</div></Field>
        </div>
        <Field label="Constraints (one per line)"><Textarea value={f.constraints} onChange={(e) => setF({ ...f, constraints: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Input format"><Input value={f.inputFormat} onChange={(e) => setF({ ...f, inputFormat: e.target.value })} /></Field>
          <Field label="Output format"><Input value={f.outputFormat} onChange={(e) => setF({ ...f, outputFormat: e.target.value })} /></Field>
        </div>
        <Pairs title="Examples (shown to the candidate, used by “Run samples”)" rows={examples.map((x) => [x.input, x.output])} labels={["stdin", "expected stdout"]}
          onChange={(rows) => setExamples(rows.map(([input, output]) => ({ input, output })))} />
        <Pairs title="Hidden test cases (never shown; used on submit)" rows={hidden.map((x) => [x.input, x.expectedOutput])} labels={["stdin", "expected stdout"]}
          onChange={(rows) => setHidden(rows.map(([input, expectedOutput]) => ({ input, expectedOutput })))} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Create</Button></div>
      </form>
    </Modal>
  );
}

function Pairs({ title, rows, labels, onChange }: { title: string; rows: string[][]; labels: [string, string]; onChange: (r: string[][]) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between"><span className="text-xs font-medium text-muted-foreground">{title}</span><Button type="button" variant="ghost" size="sm" onClick={() => onChange([...rows, ["", ""]])}><Plus className="h-3 w-3" />Add</Button></div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <Textarea className="min-h-[56px] font-mono text-xs" placeholder={labels[0]} value={r[0]} onChange={(e) => onChange(rows.map((x, j) => (j === i ? [e.target.value, x[1]!] : x)))} />
          <Textarea className="min-h-[56px] font-mono text-xs" placeholder={labels[1]} value={r[1]} onChange={(e) => onChange(rows.map((x, j) => (j === i ? [x[0]!, e.target.value] : x)))} />
          <Button type="button" variant="ghost" size="icon" aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
    </div>
  );
}
