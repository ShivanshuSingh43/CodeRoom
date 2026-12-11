import type { Request, Response } from "express";
import { param } from "../utils/http.js";
import * as problems from "../services/problem.service.js";
import { toProblemDTO } from "../services/dto.js";

export async function list(req: Request, res: Response) {
  res.json({ problems: await problems.listProblems(req.user!, req.query as any) });
}

export async function getOne(req: Request, res: Response) {
  res.json({ problem: toProblemDTO(await problems.getAccessibleProblem(req.user!, param(req, "id"))) });
}

export async function create(req: Request, res: Response) {
  res.status(201).json({ problem: await problems.createProblem(req.user!, req.body) });
}

export async function remove(req: Request, res: Response) {
  await problems.deleteCustomProblem(req.user!, param(req, "id"));
  res.status(204).end();
}
