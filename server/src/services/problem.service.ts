import { randomBytes } from "node:crypto";
import { Problem } from "../models/index.js";
import { badRequest, forbidden, notFound } from "../utils/http.js";
import { STARTER_TEMPLATES } from "../config/languages.js";
import { toProblemDTO } from "./dto.js";
import type { AuthUser, Difficulty, LanguageKey, Topic } from "../types/index.js";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const accessible = (userId: string) => ({ $or: [{ isCustom: false }, { createdBy: userId }] });

export async function listProblems(
  user: AuthUser,
  q: { topic?: Topic; difficulty?: Difficulty; q?: string; scope: "all" | "library" | "mine" }
) {
  const filter: Record<string, unknown> = {};
  if (q.scope === "library") filter.isCustom = false;
  else if (q.scope === "mine") filter.createdBy = user.id;
  else Object.assign(filter, accessible(user.id));
  if (q.topic) filter.topics = q.topic;
  if (q.difficulty) filter.difficulty = q.difficulty;
  if (q.q) filter.title = { $regex: escapeRegex(q.q), $options: "i" };
  const rows = await Problem.find(filter).sort({ isCustom: 1, difficulty: 1, title: 1 }).limit(200);
  return rows.map(toProblemDTO);
}

/** Loads a problem the user is allowed to see. Hidden tests are NOT loaded. */
export async function getAccessibleProblem(user: Pick<AuthUser, "id">, id: string) {
  const p = await Problem.findOne({ _id: id, ...accessible(user.id) });
  if (!p) throw notFound("Problem not found");
  return p;
}

export async function createProblem(user: AuthUser, input: Record<string, any>) {
  const slug = `${String(input.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${randomBytes(3).toString("hex")}`;
  const starterCode: Record<LanguageKey, string> = { ...STARTER_TEMPLATES };
  const doc = await Problem.create({
    ...input,
    slug,
    isCustom: true,
    createdBy: user.id,
    hiddenCount: input.hiddenTestCases?.length ?? 0,
    starterCode,
  });
  return toProblemDTO(doc);
}

export async function deleteCustomProblem(user: AuthUser, id: string) {
  const p = await Problem.findById(id).select("isCustom createdBy");
  if (!p) throw notFound("Problem not found");
  if (!p.isCustom || String(p.createdBy) !== user.id) throw forbidden("Only your own custom problems can be deleted");
  await p.deleteOne();
}

/** Loads a problem including hidden tests. Server-side execution use ONLY; never serialise the result. */
export async function loadProblemWithHidden(id: unknown) {
  if (!id) throw badRequest("No problem is selected for this interview", "NO_PROBLEM");
  const p = await Problem.findById(id).select("+hiddenTestCases");
  if (!p) throw notFound("Problem not found");
  return p;
}
