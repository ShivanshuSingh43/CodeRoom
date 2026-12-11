import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { apiLimiter, authLimiter, submitLimiter } from "../middleware/rateLimit.js";
import { asyncHandler } from "../utils/http.js";
import { objectId, roomIdParam } from "../validators/common.js";
import { loginSchema, profileSchema, registerSchema } from "../validators/auth.js";
import { createInterviewSchema, joinSchema, listQuery, notesSchema, submitSchema, updateInterviewSchema } from "../validators/interview.js";
import { createProblemSchema, problemQuery } from "../validators/problem.js";
import { evaluationSchema } from "../validators/evaluation.js";
import * as auth from "../controllers/auth.controller.js";
import * as interviews from "../controllers/interview.controller.js";
import * as problems from "../controllers/problem.controller.js";
import * as evaluations from "../controllers/evaluation.controller.js";
import * as livekit from "../controllers/livekit.controller.js";
import * as languages from "../controllers/languages.controller.js";
import { health } from "../controllers/health.controller.js";
import { dashboardStats } from "../services/stats.service.js";

const a = asyncHandler;
const router = Router();
const idParam = z.object({ id: objectId });

router.get("/health", health);
router.use(apiLimiter);

// --- Auth ---
router.post("/auth/register", authLimiter, validate({ body: registerSchema }), a(auth.register));
router.post("/auth/login", authLimiter, validate({ body: loginSchema }), a(auth.login));
router.post("/auth/logout", requireAuth, a(auth.logout));
router.get("/auth/me", requireAuth, a(auth.me));
router.patch("/auth/me", requireAuth, validate({ body: profileSchema }), a(auth.updateMe));

// Everything below needs a signed-in user.
router.use(requireAuth);

router.get("/stats", a(async (req, res) => { res.json({ stats: await dashboardStats(req.user!) }); }));
router.get("/languages", languages.list);

// --- Problems ---
router.get("/problems", validate({ query: problemQuery }), a(problems.list));
router.post("/problems", requireRole("interviewer"), validate({ body: createProblemSchema }), a(problems.create));
router.get("/problems/:id", validate({ params: idParam }), a(problems.getOne));
router.delete("/problems/:id", requireRole("interviewer"), validate({ params: idParam }), a(problems.remove));

// --- Interviews (static paths before /:roomId) ---
router.get("/interviews", validate({ query: listQuery }), a(interviews.list));
router.post("/interviews", requireRole("interviewer"), validate({ body: createInterviewSchema }), a(interviews.create));
router.post("/interviews/join", validate({ body: joinSchema }), a(interviews.join));

const room = validate({ params: roomIdParam });
router.get("/interviews/:roomId", room, a(interviews.getOne));
router.patch("/interviews/:roomId", room, requireRole("interviewer"), validate({ body: updateInterviewSchema }), a(interviews.update));
router.post("/interviews/:roomId/start", room, requireRole("interviewer"), a(interviews.start));
router.post("/interviews/:roomId/end", room, requireRole("interviewer"), a(interviews.end));
router.post("/interviews/:roomId/cancel", room, requireRole("interviewer"), a(interviews.cancel));
router.get("/interviews/:roomId/activity", room, requireRole("interviewer"), a(interviews.activity));
router.get("/interviews/:roomId/notes", room, requireRole("interviewer"), a(interviews.getNotes));
router.put("/interviews/:roomId/notes", room, requireRole("interviewer"), validate({ body: notesSchema }), a(interviews.putNotes));
router.get("/interviews/:roomId/submissions", room, a(interviews.listSubmissions));
router.post("/interviews/:roomId/submissions", room, requireRole("candidate"), submitLimiter, validate({ body: submitSchema }), a(interviews.submit));
router.get("/interviews/:roomId/report", room, requireRole("interviewer"), a(interviews.report));

// --- Evaluations ---
router.get("/evaluations", a(evaluations.list));
router.get("/evaluations/:roomId", room, a(evaluations.getOne));
router.put("/evaluations/:roomId", room, requireRole("interviewer"), validate({ body: evaluationSchema }), a(evaluations.save));

// --- Video ---
router.get("/livekit/config", livekit.config);
router.post("/livekit/token", validate({ body: z.object({ roomId: z.string().min(3).max(40) }) }), a(livekit.token));

export default router;
