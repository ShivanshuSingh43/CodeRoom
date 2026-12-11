import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());
const optionalHttpUrl = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .url("Must be a valid URL")
    .refine((u) => /^https?:\/\//i.test(u), "URL must use http:// or https://")
    .optional()
);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().min(1).default("http://localhost:5173"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  JUDGE0_URL: optionalHttpUrl,
  JUDGE0_AUTH_TOKEN: optionalString,
  JUDGE0_AUTH_HEADER: z.preprocess(emptyToUndefined, z.string().trim().min(1).default("X-Auth-Token")),
  JUDGE0_POLL_INTERVAL_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(10).max(5000).default(500)),
  JUDGE0_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(100).max(120000).default(25000)),
  LIVEKIT_URL: optionalString,
  LIVEKIT_API_KEY: optionalString,
  LIVEKIT_API_SECRET: optionalString,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("[env] Invalid configuration:");
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  process.exit(1);
}

const e = parsed.data;

export const env = {
  ...e,
  judge0Url: e.JUDGE0_URL?.replace(/\/+$/, ""),
  isProduction: e.NODE_ENV === "production",
  clientOrigins: e.CLIENT_URL.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean),
  executionConfigured: Boolean(e.JUDGE0_URL),
  livekitConfigured: Boolean(e.LIVEKIT_URL && e.LIVEKIT_API_KEY && e.LIVEKIT_API_SECRET),
};
