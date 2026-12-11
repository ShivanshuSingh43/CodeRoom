import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { Button, Card } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useAuth } from "@/stores/auth";

export default function JoinInterview() {
  const { roomId = "" } = useParams();
  const [params] = useSearchParams();
  const code = params.get("code") ?? undefined;
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    setBusy(true); setError(null);
    try {
      await api("/interviews/join", { method: "POST", body: { roomId, inviteCode: code } });
      navigate(`/interviews/${roomId}/room`, { replace: true });
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-full place-items-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center"><Logo to="/dashboard" /></div>
        <Card className="space-y-4 p-6">
          <h1 className="text-lg font-semibold">Join interview</h1>
          <div className="rounded-md bg-muted px-3 py-2 font-mono text-sm">{roomId}</div>
          <p className="text-sm text-muted-foreground">Signed in as <span className="text-foreground">{user?.name}</span> ({user?.role}). Joining ties this interview to your account.</p>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button className="w-full" onClick={join} loading={busy}>Join</Button>
          <Link to="/dashboard" className="block text-center text-xs text-muted-foreground hover:text-foreground">Back to dashboard</Link>
        </Card>
      </div>
    </div>
  );
}
