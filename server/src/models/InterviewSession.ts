import { Schema, model, type InferSchemaType } from "mongoose";
import { LANGUAGE_KEYS, ROLES } from "../types/index.js";

const participantSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ROLES, required: true },
    joinedAt: { type: Date, default: null },
    leftAt: { type: Date, default: null },
    monitoringConsentAt: { type: Date, default: null },
  },
  { _id: false }
);

const hintSchema = new Schema(
  { text: { type: String, maxlength: 1000 }, at: { type: Date, default: Date.now } },
  { _id: false }
);

// One session per interview. Activity events live in their own collection (unbounded growth).
const sessionSchema = new Schema(
  {
    interviewId: { type: Schema.Types.ObjectId, ref: "Interview", required: true, unique: true },
    participants: { type: [participantSchema], default: [] },
    startTime: { type: Date, default: null },
    endTime: { type: Date, default: null },
    currentCode: { type: String, default: "", maxlength: 100_000 },
    language: { type: String, enum: LANGUAGE_KEYS, default: "python" },
    drafts: { type: Schema.Types.Mixed, default: {} },
    revision: { type: Number, default: 0 },
    lastEditedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["waiting", "live", "ended"], default: "waiting" },
    hints: { type: [hintSchema], default: [] },
    privateNotes: { type: String, default: "", maxlength: 10_000 },
  },
  { timestamps: true }
);

export type InterviewSessionDoc = InferSchemaType<typeof sessionSchema>;
export const InterviewSession = model("InterviewSession", sessionSchema);
