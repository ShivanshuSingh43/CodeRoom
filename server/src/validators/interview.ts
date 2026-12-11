import { z } from "zod";
import { DIFFICULTIES, INTERVIEW_STATUSES, LANGUAGE_KEYS } from "../types/index.js";
import { objectId } from "./common.js";

// Unknown keys are ignored when weights are applied (see activity.service effectiveWeights).
const weights = z.record(z.string().max(40), z.number().min(0).max(20)).default({});

const settingsInput = z.object({
  monitoringEnabled: z.boolean().optional(),
  requireFullscreen: z.boolean().optional(),
  candidateCanEdit: z.boolean().optional(),
  activityWeights: weights.optional(),
});

export const createInterviewSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(2000).optional().default(""),
  candidateEmail: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().toLowerCase().email().optional()
  ),
  durationMinutes: z.coerce.number().int().min(5).max(240).default(45),
  difficulty: z.enum(DIFFICULTIES).default("medium"),
  language: z.enum(LANGUAGE_KEYS).default("python"),
  problemIds: z.array(objectId).max(10).default([]),
  scheduledAt: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.coerce.date().optional()
  ),
  settings: settingsInput.optional(),
});

export const updateInterviewSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().max(2000).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(240).optional(),
  scheduledAt: z.coerce.date().optional(),
  settings: settingsInput.optional(),
});

export const joinSchema = z.object({
  roomId: z.string().trim().min(3).max(40),
  inviteCode: z.string().trim().max(100).optional(),
});

export const listQuery = z.object({
  status: z.enum(INTERVIEW_STATUSES).optional(),
});

export const notesSchema = z.object({ notes: z.string().max(10_000) });

export const submitSchema = z.object({
  code: z.string().min(1).max(100_000),
  language: z.enum(LANGUAGE_KEYS),
});
