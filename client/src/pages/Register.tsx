import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordField } from "@/components/auth/PasswordField";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { Button, Card, Field, Input } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { cn } from "@/lib/utils";
import type { Role, User } from "@shared/types";

const ROLES: { value: Role; title: string; text: string }[] = [
  { value: "candidate", title: "Candidate", text: "Join interviews and practise" },
  { value: "interviewer", title: "Interviewer", text: "Create rooms and evaluate" },
];

export default function Register() {
  const { token, user, setSession } = useAuth();
  const navigate = useNavigate();
  const next = (useLocation().state as { next?: string } | null)?.next ?? "/dashboard";
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "candidate" as Role });
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  if (token && user) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setShaking(false);
    try {
      const res = await api<{ token: string; user: User }>("/auth/register", { method: "POST", body: form });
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
          <h1 className="mb-4 text-lg font-semibold">Create your account</h1>
          <form onSubmit={submit} className="space-y-4">
            <div className="auth-stagger grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type" style={{ animationDelay: "0ms" }}>
              {ROLES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  role="radio"
                  aria-checked={form.role === r.value}
                  onClick={() => set("role", r.value)}
                  className={cn(
                    "rounded-md border p-3 text-left transition-[border-color,background-color,transform] duration-150",
                    form.role === r.value
                      ? "border-primary bg-primary/10 motion-safe:scale-[1.01]"
                      : "border-border hover:bg-muted"
                  )}
                >
                  <div className="text-sm font-medium">{r.title}</div>
                  <div className="text-xs text-muted-foreground">{r.text}</div>
                </button>
              ))}
            </div>
            <div className="auth-stagger" style={{ animationDelay: "60ms" }}>
              <Field label="Name" htmlFor="name">
                <Input
                  id="name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  className="transition-[border-color,box-shadow] duration-150"
                />
              </Field>
            </div>
            <div className="auth-stagger" style={{ animationDelay: "120ms" }}>
              <Field label="Email" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  className="transition-[border-color,box-shadow] duration-150"
                />
              </Field>
            </div>
            <div className="auth-stagger" style={{ animationDelay: "180ms" }}>
              <Field label="Password" htmlFor="password" hint="At least 8 characters">
                <PasswordField
                  id="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  ariaDescribedBy="password-strength"
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                />
                <PasswordStrength id="password-strength" password={form.password} />
              </Field>
            </div>
            {error && (
              <p role="alert" className="text-xs text-danger motion-safe:animate-auth-fade-in">
                {error}
              </p>
            )}
            <div className="auth-stagger" style={{ animationDelay: "240ms" }}>
              <Button
                type="submit"
                className="w-full motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.98]"
                loading={busy}
              >
                Create account
              </Button>
            </div>
          </form>
        </Card>
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Already registered? <Link to="/login" state={{ next }} className="text-primary hover:underline">Log in</Link>
      </p>
    </AuthShell>
  );
}
