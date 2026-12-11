import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z, ZodError } from "zod";
import { env } from "../config/env.js";
import { authenticateToken } from "../middleware/auth.js";
import { Interview, InterviewSession, Problem } from "../models/index.js";
import { loadInterviewForUser } from "../services/access.service.js";
import * as editor from "../services/editor.service.js";
import * as interviews from "../services/interview.service.js";
import { withRefs } from "../services/interview.service.js";
import { getActivitySummary, processClientEvent, recordActivity } from "../services/activity.service.js";
import { runExamplesAndCustom, withInterviewLock } from "../services/execution.service.js";
import { toInterviewDTO, toProblemDTO } from "../services/dto.js";
import { HttpError, conflict, forbidden } from "../utils/http.js";
import { CLIENT_ACTIVITY_TYPES, LANGUAGE_KEYS, type AuthUser, type Role } from "../types/index.js";
import { emitToInterview, emitToInterviewer, interviewerRoom, roomName, setIO } from "./io.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface SocketData { user: AuthUser; interviewId?: string; roomId?: string; role?: Role; windows: Map<string, number[]> }
type S = Socket<any, any, any, SocketData>;

// ---- presence (who is connected right now), keyed by interview then user ----
interface Presence { name: string; role: Role; sockets: Set<string> }
const presence = new Map<string, Map<string, Presence>>();
const leaveTimers = new Map<string, NodeJS.Timeout>();
const LEAVE_GRACE_MS = 5000; // a brief reconnect should not look like leaving

const presenceList = (id: string) =>
  [...(presence.get(id) ?? new Map()).entries()].map(([userId, p]) => ({ userId, name: p.name, role: p.role }));

// ---- small helpers ----
function allow(socket: S, key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (socket.data.windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { socket.data.windows.set(key, arr); return false; }
  arr.push(now);
  socket.data.windows.set(key, arr);
  return true;
}

// Per-user (not per-socket) sliding window for code execution.
const runWindows = new Map<string, number[]>();
function allowRun(userId: string): boolean {
  const now = Date.now();
  const arr = (runWindows.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= 12) { runWindows.set(userId, arr); return false; }
  arr.push(now);
  runWindows.set(userId, arr);
  return true;
}

function toAckError(err: unknown) {
  if (err instanceof HttpError) return { code: err.code ?? "ERROR", message: err.message };
  if (err instanceof ZodError) return { code: "VALIDATION_ERROR", message: "Invalid payload" };
  console.error("[socket] handler error:", err);
  return { code: "INTERNAL", message: "Internal server error" };
}

/** Wraps a handler: validates nothing itself, but guarantees an ack and never throws into Socket.IO. */
const on = (socket: S, event: string, fn: (payload: any) => Promise<Record<string, unknown> | void>) =>
  socket.on(event, async (payload: unknown, ack?: (r: unknown) => void) => {
    const reply = typeof ack === "function" ? ack : () => undefined;
    try {
      reply({ ok: true, ...((await fn(payload)) ?? {}) });
    } catch (err) {
      reply({ ok: false, error: toAckError(err) });
    }
  });

function joined(socket: S) {
  const { interviewId, role, roomId, user } = socket.data;
  if (!interviewId || !role || !roomId) throw new HttpError(400, "Join an interview first", "NOT_JOINED");
  return { interviewId, role, roomId, user };
}

/** Re-reads authoritative interview state from the database; used for every permission check. */
async function liveState(interviewId: string) {
  const i = await Interview.findById(interviewId).select("status settings currentProblemId");
  if (!i) throw new HttpError(404, "Interview not found", "NOT_FOUND");
  return i;
}

const canEdit = (role: Role, settings: any) => role === "interviewer" || (!settings.editorLocked && settings.candidateCanEdit !== false);

// ---- payload schemas ----
const joinPayload = z.object({ roomId: z.string().min(3).max(40), monitoringConsent: z.boolean().optional() });
const updatePayload = z.object({ code: z.string().max(100_000), baseRevision: z.number().int().min(0).optional(), language: z.enum(LANGUAGE_KEYS).optional() });
const languagePayload = z.object({ language: z.enum(LANGUAGE_KEYS) });
const lockPayload = z.object({ candidateCanEdit: z.boolean() });
const problemPayload = z.object({ problemId: z.string().regex(/^[a-f\d]{24}$/i) });
const activityPayload = z.object({ type: z.enum(CLIENT_ACTIVITY_TYPES), metadata: z.unknown().optional() });
const runPayload = z.object({ code: z.string().max(100_000).optional(), stdin: z.string().max(10_000).optional(), language: z.enum(LANGUAGE_KEYS).optional() });
const hintPayload = z.object({ text: z.string().trim().min(1).max(1000) });

// ---- leave / presence ----
async function finalizeLeave(interviewId: string, user: AuthUser, role: Role) {
  const room = presence.get(interviewId);
  if (room?.get(user.id)?.sockets.size) return; // came back in time
  room?.delete(user.id);
  await InterviewSession.updateOne({ interviewId, "participants.userId": user.id }, { $set: { "participants.$.leftAt": new Date() } });
  emitToInterview(interviewId, "participant:left", { userId: user.id, name: user.name, role });
  if (role === "candidate") {
    const ev = await recordActivity({ interviewId, candidateId: user.id, type: "participant_left" });
    emitToInterviewer(interviewId, "activity:notification", { event: ev });
  }
  if (!room || room.size === 0) { presence.delete(interviewId); await editor.release(interviewId); }
}

function leave(socket: S) {
  const { interviewId, role, user } = socket.data;
  if (!interviewId || !role) return;
  const p = presence.get(interviewId)?.get(user.id);
  p?.sockets.delete(socket.id);
  socket.leave(roomName(interviewId));
  socket.leave(interviewerRoom(interviewId));
  socket.data.interviewId = undefined;
  socket.data.role = undefined;
  socket.data.roomId = undefined;
  if (p && p.sockets.size === 0) {
    const key = `${interviewId}:${user.id}`;
    clearTimeout(leaveTimers.get(key));
    leaveTimers.set(key, setTimeout(() => {
      leaveTimers.delete(key);
      void finalizeLeave(interviewId, user, role).catch((e) => console.error("[socket] leave failed:", e.message));
    }, LEAVE_GRACE_MS));
  }
}

async function buildState(interviewId: string, role: Role) {
  const populated = await withRefs(Interview.findById(interviewId));
  const problem = populated.currentProblemId ? await Problem.findById(populated.currentProblemId._id) : null;
  const doc = await editor.getDoc(interviewId);
  return {
    interview: toInterviewDTO(populated, role),
    problem: problem ? toProblemDTO(problem) : null,
    editor: editor.snapshot(doc),
    participants: presenceList(interviewId),
    serverTime: new Date().toISOString(),
  };
}

export function initSockets(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: env.clientOrigins, methods: ["GET", "POST"] },
    maxHttpBufferSize: 256 * 1024,
  });
  setIO(io);

  // Identity comes from the verified JWT, never from anything the client claims in an event.
  io.use(async (socket, next) => {
    try {
      const user = await authenticateToken(socket.handshake.auth?.token as string | undefined);
      socket.data = { user, windows: new Map() } as SocketData;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (raw) => {
    const socket = raw as S;
    const { user } = socket.data;

    on(socket, "interview:join", async (p) => {
      const { roomId, monitoringConsent } = joinPayload.parse(p);
      const { interview, role } = await loadInterviewForUser(user, roomId);
      if (!["scheduled", "live"].includes(interview.status)) throw conflict("This interview has ended", "INTERVIEW_ENDED");
      if (role === "candidate" && interview.settings?.monitoringEnabled && !monitoringConsent) {
        throw new HttpError(400, "You must acknowledge the monitoring notice before joining", "CONSENT_REQUIRED");
      }
      const id = String(interview._id);
      if (socket.data.interviewId && socket.data.interviewId !== id) leave(socket);

      await editor.ensureSession(interview as any);
      socket.join(roomName(id));
      if (role === "interviewer") socket.join(interviewerRoom(id));
      socket.data.interviewId = id; socket.data.role = role; socket.data.roomId = roomId;

      const timerKey = `${id}:${user.id}`;
      const returning = leaveTimers.has(timerKey);
      clearTimeout(leaveTimers.get(timerKey)); leaveTimers.delete(timerKey);

      const room = presence.get(id) ?? new Map<string, Presence>();
      presence.set(id, room);
      const p0 = room.get(user.id);
      const firstSocket = !p0 || p0.sockets.size === 0;
      room.set(user.id, { name: user.name, role, sockets: (p0?.sockets ?? new Set()).add(socket.id) });

      if (firstSocket && !returning) {
        const now = new Date();
        await InterviewSession.updateOne(
          { interviewId: id, "participants.userId": { $ne: user.id } },
          { $push: { participants: { userId: user.id, role, joinedAt: now, monitoringConsentAt: monitoringConsent ? now : null } } }
        );
        await InterviewSession.updateOne({ interviewId: id, "participants.userId": user.id }, { $set: { "participants.$.leftAt": null } });
        socket.to(roomName(id)).emit("participant:joined", { userId: user.id, name: user.name, role });
        if (role === "candidate" && interview.status === "live") {
          const ev = await recordActivity({ interviewId: id, candidateId: user.id, type: "participant_joined" });
          emitToInterviewer(id, "activity:notification", { event: ev });
        }
      }
      const state = await buildState(id, role);
      socket.emit("editor:sync", { ...state.editor, reason: "join" });
      return { state };
    });

    on(socket, "interview:leave", async () => { leave(socket); });

    on(socket, "editor:update", async (p) => {
      const { interviewId, role } = joined(socket);
      if (!allow(socket, "editor", 40, 2000)) throw new HttpError(429, "Too many editor updates", "RATE_LIMITED");
      const { code, baseRevision, language } = updatePayload.parse(p);
      const live = await liveState(interviewId);
      if (live.status !== "live") throw conflict("The editor opens when the interview starts", "NOT_LIVE");
      if (!canEdit(role, live.settings)) throw forbidden("Editing is currently disabled");
      const before = await editor.getDoc(interviewId);
      if (language !== undefined && language !== before.language) {
        throw conflict("Language has changed", "LANGUAGE_MISMATCH");
      }
      const conflicted = baseRevision !== undefined && baseRevision !== before.revision && before.lastAuthorId !== user.id;
      const doc = await editor.applyUpdate(interviewId, user.id, { code });
      socket.to(roomName(interviewId)).emit("editor:sync", { ...editor.snapshot(doc), reason: "edit" });
      return { revision: doc.revision, conflict: conflicted };
    });

    on(socket, "editor:language", async (p) => {
      const { interviewId, role } = joined(socket);
      const { language } = languagePayload.parse(p);
      const live = await liveState(interviewId);
      if (live.status !== "live") throw conflict("The editor opens when the interview starts", "NOT_LIVE");
      if (!canEdit(role, live.settings)) throw forbidden("Editing is currently disabled");
      const doc = await editor.switchLanguage(interviewId, user.id, language, live.currentProblemId);
      emitToInterview(interviewId, "editor:sync", { ...editor.snapshot(doc), reason: "language" });
      return { revision: doc.revision };
    });

    on(socket, "editor:lock", async () => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can lock the editor");
      await interviews.setEditorSettings(interviewId, { editorLocked: true });
      emitToInterview(interviewId, "editor:lock", { locked: true });
    });

    on(socket, "editor:unlock", async () => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can unlock the editor");
      await interviews.setEditorSettings(interviewId, { editorLocked: false });
      emitToInterview(interviewId, "editor:unlock", { locked: false });
    });

    // Read-only mode for the candidate (separate from the temporary lock).
    on(socket, "editor:permissions", async (p) => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can change permissions");
      const { candidateCanEdit } = lockPayload.parse(p);
      await interviews.setEditorSettings(interviewId, { candidateCanEdit });
      emitToInterview(interviewId, "editor:permissions", { candidateCanEdit });
    });

    on(socket, "problem:change", async (p) => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can change the problem");
      const { problemId } = problemPayload.parse(p);
      const interview = await Interview.findById(interviewId);
      if (!interview || !["scheduled", "live"].includes(interview.status)) throw conflict("Interview is not active", "INVALID_STATE");
      const { problem, codeReset } = await interviews.changeProblem(interview, user.id, problemId);
      emitToInterview(interviewId, "problem:change", { problem, codeReset });
      if (codeReset) {
        const doc = await editor.getDoc(interviewId);
        emitToInterview(interviewId, "editor:sync", { ...editor.snapshot(doc), reason: "problem" });
      }
    });

    on(socket, "interview:start", async () => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can start the interview");
      await interviews.startInterview(interviewId); // broadcasts interview:start
    });

    on(socket, "interview:end", async () => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can end the interview");
      await interviews.endInterview(interviewId, "interviewer"); // broadcasts interview:end
    });

    on(socket, "hint:send", async (p) => {
      const { interviewId, role } = joined(socket);
      if (role !== "interviewer") throw forbidden("Only the interviewer can send hints");
      const { text } = hintPayload.parse(p);
      await InterviewSession.updateOne({ interviewId }, { $push: { hints: { text, at: new Date() } } });
      emitToInterview(interviewId, "hint:received", { text, at: new Date().toISOString() });
    });

    // Candidate browser events. Silently ignored unless monitoring is on and the interview is live.
    on(socket, "activity:event", async (p) => {
      const { interviewId, role } = joined(socket);
      if (role !== "candidate") return;
      if (!allow(socket, "activity", 30, 10_000)) return;
      const { type, metadata } = activityPayload.parse(p);
      const live = await liveState(interviewId);
      if (live.status !== "live" || !live.settings?.monitoringEnabled) return;
      const events = await processClientEvent({ interviewId, candidateId: user.id, type, metadata });
      const summary = await getActivitySummary(interviewId, live.settings?.activityWeights as Record<string, unknown>);
      for (const event of events) emitToInterviewer(interviewId, "activity:notification", { event, summary });
    });

    on(socket, "code:run", async (p) => {
      const { interviewId, role } = joined(socket);
      const payload = runPayload.parse(p);
      if (!allowRun(user.id)) throw new HttpError(429, "Too many runs. Wait a moment.", "RATE_LIMITED");
      const live = await liveState(interviewId);
      if (live.status !== "live") throw conflict("Code can be run during a live interview", "NOT_LIVE");

      // Apply the sender's latest text first if they are allowed to edit and language matches; otherwise run what is shared.
      if (payload.code !== undefined && canEdit(role, live.settings)) {
        const current = await editor.getDoc(interviewId);
        if (payload.language === undefined || payload.language === current.language) {
          const d = await editor.applyUpdate(interviewId, user.id, { code: payload.code });
          socket.to(roomName(interviewId)).emit("editor:sync", { ...editor.snapshot(d), reason: "edit" });
        }
      }
      const doc = await editor.getDoc(interviewId);
      const by = { id: user.id, name: user.name, role };

      emitToInterview(interviewId, "code:running", { by, mode: "run" });
      try {
        const result = await withInterviewLock(interviewId, async () => {
          const problem = live.currentProblemId ? await Problem.findById(live.currentProblemId) : null;
          return runExamplesAndCustom(doc.code, doc.language, problem?.examples ?? [], payload.stdin ?? "");
        });
        emitToInterview(interviewId, "code:result", { type: "run", by, language: doc.language, revision: doc.revision, result });
      } catch (err) {
        emitToInterview(interviewId, "code:result", { type: "error", by, error: toAckError(err) });
        throw err;
      }
    });

    socket.on("disconnect", () => leave(socket));
  });

  return io;
}
