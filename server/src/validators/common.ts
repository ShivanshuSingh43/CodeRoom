import { z } from "zod";
import { LANGUAGE_KEYS } from "../types/index.js";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
export const roomIdParam = z.object({ roomId: z.string().min(3).max(40).regex(/^[a-z0-9-]+$/i) });
export const languageEnum = z.enum(LANGUAGE_KEYS);
