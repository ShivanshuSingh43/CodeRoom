import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordField } from "@/components/auth/PasswordField";
import { Button, Card, Field, Input } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { cn } from "@/lib/utils";
import type { User } from "@shared/types";

export default function Login() {
  const { token, user, setSession } = useAuth();
  const navigate = useNavigate();
  const next = (useLocation().state as { next?: string } | null)?.next ?? "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (token && user) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setShaking(false);
    try {
      const res = await api<{ token: string; user: User }>("/auth/login", { method: "POST", body: { email, password } });
      setSession(res.token, res.user);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setShaking(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="motion-safe:animate-auth-enter">
        <div
          className={cn(shaking && "motion-safe:animate-auth-shake")}
          onAnimationEnd={() => setShaking(false)}
        >
          <Card className="p-6">
          <h1 className="mb-4 text-lg font-semibold">Log in</h1>
          <form onSubmit={submit} className="space-y-4">
            <div className="auth-stagger" style={{ animationDelay: "0ms" }}>
              <Field label="Email" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="transition-[border-color,box-shadow] duration-150"
                />
              </Field>
            </div>
            <div className="auth-stagger" style={{ animationDelay: "60ms" }}>
              <Field label="Password" htmlFor="password">
                <PasswordField
                  id="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            </div>
            {error && (
              <p role="alert" className="text-xs text-danger motion-safe:animate-auth-fade-in">
                {error}
              </p>
            )}
            <div className="auth-stagger" style={{ animationDelay: "120ms" }}>
              <Button
                type="submit"
                className="w-full motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.98]"
                loading={busy}
              >
                Log in
              </Button>
            </div>
          </form>
        </Card>
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        New here? <Link to="/register" state={{ next }} className="text-primary hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}
