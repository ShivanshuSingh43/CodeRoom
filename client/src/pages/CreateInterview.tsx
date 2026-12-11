import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/components/InterviewList";
import { Badge, Button, Card, Field, Input, Select, Textarea, Toggle, difficultyTone } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { api, errorMessage } from "@/services/api";
import { useLanguages } from "@/stores/languages";
import { cn } from "@/lib/utils";
import type { Difficulty, Interview, Language, Problem } from "@shared/types";

export default function CreateInterview() {
  const navigate = useNavigate();
  const problems = useAsync(() => api<{ problems: Problem[] }>("/problems"), []);
  const { list, configured, loaded } = useLanguages();
  const languageOptions = configured ? list.filter((l) => l.executable) : list;
  const [f, setF] = useState({
    title: "", description: "", candidateEmail: "", durationMinutes: 45, difficulty: "medium" as Difficulty,
    language: "python" as Language, scheduledAt: "", monitoringEnabled: true, requireFullscreen: false,
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Interview | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (loaded && languageOptions.length > 0 && !languageOptions.some((l) => l.key === f.language)) {
      set("language", languageOptions[0]!.key);
    }
  }, [loaded, languageOptions, f.language]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await api<{ interview: Interview }>("/interviews", {
        method: "POST",
        body: {
          title: f.title, description: f.description, candidateEmail: f.candidateEmail || undefined,
          durationMinutes: Number(f.durationMinutes), difficulty: f.difficulty, language: f.language,
          scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : undefined,
          problemIds: picked,
          settings: { monitoringEnabled: f.monitoringEnabled, requireFullscreen: f.requireFullscreen },
        },
      });
      setCreated(res.interview);
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  if (created) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="flex items-center gap-2 text-success"><Check className="h-5 w-5" /><h1 className="text-xl font-semibold text-foreground">Interview created</h1></div>
        <Card className="space-y-4 p-5">
          <div><div className="text-xs text-muted-foreground">Room ID</div><div className="font-mono text-lg">{created.roomId}</div></div>
          <div>
            <div className="mb-1 text-xs text-muted-foreground">Invitation link (share only with your candidate)</div>
            <div className="flex gap-2"><Input readOnly value={created.inviteUrl} onFocus={(e) => e.currentTarget.select()} aria-label="Invitation link" /><Button variant="outline" onClick={() => copyText(created.inviteUrl!, "Invite link copied")}><Copy className="h-4 w-4" />Copy</Button></div>
            {created.candidateEmail && <p className="mt-2 text-xs text-muted-foreground">Only {created.candidateEmail} can claim this invitation. Email delivery is not built in; send the link yourself.</p>}
          </div>
          <div className="flex gap-2"><Button onClick={() => navigate(`/interviews/${created.roomId}/room`)}>Open room</Button><Link to="/dashboard"><Button variant="ghost">Back to dashboard</Button></Link></div>
        </Card>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-6">
      <div><h1 className="text-xl font-semibold">New interview</h1><p className="text-sm text-muted-foreground">Creates a room and a private invitation link.</p></div>
      <Card className="space-y-4 p-5">
        <Field label="Title" htmlFor="title"><Input id="title" required minLength={3} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Backend engineer, round 1" /></Field>
        <Field label="Description" htmlFor="desc"><Textarea id="desc" value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Candidate email (optional)" htmlFor="email" hint="Restricts the invitation to this address"><Input id="email" type="email" value={f.candidateEmail} onChange={(e) => set("candidateEmail", e.target.value)} /></Field>
          <Field label="Date and time (optional)" htmlFor="when"><Input id="when" type="datetime-local" value={f.scheduledAt} onChange={(e) => set("scheduledAt", e.target.value)} /></Field>
          <Field label="Duration (minutes)" htmlFor="dur"><Input id="dur" type="number" min={5} max={240} value={f.durationMinutes} onChange={(e) => set("durationMinutes", Number(e.target.value))} /></Field>
          <Field label="Difficulty" htmlFor="diff"><Select id="diff" value={f.difficulty} onChange={(e) => set("difficulty", e.target.value as Difficulty)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></Select></Field>
          <Field label="Starting language" htmlFor="lang"><Select id="lang" value={f.language} onChange={(e) => set("language", e.target.value as Language)}>{languageOptions.length > 0 ? languageOptions.map((l) => <option key={l.key} value={l.key}>{l.label}</option>) : <option value={f.language}>{f.language}</option>}</Select></Field>
        </div>
      </Card>
      <Card className="space-y-3 p-5">
        <div><h2 className="text-sm font-medium">Problems</h2><p className="text-xs text-muted-foreground">The first selected problem opens first. You can change problems during the interview.</p></div>
        {problems.loading ? <p className="text-sm text-muted-foreground">Loading problems…</p> : problems.error ? <p className="text-sm text-danger">{problems.error}</p> : (
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {problems.data!.problems.length === 0 && <p className="text-sm text-muted-foreground">No problems yet. Run <code className="font-mono">npm run seed</code> on the server.</p>}
            {problems.data!.problems.map((p) => (
              <button type="button" key={p.id} onClick={() => toggle(p.id)} aria-pressed={picked.includes(p.id)}
                className={cn("flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm", picked.includes(p.id) ? "border-primary bg-primary/10" : "border-border hover:bg-muted")}>
                <span>{picked.includes(p.id) && <span className="mr-2 font-mono text-xs text-primary">#{picked.indexOf(p.id) + 1}</span>}{p.title}</span>
                <Badge tone={difficultyTone(p.difficulty)}>{p.difficulty}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="text-sm font-medium">Monitoring</h2>
        <Toggle label="Report browser activity (tab switches, focus, copy/paste, fullscreen)" checked={f.monitoringEnabled} onChange={(v) => set("monitoringEnabled", v)} />
        <Toggle label="Ask the candidate to stay in fullscreen" checked={f.requireFullscreen} onChange={(v) => set("requireFullscreen", v)} disabled={!f.monitoringEnabled} />
        <p className="text-xs text-muted-foreground">The candidate is shown a notice and must acknowledge it before joining. Only the interview tab can be observed.</p>
      </Card>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end"><Button type="submit" loading={busy}>Create interview</Button></div>
    </form>
  );
}
