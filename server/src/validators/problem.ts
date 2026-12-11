import { z } from "zod";
import { DIFFICULTIES, LANGUAGE_KEYS, TOPICS } from "../types/index.js";

export const problemQuery = z.object({
  topic: z.enum(TOPICS).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  q: z.string().trim().max(100).optional(),
  scope: z.enum(["all", "library", "mine"]).default("all"),
});

const example = z.object({
  input: z.string().max(5000),
  output: z.string().max(5000),
  explanation: z.string().max(1000).optional().default(""),
});

export const createProblemSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(20_000),
  difficulty: z.enum(DIFFICULTIES),
  topics: z.array(z.enum(TOPICS)).max(5).default([]),
  constraints: z.array(z.string().trim().max(300)).max(20).default([]),
  inputFormat: z.string().trim().max(1000).default(""),
  outputFormat: z.string().trim().max(1000).default(""),
  examples: z.array(example).max(10).default([]),
  hiddenTestCases: z
    .array(z.object({ input: z.string().max(20_000), expectedOutput: z.string().max(20_000) }))
    .max(50)
    .default([]),
  expectedComplexity: z.object({ time: z.string().max(60).default(""), space: z.string().max(60).default("") }).default({ time: "", space: "" }),
  supportedLanguages: z.array(z.enum(LANGUAGE_KEYS)).min(1).default([...LANGUAGE_KEYS]),
});
