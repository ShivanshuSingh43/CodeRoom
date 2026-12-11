import { Schema, model, type InferSchemaType } from "mongoose";
import { LANGUAGE_KEYS } from "../types/index.js";

const caseSchema = new Schema(
  {
    label: String,
    isHidden: Boolean,
    passed: Boolean,
    status: String,
    timeMs: Number,
    memoryKb: Number,
    // Only populated for sample (non-hidden) cases:
    input: String,
    expected: String,
    actual: String,
    stderr: String,
  },
  { _id: false }
);

const submissionSchema = new Schema(
  {
    interviewId: { type: Schema.Types.ObjectId, ref: "Interview", required: true },
    candidateId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    problemId: { type: Schema.Types.ObjectId, ref: "Problem", default: null },
    language: { type: String, enum: LANGUAGE_KEYS, required: true },
    sourceCode: { type: String, required: true, maxlength: 100_000 },
    executionResults: {
      passed: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      hiddenPassed: { type: Number, default: 0 },
      hiddenTotal: { type: Number, default: 0 },
      compileError: { type: String, default: null },
      cases: { type: [caseSchema], default: [] },
    },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

submissionSchema.index({ interviewId: 1, submittedAt: -1 });
submissionSchema.index({ candidateId: 1, submittedAt: -1 });

export type CodeSubmissionDoc = InferSchemaType<typeof submissionSchema>;
export const CodeSubmission = model("CodeSubmission", submissionSchema);
