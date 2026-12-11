import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/services/api";
import { createSocket, emitAck, type AppSocket } from "@/services/socket";
import { useAuth } from "@/stores/auth";
import { toast } from "@/stores/toast";
import type {
  ActivityEvent, ActivitySummary, ClientActivityType, EditorSnapshot, Interview, Language,
  Participant, Problem, Role, RoomState, RunResult, RunSummary,
} from "@shared/types";

export interface RunLog {
  id: number;
  type: "run" | "submission" | "error";
  by: { id: string; name: string; role: Role } | null;
  at: number;
  language?: Language;
  result?: RunResult | RunSummary;
  error?: { code: string; message: string };
}

export interface Room {
  phase: "connecting" | "ready" | "failed" | "ended";
  failure: { code?: string; message: string } | null;
  connected: boolean;
  interview: Interview | null;
  problem: Problem | null;
  participants: Participant[];
  code: string;
  language: Language;
  hints: { text: string; at: string }[];
  activity: ActivityEvent[];
  summary: ActivitySummary | null;
  runs: RunLog[];
  running: boolean;
  endReason: string | null;
}

const EMPTY: Room = {
  phase: "connecting", failure: null, connected: false, interview: null, problem: null, participants: [],
  code: "", language: "python", hints: [], activity: [], summary: null, runs: [], running: false, endReason: null,
};

const EDIT_DEBOUNCE_MS = 250;
let runSeq = 1;

export function useRoom(roomId: string, monitoringConsent: boolean) {
  const token = useAuth((s) => s.token);
  const me = useAuth((s) => s.user)!;
  const [room, setRoom] = useState<Room>(EMPTY);
  const socketRef = useRef<AppSocket | null>(null);

  // Editor sync bookkeeping (refs: handlers must see the latest values without re-subscribing).
  const codeRef = useRef("");
  const langRef = useRef<Language>("python");
  const revRef = useRef(0);
  const pendingRef = useRef(false); // local edits not yet acknowledged by the server
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const roleRef = useRef<Role>(me.role);

  const patch = useCallback((p: Partial<Room> | ((r: Room) => Partial<Room>)) => {
    setRoom((r) => ({ ...r, ...(typeof p === "function" ? p(r) : p) }));
  }, []);
  const patchSettings = useCallback((s: Partial<Interview["settings"]>) => {
    setRoom((r) => (r.interview ? { ...r, interview: { ...r.interview, settings: { ...r.interview.settings, ...s } } } : r));
  }, []);

  /** Applies a server snapshot. A local unsent edit wins over a remote edit (the server is last-writer-wins). */
  const applySnapshot = useCallback((snap: EditorSnapshot) => {
    const isJoin = snap.reason === "join";
    if (!isJoin && snap.revision <= revRef.current) return; // stale or our own echo
    if (snap.reason === "language" || snap.reason === "problem") {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = undefined; }
      pendingRef.current = false;
    }
    const keepLocalCode = pendingRef.current && snap.reason === "edit";
    if (!keepLocalCode) {
      codeRef.current = snap.code;
      revRef.current = snap.revision;
    }
    langRef.current = snap.language;
    patch((r) => ({ language: snap.language, code: keepLocalCode ? r.code : snap.code }));
  }, [patch]);

  const flush = useCallback(async () => {
    timerRef.current = undefined;
    const socket = socketRef.current;
    if (!pendingRef.current || !socket) return;
    pendingRef.current = false;
    try {
      const res = await emitAck<{ revision: number; conflict: boolean }>(socket, "editor:update", {
        code: codeRef.current,
        baseRevision: revRef.current,
        language: langRef.current,
      });
      revRef.current = Math.max(revRef.current, res.revision);
      if (res.conflict) toast.warn("You both edited at the same moment. Your version was kept.");
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "LANGUAGE_MISMATCH") return;
      if (code === "RATE_LIMITED") { // typing very fast: try again shortly
        pendingRef.current = true;
        timerRef.current = setTimeout(() => void flush(), 600);
      } else {
        toast.error((err as Error).message);
        void join(); // resync from the server (e.g. the interviewer just locked the editor)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateCode = useCallback((code: string) => {
    codeRef.current = code;
    pendingRef.current = true;
    patch({ code });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void flush(), EDIT_DEBOUNCE_MS);
  }, [flush, patch]);

  const loadActivity = useCallback(async () => {
    if (roleRef.current !== "interviewer") return;
    try {
      const r = await api<{ events: ActivityEvent[]; summary: ActivitySummary }>(`/interviews/${roomId}/activity`);
      patch((s) => {
        const seen = new Set(r.events.map((e) => e.id));
        return { activity: [...r.events, ...s.activity.filter((e) => !seen.has(e.id))], summary: r.summary };
      });
    } catch { /* the live feed still works without the backlog */ }
  }, [roomId, patch]);

  const join = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket) return;
    try {
      pendingRef.current = false;
      const res = await emitAck<{ state: RoomState }>(socket, "interview:join", { roomId, monitoringConsent });
      const st = res.state;
      codeRef.current = st.editor.code;
      langRef.current = st.editor.language;
      revRef.current = st.editor.revision;
      roleRef.current = me.role;
      patch({ phase: "ready", failure: null, connected: true, interview: st.interview, problem: st.problem, participants: st.participants, code: st.editor.code, language: st.editor.language });
      void loadActivity();
    } catch (err) {
      const e = err as Error & { code?: string };
      patch({ phase: e.code === "INTERVIEW_ENDED" ? "ended" : "failed", failure: { code: e.code, message: e.message } });
    }
  }, [roomId, monitoringConsent, me.role, patch, loadActivity]);

  useEffect(() => {
    if (!token) return;
    const socket = createSocket(token);
    socketRef.current = socket;

    socket.on("connect", () => { patch({ connected: true }); void join(); });
    socket.on("disconnect", () => patch({ connected: false }));
    socket.on("connect_error", (err) => {
      patch({ connected: false });
      if (err.message === "unauthorized") patch({ phase: "failed", failure: { code: "UNAUTHORIZED", message: "Your session is no longer valid. Please log in again." } });
    });

    socket.on("participant:joined", (p) => { patch((r) => ({ participants: [...r.participants.filter((x) => x.userId !== p.userId), p] })); toast.info(`${p.name} joined`); });
    socket.on("participant:left", (p) => { patch((r) => ({ participants: r.participants.filter((x) => x.userId !== p.userId) })); toast.info(`${p.name} left`); });
    socket.on("interview:start", (p) => {
      setRoom((r) => (r.interview ? { ...r, interview: { ...r.interview, status: "live", startedAt: p.startedAt } } : r));
      toast.success("The interview has started");
    });
    socket.on("interview:end", (p) => { patch({ phase: "ended", endReason: p.reason }); });
    socket.on("editor:sync", applySnapshot);
    socket.on("editor:lock", () => { patchSettings({ editorLocked: true }); if (roleRef.current === "candidate") toast.warn("The interviewer locked the editor"); });
    socket.on("editor:unlock", () => { patchSettings({ editorLocked: false }); if (roleRef.current === "candidate") toast.info("The editor is unlocked"); });
    socket.on("editor:permissions", (p) => { patchSettings({ candidateCanEdit: p.candidateCanEdit }); if (roleRef.current === "candidate") toast.info(p.candidateCanEdit ? "You can edit again" : "The editor is now read-only for you"); });
    socket.on("settings:update", (p) => patchSettings(p.settings));
    socket.on("problem:change", (p) => {
      patch((r) => ({ problem: p.problem, interview: r.interview ? { ...r.interview, currentProblem: { id: p.problem.id, title: p.problem.title, difficulty: p.problem.difficulty, topics: p.problem.topics, isCustom: p.problem.isCustom } } : r.interview }));
      toast.info(`Problem changed: ${p.problem.title}`);
    });
    socket.on("hint:received", (h) => { patch((r) => ({ hints: [...r.hints, h] })); toast.info("New hint from the interviewer"); });
    socket.on("activity:notification", ({ event, summary }) => {
      patch((r) => ({ activity: r.activity.some((e) => e.id === event.id) ? r.activity : [...r.activity, event], summary: summary ?? r.summary }));
      if (event.severity === "medium" || event.severity === "high") toast.warn(event.label);
    });
    socket.on("code:running", () => patch({ running: true }));
    socket.on("code:result", (p) => {
      const by = (p.by ?? null) as RunLog["by"];
      patch((r) => {
        // The candidate's own submission arrives via the HTTP response, so skip the broadcast copy.
        if (p.type === "submission" && by?.id === me.id) return { running: false };
        const sub = (p as { submission?: { language: Language; results: RunSummary } }).submission;
        const log: RunLog = { id: runSeq++, type: p.type, by, at: Date.now(), language: (p as { language?: Language }).language ?? sub?.language,
          result: sub ? sub.results : (p as { result?: RunLog["result"] }).result, error: (p as { error?: RunLog["error"] }).error };
        return { runs: [...r.runs, log].slice(-20), running: false };
      });
    });

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (pendingRef.current) socket.emit("editor:update", { code: codeRef.current, baseRevision: revRef.current, language: langRef.current }); // best-effort final flush
      socket.emit("interview:leave");
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, roomId]);

  /* ---------------- actions ---------------- */
  const call = useCallback(async (event: string, payload?: unknown) => {
    const socket = socketRef.current;
    if (!socket) throw new Error("Not connected");
    return emitAck(socket, event, payload);
  }, []);
  const guard = useCallback(async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong"); }
  }, []);

  const actions = {
    updateCode,
    setLanguage: (language: Language) =>
      guard(async () => {
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = undefined; }
        await flush();
        await call("editor:language", { language });
      }),
    start: () => guard(() => call("interview:start")),
    end: () => guard(() => call("interview:end")),
    lock: () => guard(() => call("editor:lock")),
    unlock: () => guard(() => call("editor:unlock")),
    setCandidateCanEdit: (candidateCanEdit: boolean) => guard(() => call("editor:permissions", { candidateCanEdit })),
    changeProblem: (problemId: string) => guard(() => call("problem:change", { problemId })),
    sendHint: (text: string) => guard(() => call("hint:send", { text })),
    setRequireFullscreen: (requireFullscreen: boolean) => guard(() => api(`/interviews/${roomId}`, { method: "PATCH", body: { settings: { requireFullscreen } } })),
    run: async (stdin?: string) => {
      patch({ running: true });
      // The server applies this text only if the sender may edit; otherwise it runs the shared copy.
      try { await call("code:run", { stdin, code: codeRef.current, language: langRef.current }); }
      catch (e) { patch({ running: false }); toast.error(e instanceof Error ? e.message : "Run failed"); }
    },
    submit: async () => {
      patch({ running: true });
      try {
        const res = await api<{ submission: { language: Language; results: RunSummary } }>(`/interviews/${roomId}/submissions`, { method: "POST", body: { code: codeRef.current, language: room.language } });
        const r = res.submission.results;
        patch((s) => ({ running: false, runs: [...s.runs, { id: runSeq++, type: "submission" as const, by: { id: me.id, name: me.name, role: me.role }, at: Date.now(), language: res.submission.language, result: r }].slice(-20) }));
        toast[r.passed === r.total ? "success" : "info"](`Submitted: ${r.passed}/${r.total} tests passed`);
      } catch (e) {
        patch({ running: false });
        toast.error(e instanceof ApiError ? e.message : "Submission failed");
      }
    },
    emitActivity: (type: ClientActivityType, metadata?: { length?: number; lines?: number }) => { socketRef.current?.emit("activity:event", { type, metadata }); },
  };

  return { room, actions, me };
}
