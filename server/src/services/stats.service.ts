import { Types } from "mongoose";
import { Evaluation, Interview } from "../models/index.js";
import type { AuthUser } from "../types/index.js";

export async function dashboardStats(user: AuthUser) {
  const now = new Date();
  if (user.role === "interviewer") {
    const base = { interviewerId: user.id };
    const [total, upcoming, live, completed, avg] = await Promise.all([
      Interview.countDocuments(base),
      Interview.countDocuments({ ...base, status: "scheduled" }),
      Interview.countDocuments({ ...base, status: "live" }),
      Interview.countDocuments({ ...base, status: "completed" }),
      Evaluation.aggregate([
        { $match: { interviewerId: new Types.ObjectId(user.id), overallRating: { $ne: null } } },
        { $group: { _id: null, avg: { $avg: "$overallRating" }, n: { $sum: 1 } } },
      ]),
    ]);
    return { role: "interviewer" as const, total, upcoming, live, completed, averageScore: avg[0]?.avg ?? null, ratedCount: avg[0]?.n ?? 0, asOf: now };
  }

  const [upcoming, pendingInvitations, live, completed, history] = await Promise.all([
    Interview.countDocuments({ candidateId: user.id, status: "scheduled" }),
    Interview.countDocuments({ candidateId: null, candidateEmail: user.email, status: "scheduled" }),
    Interview.countDocuments({ candidateId: user.id, status: "live" }),
    Interview.countDocuments({ candidateId: user.id, status: "completed" }),
    // Performance history only contains evaluations the interviewer chose to share.
    Evaluation.find({ candidateId: user.id, sharedWithCandidate: true }).sort({ sharedAt: -1 }).limit(20).populate("interviewId", "title roomId endedAt"),
  ]);
  return {
    role: "candidate" as const,
    upcoming, pendingInvitations, live, completed,
    performance: history.map((e: any) => ({
      roomId: e.interviewId?.roomId,
      title: e.interviewId?.title,
      date: e.interviewId?.endedAt,
      overallRating: e.overallRating,
      testsPassed: e.summary?.testsPassed ?? 0,
      testsTotal: e.summary?.testsTotal ?? 0,
    })),
    asOf: now,
  };
}
