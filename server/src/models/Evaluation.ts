import { Schema, model, type InferSchemaType } from "mongoose";
import { RECOMMENDATIONS } from "../types/index.js";

const rating = { type: Number, min: 1, max: 5, default: null };

const evaluationSchema = new Schema(
  {
    interviewId: { type: Schema.Types.ObjectId, ref: "Interview", required: true, unique: true },
    interviewerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    candidateId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["draft", "submitted"], default: "draft" },
    ratings: {
      problemSolving: rating,
      dsaKnowledge: rating,
      correctness: rating,
      codeQuality: rating,
      timeComplexity: rating,
      spaceComplexity: rating,
      communication: rating,
    },
    overallRating: rating,
    recommendation: { type: String, enum: RECOMMENDATIONS, default: "undecided" },
    // Private to the interviewer. Never returned to candidates.
    interviewerNotes: { type: String, default: "", maxlength: 10_000 },
    // Written feedback; only visible to the candidate when sharedWithCandidate is true.
    feedback: { type: String, default: "", maxlength: 10_000 },
    sharedWithCandidate: { type: Boolean, default: false },
    sharedAt: { type: Date, default: null },
    // Snapshot taken when the interview ends.
    summary: {
      durationSeconds: { type: Number, default: 0 },
      language: { type: String, default: "" },
      finalCode: { type: String, default: "" },
      problems: { type: [{ _id: false, id: String, title: String }], default: [] },
      testsPassed: { type: Number, default: 0 },
      testsTotal: { type: Number, default: 0 },
      hintsCount: { type: Number, default: 0 },
      activity: { type: Schema.Types.Mixed, default: {} },
    },
  },
  { timestamps: true }
);

evaluationSchema.index({ interviewerId: 1, createdAt: -1 });
evaluationSchema.index({ candidateId: 1, sharedWithCandidate: 1 });

export type EvaluationDoc = InferSchemaType<typeof evaluationSchema>;
export const Evaluation = model("Evaluation", evaluationSchema);
