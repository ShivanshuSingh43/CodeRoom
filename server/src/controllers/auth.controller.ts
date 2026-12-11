import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { User } from "../models/index.js";
import { signToken } from "../utils/jwt.js";
import { conflict, unauthorized } from "../utils/http.js";
import { toUserDTO } from "../services/dto.js";

const COST = 12;
// Compared against when the email is unknown so login timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", COST);

const session = (user: { _id?: unknown; id?: string; role: any; tokenVersion: number }) =>
  signToken({ sub: String(user.id ?? user._id), role: user.role, tv: user.tokenVersion });

export async function register(req: Request, res: Response) {
  const { name, email, password, role } = req.body;
  if (await User.exists({ email })) throw conflict("An account with this email already exists", "EMAIL_TAKEN");
  const user = await User.create({ name, email, role, passwordHash: await bcrypt.hash(password, COST) });
  res.status(201).json({ token: session(user), user: toUserDTO(user) });
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select("+passwordHash");
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized("Invalid email or password");
  res.json({ token: session(user), user: toUserDTO(user) });
}

/** Stateless JWTs cannot be deleted, so logout bumps tokenVersion and revokes every issued token. */
export async function logout(req: Request, res: Response) {
  await User.updateOne({ _id: req.user!.id }, { $inc: { tokenVersion: 1 } });
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  const user = await User.findById(req.user!.id);
  res.json({ user: toUserDTO(user!) });
}

export async function updateMe(req: Request, res: Response) {
  const { name, profile } = req.body;
  const set: Record<string, unknown> = {};
  if (name) set.name = name;
  for (const [k, v] of Object.entries(profile ?? {})) if (v !== undefined) set[`profile.${k}`] = v;
  const user = await User.findByIdAndUpdate(req.user!.id, { $set: set }, { new: true });
  res.json({ user: toUserDTO(user!) });
}
