import { Schema, model, type InferSchemaType } from "mongoose";
import { DIFFICULTIES, LANGUAGE_KEYS, TOPICS } from "../types/index.js";

const exampleSchema = new Schema(
  { input: { type: String, required: true }, output: { type: String, required: true }, explanation: { type: String, default: "" } },
  { _id: false }
);

const problemSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, maxlength: 20_000 },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    topics: { type: [{ type: String, enum: TOPICS }], default: [] },
    constraints: { type: [String], default: [] },
    inputFormat: { type: String, default: "" },
    outputFormat: { type: String, default: "" },
    examples: { type: [exampleSchema], default: [] },
    // select:false => hidden tests are never loaded unless a query explicitly asks for them.
    hiddenTestCases: {
      type: [new Schema({ input: String, expectedOutput: String }, { _id: false })],
      default: [],
      select: false,
    },
    hiddenCount: { type: Number, default: 0 },
    expectedComplexity: {
      time: { type: String, default: "" },
      space: { type: String, default: "" },
    },
    supportedLanguages: { type: [{ type: String, enum: LANGUAGE_KEYS }], default: [...LANGUAGE_KEYS] },
    starterCode: { type: Map, of: String, default: {} },
    // Custom problems are private to their creator; library problems are public.
    isCustom: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

problemSchema.index({ isCustom: 1, difficulty: 1 });
problemSchema.index({ topics: 1 });
problemSchema.index({ createdBy: 1 });
problemSchema.index({ title: "text", description: "text" });

export type ProblemDoc = InferSchemaType<typeof problemSchema>;
export const Problem = model("Problem", problemSchema);
