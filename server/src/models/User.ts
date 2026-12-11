import { Schema, model, type InferSchemaType } from "mongoose";
import { ROLES } from "../types/index.js";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    // Incremented on logout / password change: invalidates every previously issued JWT.
    tokenVersion: { type: Number, default: 0 },
    profile: {
      headline: { type: String, trim: true, maxlength: 120, default: "" },
      bio: { type: String, trim: true, maxlength: 1000, default: "" },
      company: { type: String, trim: true, maxlength: 120, default: "" },
      github: { type: String, trim: true, maxlength: 120, default: "" },
      skills: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);
