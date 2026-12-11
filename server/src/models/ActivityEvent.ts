import { Schema, model, type InferSchemaType } from "mongoose";
import { ACTIVITY_TYPES, SEVERITIES } from "../types/index.js";

const activitySchema = new Schema(
  {
    interviewId: { type: Schema.Types.ObjectId, ref: "Interview", required: true },
    candidateId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    eventType: { type: String, enum: ACTIVITY_TYPES, required: true },
    // "observed" = a browser event we actually received; "inferred" = a heuristic derived from observed events.
    kind: { type: String, enum: ["observed", "inferred"], default: "observed" },
    severity: { type: String, enum: SEVERITIES, default: "info" },
    timestamp: { type: Date, default: Date.now },
    // Sanitised on write: numeric sizes only, never pasted/copied content.
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: false }
);

activitySchema.index({ interviewId: 1, timestamp: 1 });
activitySchema.index({ interviewId: 1, eventType: 1 });

export type ActivityEventDoc = InferSchemaType<typeof activitySchema>;
export const ActivityEvent = model("ActivityEvent", activitySchema);
