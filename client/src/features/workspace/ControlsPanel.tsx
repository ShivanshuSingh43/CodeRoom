import { useEffect, useRef, useState } from "react";
import { Copy, Lock, LockOpen, Replace, Send } from "lucide-react";
import { copyText } from "@/components/InterviewList";
import { Badge, Button, Modal, Textarea, Toggle, difficultyTone } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import type { Problem } from "@shared/types";
import type { Room } from "./useRoom";

type Actions = ReturnType<typeof import("./useRoom").useRoom>["actions"];

export function ControlsPanel({ room, roomId, actions }: { room: Room; roomId: string; actions: Actions }) {
  const i = room.interview!;
  const live = i.status === "live";
  const [hint, setHint] = useState("");
  const [picking, setPicking] = useState(false);

  const sendHint = async () => { if (!hint.trim()) return; await actions.sendHint(hint.trim()); setHint(""); };

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Editor</h3>
        <Toggle label="Lock editor (nobody but you can type)" checked={i.settings.editorLocked} disabled={!live} onChange={(v) => (v ? actions.lock() : actions.unlock())} />
        <Toggle label="Candidate can edit" checked={i.settings.candidateCanEdit} disabled={!live} onChange={(v) => actions.setCandidateCanEdit(v)} />
        <Toggle label="Ask candidate to stay fullscreen" checked={i.settings.requireFullscreen} disabled={!i.settings.monitoringEnabled} onChange={(v) => actions.setRequireFullscreen(v)} />
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{i.settings.editorLocked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}{i.settings.editorLocked ? "Locked" : "Unlocked"}{!i.settings.candidateCanEdit && " · candidate is read-only"}</div>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Problem</h3>
        <div className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{room.problem?.title ?? "None selected"}</span><Button variant="outline" size="sm" onClick={() => setPicking(true)}><Replace className="h-3.5 w-3.5" />Change</Button></div>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Send a hint</h3>
        <Textarea value={hint} onChange={(e) => setHint(e.target.value)} maxLength={1000} placeholder="Visible to the candidate and recorded in the report" className="min-h-[64px] text-xs" aria-label="Hint" />
        <Button size="sm" variant="secondary" disabled={!live || !hint.trim()} onClick={sendHint}><Send className="h-3.5 w-3.5" />Send hint</Button>
      </section>

      {i.inviteUrl && !i.candidateAssigned && (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Invitation</h3>
          <Button variant="outline" size="sm" onClick={() => copyText(i.inviteUrl!, "Invite link copied")}><Copy className="h-3.5 w-3.5" />Copy invite link</Button>
        </section>
      )}

      <Notes roomId={roomId} />
      {picking && <ProblemPicker current={room.problem?.id} onPick={async (id) => { await actions.changeProblem(id); setPicking(false); }} onClose={() => setPicking(false)} />}
    </div>
  );
}

function Notes({ roomId }: { roomId: string }) {
  const { data } = useAsync(() => api<{ notes: string }>(`/interviews/${roomId}/notes`), [roomId]);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const loaded = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { if (data && !loaded.current) { loaded.current = true; setText(data.notes); } }, [data]);
  const change = (v: string) => {
    setText(v); setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await api(`/interviews/${roomId}/notes`, { method: "PUT", body: { notes: v } }); setState("saved"); } catch { setState("error"); }
    }, 800);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Private notes</h3>
        <span className="text-[11px] text-muted-foreground" aria-live="polite">{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Not saved — retrying on next edit" : "Only you can see these"}</span></div>
      <Textarea value={text} onChange={(e) => change(e.target.value)} className="min-h-[120px] text-xs" aria-label="Private notes" />
    </section>
  );
}

function ProblemPicker({ current, onPick, onClose }: { current?: string; onPick: (id: string) => void; onClose: () => void }) {
  const { data, loading } = useAsync(() => api<{ problems: Problem[] }>("/problems"), []);
  return (
    <Modal open onClose={onClose} title="Change problem">
      <p className="mb-3 text-xs text-muted-foreground">The candidate's code is kept unless they have not started typing.</p>
      <div className="max-h-80 space-y-1 overflow-y-auto">
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {data?.problems.map((p) => (
          <button key={p.id} disabled={p.id === current} onClick={() => onPick(p.id)} className="flex w-full items-center justify-between rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-40">
            <span>{p.title}</span><Badge tone={difficultyTone(p.difficulty)}>{p.difficulty}</Badge>
          </button>
        ))}
      </div>
    </Modal>
  );
}
