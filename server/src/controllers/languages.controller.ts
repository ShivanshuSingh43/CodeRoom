import type { Request, Response } from "express";
import { getLanguagesStatus } from "../services/languages.service.js";

export function list(_req: Request, res: Response) {
  res.json(getLanguagesStatus());
}
