import { useState } from "react";
import { InterviewList } from "@/components/InterviewList";
import { ErrorState, PageLoading, Select } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import type { Interview } from "@shared/types";

export default function History() {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useAsync(() => api<{ interviews: Interview[] }>(`/interviews${status ? `?status=${status}` : ""}`), [status]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Interview history</h1>
        <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {["scheduled", "live", "completed", "cancelled", "expired"].map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>
      {loading ? <PageLoading /> : error ? <ErrorState message={error} onRetry={reload} /> : (
        <InterviewList interviews={data!.interviews} role={user!.role} empty="No interviews match." />
      )}
    </div>
  );
}
