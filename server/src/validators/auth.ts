import { z } from "zod";
import { ROLES } from "../types/index.js";

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  role: z.enum(ROLES),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  profile: z
    .object({
      headline: z.string().trim().max(120).optional(),
      bio: z.string().trim().max(1000).optional(),
      company: z.string().trim().max(120).optional(),
      github: z.string().trim().max(120).optional(),
      skills: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
    })
    .optional(),
});
