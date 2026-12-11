import { z } from "zod";
import { RECOMMENDATIONS } from "../types/index.js";

const r = z.number().int().min(1).max(5).nullable().optional();

export const evaluationSchema = z.object({
  ratings: z
    .object({
      problemSolving: r, dsaKnowledge: r, correctness: r, codeQuality: r,
      timeComplexity: r, spaceComplexity: r, communication: r,
    })
    .optional(),
  overallRating: r,
  recommendation: z.enum(RECOMMENDATIONS).optional(),
  interviewerNotes: z.string().max(10_000).optional(),
  feedback: z.string().max(10_000).optional(),
  sharedWithCandidate: z.boolean().optional(),
  status: z.enum(["draft", "submitted"]).optional(),
});
