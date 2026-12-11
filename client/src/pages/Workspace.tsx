import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ChevronLeft, FileText, Maximize, PanelLeft, PanelRight, Play, PlayCircle, Send, Square, Wand2 } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels";
import { Badge, Button, Card, ConfirmDialog, ErrorState, PageLoading, Select, Spinner, statusTone } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CodeEditor, type EditorHandle } from "@/features/editor/CodeEditor";
import { ActivityPanel } from "@/features/monitoring/ActivityPanel";
import { useCandidateMonitoring } from "@/features/monitoring/useCandidateMonitoring";
import { VideoPanel } from "@/features/video/VideoPanel";
import { ControlsPanel } from "@/features/workspace/ControlsPanel";
import { OutputConsole } from "@/features/workspace/OutputConsole";
import { ProblemView } from "@/features/workspace/ProblemView";
import { useRoom } from "@/features/workspace/useRoom";
import { useAsync } from "@/hooks/useAsync";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useLanguages } from "@/stores/languages";
import { toast } from "@/stores/toast";
import { cn } from "@/lib/utils";
import type { Interview, Language } from "@shared/types";

/* ------------------------------------------------------------------ gate */

export default function Workspace() {
  const { roomId = "" } = useParams();
  const { user } = useAuth();
  const info = useAsync(() => api<{ interview: Interview }>(`/interviews/${roomId}`), [roomId]);
  const [consented, setConsented] = useState(false);

  if (info.loading) return <PageLoading />;
  if (info.error || !info.data) {
    return (
      <div className="grid min-h-full place-items-center p-4">
        <div className="w-full max-w-md space-y-3">
          <ErrorState message={`${info.error ?? "Interview not found"}. If you were invited, open your invitation link again.`} onRetry={info.reload} />
          <Link to="/dashboard" className="block text-center text-xs text-muted-foreground hover:text-foreground">Back to dashboard</Link>
        </div>
      </div>
    );
  }
  const i = info.data.interview;
  if (user!.role === "candidate" && i.settings.monitoringEnabled && !consented) {
    return <ConsentGate interview={i} onAccept={() => setConsented(true)} />;
  }
  return <RoomView roomId={roomId} consent={consented} />;
}

function ConsentGate({ interview, onAccept }: { interview: Interview; onAccept: () => void }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="grid min-h-full place-items-center p-4">
      <Card className="w-full max-w-lg space-y-4 p-6">
        <div><h1 className="text-lg font-semibold">{interview.title}</h1><p className="text-sm text-muted-foreground">with {interview.interviewer?.name ?? "your interviewer"} · {interview.durationMinutes} minutes</p></div>
        <div className="space-y-2 rounded-md border border-warn/40 bg-warn/5 p-3 text-sm">
          <p className="font-medium">Before you join: this interview reports browser activity</p>
          <p className="text-muted-foreground">The interviewer will see, in real time, when you:</p>
          <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
            <li>switch browser tabs or minimise the window</li><li>click away so this window loses focus</li>
            <li>copy or paste inside the code editor (only the size, never the content)</li><li>enter or leave fullscreen</li>
          </ul>
          <p className="text-muted-foreground">It <span className="text-foreground">cannot</span> see other applications, other devices, your screen, or what you type outside the editor, and these events do not prove anything on their own.</p>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={ok} onChange={(e) => setOk(e.target.checked)} />I understand and agree to this monitoring for the duration of this interview.</label>
        <div className="flex justify-between"><Link to="/dashboard"><Button variant="ghost">Leave</Button></Link><Button disabled={!ok} onClick={onAccept}>Join interview</Button></div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ timer */

function Countdown({ startedAt, minutes, live }: { startedAt: string | null; minutes: number; live: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!live) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  if (!live || !startedAt) return <span className="tabular-nums text-muted-foreground">{minutes} min</span>;
  const left = Math.round((new Date(startedAt).getTime() + minutes * 60_000 - now) / 1000);
  const abs = Math.abs(left);
  const text = `${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  return <span className={cn("font-mono tabular-nums", left < 0 ? "text-danger" : left < 300 ? "text-warn" : "")} aria-label="Time remaining">{left < 0 ? `+${text}` : text}</span>;
}

/* ------------------------------------------------------------------ room */

function RoomView({ roomId, consent }: { roomId: string; consent: boolean }) {
  const { room, actions, me } = useRoom(roomId, consent);
  const isInterviewer = me.role === "interviewer";
  const desktop = useMediaQuery("(min-width: 1024px)");
  const [stdin, setStdin] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [mobileTab, setMobileTab] = useState<"problem" | "code" | "room">("code");
  const [sideTab, setSideTab] = useState<"video" | "activity" | "controls" | "hints">("video");
  const handle = useRef<EditorHandle | null>(null);
  const leftRef = useRef<ImperativePanelHandle>(null);
  const rightRef = useRef<ImperativePanelHandle>(null);
  const { list: catalogLanguages, configured: runnerConfigured, loaded: languagesLoaded, label: langLabel, get: getLang } = useLanguages();

  const i = room.interview;
  const live = i?.status === "live";
  const settings = i?.settings;
  const canEdit = room.phase === "ready" && live && room.connected && (isInterviewer || (!settings?.editorLocked && settings?.candidateCanEdit !== false));
  const monitoring = !isInterviewer && !!live && !!settings?.monitoringEnabled && room.connected;
  const { fullscreen, enterFullscreen } = useCandidateMonitoring(monitoring, (t) => actions.emitActivity(t));
  const candidate = room.participants.find((p) => p.role === "candidate");
  const others = room.participants.filter((p) => p.userId !== me.id);
  const flagged = room.activity.filter((e) => e.severity === "medium" || e.severity === "high").length;

  if (room.phase === "connecting") {
    return <div className="grid h-full place-items-center"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner />Joining the room…</div></div>;
  }
  if (room.phase === "failed" || !i) {
    return (
      <div className="grid min-h-full place-items-center p-4"><div className="w-full max-w-md space-y-3">
        <ErrorState message={room.failure?.message ?? "Could not join the room"} />
        <Link to="/dashboard" className="block text-center text-xs text-muted-foreground hover:text-foreground">Back to dashboard</Link></div></div>
    );
  }
  if (room.phase === "ended") {
    const reason = room.endReason === "time_expired" ? "The time limit was reached." : room.endReason === "cancelled" ? "This interview was cancelled." : "";
    return (
      <div className="grid min-h-full place-items-center p-4">
        <Card className="w-full max-w-md space-y-4 p-6 text-center">
          <h1 className="text-lg font-semibold">This interview has ended</h1>
          <p className="text-sm text-muted-foreground">{reason} {isInterviewer ? "A report with the final code, test results and activity summary is ready for your evaluation." : "Thank you. If the interviewer shares feedback, you will find it under your completed interviews."}</p>
          <div className="flex justify-center gap-2">
            {isInterviewer && <Link to={`/interviews/${roomId}/report`}><Button><FileText className="h-4 w-4" />Open report</Button></Link>}
            <Link to="/dashboard"><Button variant={isInterviewer ? "outline" : "primary"}>Back to dashboard</Button></Link>
          </div>
        </Card>
      </div>
    );
  }

  const availableLanguages = runnerConfigured ? catalogLanguages.filter((l) => l.executable) : catalogLanguages;
  const problemLangs = room.problem?.supportedLanguages?.length ? new Set(room.problem.supportedLanguages) : null;
  const selectableLanguages = problemLangs
    ? availableLanguages.filter((l) => problemLangs.has(l.key))
    : availableLanguages;
  const dropdownLanguages = selectableLanguages.some((l) => l.key === room.language)
    ? selectableLanguages
    : [{ key: room.language, label: langLabel(room.language) }, ...selectableLanguages];
  const currentLangInfo = getLang(room.language);
  const currentLangUnavailable = languagesLoaded && runnerConfigured && (!currentLangInfo || !currentLangInfo.executable);
  const unavailableRunTitle = `${langLabel(room.language)} is not available on this server's code runner.`;
  const busy = room.running || !live || !room.connected;
  const languageDisabledReason = canEdit
    ? undefined
    : !room.connected
      ? "Reconnecting…"
      : !live
        ? "Available once the interview has started"
        : settings?.editorLocked
          ? "The interviewer has locked the editor"
          : settings?.candidateCanEdit === false
            ? "The editor is read-only for you"
            : undefined;

  /* ---- sections ---- */
  const problemNode = (
    <div className="h-full overflow-y-auto p-4">
      {room.problem ? <ProblemView problem={room.problem} showComplexity={isInterviewer} /> : (
        <p className="text-sm text-muted-foreground">{isInterviewer ? "No problem selected. Use Controls → Change to pick one." : "The interviewer has not selected a problem yet."}</p>
      )}
    </div>
  );

  const waiting = !live && (
    <div className="absolute inset-0 z-10 grid place-items-center bg-background/70 backdrop-blur-[1px]">
      <div className="max-w-xs space-y-3 rounded-lg border border-border bg-card p-5 text-center text-sm">
        {isInterviewer ? (
          <>
            <p className="font-medium">Ready when you are</p>
            <p className="text-xs text-muted-foreground">{candidate ? `${candidate.name} is in the room.` : i.candidateAssigned ? "Your candidate has not joined yet." : "No candidate has joined yet. Share the invite link."}</p>
            <Button onClick={actions.start}><PlayCircle className="h-4 w-4" />Start interview</Button>
          </>
        ) : (<><Spinner className="mx-auto" /><p className="font-medium">Waiting for the interviewer to start</p><p className="text-xs text-muted-foreground">The editor opens as soon as they begin.</p></>)}
      </div>
    </div>
  );

  const editorNode = (
    <div className="relative h-full">
      {waiting}
      <CodeEditor value={room.code} language={room.language} readOnly={!canEdit} onChange={actions.updateCode} handle={handle}
        onPaste={isInterviewer ? undefined : (m) => monitoring && actions.emitActivity("paste", m)}
        onCopy={isInterviewer ? undefined : (m) => monitoring && actions.emitActivity("copy", m)} />
    </div>
  );

  const consoleNode = <OutputConsole runs={room.runs} running={room.running} stdin={stdin} onStdin={setStdin} />;

  const sideTabs = isInterviewer
    ? ([["video", "Video"], ["activity", `Activity${flagged ? ` (${flagged})` : ""}`], ["controls", "Controls"]] as const)
    : ([["video", "Video"], ["hints", `Hints${room.hints.length ? ` (${room.hints.length})` : ""}`]] as const);
  const sideNode = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-1 border-b border-border px-2" role="tablist">
        {sideTabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={sideTab === k} onClick={() => setSideTab(k)}
            className={cn("px-2.5 py-2 text-xs font-medium", sideTab === k ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground")}>{label}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {/* All tabs stay mounted (just hidden) so the video call survives switching tabs. */}
        <div className={sideTab === "video" ? "" : "hidden"}><VideoPanel roomId={roomId} /></div>
        {isInterviewer && <div className={sideTab === "activity" ? "" : "hidden"}><ActivityPanel events={room.activity} summary={room.summary} candidateName={candidate?.name ?? i.candidate?.name} monitoring={!!settings?.monitoringEnabled} /></div>}
        {isInterviewer && <div className={sideTab === "controls" ? "" : "hidden"}><ControlsPanel room={room} roomId={roomId} actions={actions} /></div>}
        {!isInterviewer && (
          <div className={sideTab === "hints" ? "space-y-2" : "hidden"}>
            {room.hints.length === 0 ? <p className="text-xs text-muted-foreground">Hints from your interviewer appear here.</p> : room.hints.map((h, k) => (
              <div key={k} className="rounded-md bg-muted p-2.5 text-sm"><p className="whitespace-pre-wrap">{h.text}</p><p className="mt-1 text-[11px] text-muted-foreground">{new Date(h.at).toLocaleTimeString()}</p></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const banners = (
    <>
      {!room.connected && <div role="status" className="flex items-center gap-2 bg-warn/15 px-4 py-1.5 text-xs text-warn"><Spinner className="h-3 w-3" />Connection lost. Reconnecting… your latest edits will sync when you are back.</div>}
      {!isInterviewer && live && settings?.editorLocked && <div role="status" className="bg-warn/15 px-4 py-1.5 text-xs text-warn">The interviewer has locked the editor. You can still run your code.</div>}
      {!isInterviewer && live && !settings?.editorLocked && settings?.candidateCanEdit === false && <div role="status" className="bg-warn/15 px-4 py-1.5 text-xs text-warn">The editor is read-only for you right now.</div>}
      {monitoring && settings?.requireFullscreen && !fullscreen && (
        <div role="alert" className="flex items-center justify-between gap-2 bg-danger/15 px-4 py-1.5 text-xs text-danger">
          <span className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" />Your interviewer asked you to stay in fullscreen. Leaving fullscreen is reported.</span>
          <Button size="sm" variant="outline" onClick={() => void enterFullscreen()}><Maximize className="h-3.5 w-3.5" />Enter fullscreen</Button>
        </div>
      )}
      {monitoring && <div className="bg-muted/50 px-4 py-1 text-[11px] text-muted-foreground">Browser activity monitoring is on for this interview.</div>}
    </>
  );

  const format = async () => {
    const ok = await handle.current?.format();
    if (!ok) toast.info(`The browser editor has no formatter for ${langLabel(room.language)}. Indentation and brackets are handled as you type.`);
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2">
        <Link to="/dashboard" aria-label="Leave room to dashboard"><Button variant="ghost" size="icon"><ChevronLeft className="h-4 w-4" /></Button></Link>
        <div className="min-w-0"><div className="flex items-center gap-2"><h1 className="truncate text-sm font-semibold">{i.title}</h1><Badge tone={statusTone(i.status)}>{i.status}</Badge></div>
          <div className="text-[11px] text-muted-foreground">{others.length ? `${others.map((p) => p.name).join(", ")} in the room` : "Only you are here"}</div></div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Countdown startedAt={i.startedAt} minutes={i.durationMinutes} live={!!live} />
          <Select className="h-8 w-32 text-xs" value={room.language} disabled={!canEdit} title={languageDisabledReason} onChange={(e) => actions.setLanguage(e.target.value as Language)} aria-label="Language">
            {dropdownLanguages.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
          </Select>
          <Button variant="ghost" size="sm" onClick={format} disabled={!canEdit}><Wand2 className="h-3.5 w-3.5" />Format</Button>
          <Button variant="secondary" size="sm" disabled={busy || currentLangUnavailable} title={currentLangUnavailable ? unavailableRunTitle : undefined} onClick={() => actions.run(stdin)}><Play className="h-3.5 w-3.5" />Run</Button>
          {!isInterviewer && <Button size="sm" disabled={busy || currentLangUnavailable} title={currentLangUnavailable ? unavailableRunTitle : undefined} loading={room.running} onClick={actions.submit}><Send className="h-3.5 w-3.5" />Submit</Button>}
          {isInterviewer && i.status === "scheduled" && <Button size="sm" onClick={actions.start}><PlayCircle className="h-3.5 w-3.5" />Start</Button>}
          {isInterviewer && live && <Button size="sm" variant="danger" onClick={() => setConfirmEnd(true)}><Square className="h-3.5 w-3.5" />End</Button>}
          {desktop && (
            <>
              <Button variant="ghost" size="icon" aria-label="Toggle problem panel" onClick={() => (leftRef.current?.isCollapsed() ? leftRef.current.expand() : leftRef.current?.collapse())}><PanelLeft className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" aria-label="Toggle side panel" onClick={() => (rightRef.current?.isCollapsed() ? rightRef.current.expand() : rightRef.current?.collapse())}><PanelRight className="h-4 w-4" /></Button>
            </>
          )}
          <ThemeToggle />
        </div>
      </header>
      {banners}

      <div className="min-h-0 flex-1">
        {desktop ? (
          <PanelGroup direction="horizontal" autoSaveId="coderoom-ws-h">
            <Panel ref={leftRef} id="problem" order={1} defaultSize={26} minSize={16} collapsible collapsedSize={0}>{problemNode}</Panel>
            <PanelResizeHandle className="w-1 bg-border transition-colors hover:bg-primary/60 data-[resize-handle-active]:bg-primary" />
            <Panel id="center" order={2} minSize={30}>
              <PanelGroup direction="vertical" autoSaveId="coderoom-ws-v">
                <Panel id="editor" order={1} defaultSize={68} minSize={25}>{editorNode}</Panel>
                <PanelResizeHandle className="h-1 bg-border transition-colors hover:bg-primary/60 data-[resize-handle-active]:bg-primary" />
                <Panel id="console" order={2} defaultSize={32} minSize={10} collapsible collapsedSize={0}>{consoleNode}</Panel>
              </PanelGroup>
            </Panel>
            <PanelResizeHandle className="w-1 bg-border transition-colors hover:bg-primary/60 data-[resize-handle-active]:bg-primary" />
            <Panel ref={rightRef} id="side" order={3} defaultSize={26} minSize={18} collapsible collapsedSize={0}>{sideNode}</Panel>
          </PanelGroup>
        ) : (
          <div className="flex h-full flex-col">
            <div className="flex shrink-0 border-b border-border" role="tablist">
              {([["problem", "Problem"], ["code", "Code"], ["room", "Room"]] as const).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={mobileTab === k} onClick={() => setMobileTab(k)} className={cn("flex-1 py-2 text-sm", mobileTab === k ? "border-b-2 border-primary font-medium" : "text-muted-foreground")}>{l}</button>
              ))}
            </div>
            <div className="min-h-0 flex-1">
              <div className={cn("h-full", mobileTab !== "problem" && "hidden")}>{problemNode}</div>
              <div className={cn("flex h-full flex-col", mobileTab !== "code" && "hidden")}><div className="min-h-0 flex-[2]">{editorNode}</div><div className="min-h-0 flex-1 border-t border-border">{consoleNode}</div></div>
              <div className={cn("h-full", mobileTab !== "room" && "hidden")}>{sideNode}</div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog open={confirmEnd} title="End the interview?" confirmLabel="End interview" danger
        body="The editor closes for both of you and a report is generated. This cannot be undone."
        onClose={() => setConfirmEnd(false)} onConfirm={() => { setConfirmEnd(false); void actions.end(); }} />
    </div>
  );
}
