import { Schema, model, type InferSchemaType } from "mongoose";
import { DIFFICULTIES, INTERVIEW_STATUSES, LANGUAGE_KEYS } from "../types/index.js";

const interviewSchema = new Schema(
  {
    interviewerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Null until a candidate claims the slot (via invite link, assigned email or dashboard).
    candidateId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    candidateEmail: { type: String, lowercase: true, trim: true, default: null },
    roomId: { type: String, required: true, unique: true },
    inviteCode: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    scheduledAt: { type: Date, default: null },
    durationMinutes: { type: Number, required: true, min: 5, max: 240, default: 45 },
    difficulty: { type: String, enum: DIFFICULTIES, default: "medium" },
    language: { type: String, enum: LANGUAGE_KEYS, default: "python" },
    status: { type: String, enum: INTERVIEW_STATUSES, default: "scheduled" },
    problemIds: { type: [{ type: Schema.Types.ObjectId, ref: "Problem" }], default: [] },
    currentProblemId: { type: Schema.Types.ObjectId, ref: "Problem", default: null },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    endReason: { type: String, enum: ["interviewer", "time_expired", "cancelled", null], default: null },
    settings: {
      editorLocked: { type: Boolean, default: false },
      candidateCanEdit: { type: Boolean, default: true },
      monitoringEnabled: { type: Boolean, default: true },
      requireFullscreen: { type: Boolean, default: false },
      // Per-interview override of the default activity weights (see activity.service).
      activityWeights: { type: Schema.Types.Mixed, default: {} },
    },
  },
  { timestamps: true }
);

interviewSchema.index({ interviewerId: 1, status: 1, scheduledAt: -1 });
interviewSchema.index({ candidateId: 1, status: 1, scheduledAt: -1 });
interviewSchema.index({ candidateEmail: 1, candidateId: 1 });
interviewSchema.index({ status: 1, startedAt: 1 });

export type InterviewDoc = InferSchemaType<typeof interviewSchema>;
export const Interview = model("Interview", interviewSchema);
