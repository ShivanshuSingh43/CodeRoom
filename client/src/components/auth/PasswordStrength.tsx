import { cn } from "@/lib/utils";

type StrengthLevel = 0 | 1 | 2 | 3 | 4;

function evaluateStrength(password: string): { level: StrengthLevel; label: string; tone: string } {
  if (password.length === 0) return { level: 0, label: "", tone: "text-muted-foreground" };
  if (password.length < 8) return { level: 1, label: "Too short", tone: "text-danger" };

  let variety = 0;
  if (/[a-z]/.test(password)) variety++;
  if (/[A-Z]/.test(password)) variety++;
  if (/\d/.test(password)) variety++;
  if (/[^a-zA-Z0-9]/.test(password)) variety++;
  if (password.length >= 12) variety++;

  if (variety >= 4) return { level: 4, label: "Strong", tone: "text-success" };
  if (variety >= 3) return { level: 3, label: "Okay", tone: "text-primary" };
  return { level: 2, label: "Weak", tone: "text-warn" };
}

const SEGMENT_TONES: Record<StrengthLevel, string> = {
  0: "bg-muted",
  1: "bg-danger",
  2: "bg-warn",
  3: "bg-primary",
  4: "bg-success",
};

export function PasswordStrength({ password, id }: { password: string; id?: string }) {
  const { level, label, tone } = evaluateStrength(password);

  return (
    <div id={id} className="mt-2 space-y-1.5" aria-description="Advisory only">
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={cn(
              "h-1 rounded-full transition-colors duration-150",
              seg <= level ? SEGMENT_TONES[level] : "bg-muted"
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span aria-live="polite" className={cn("font-medium", tone)}>
          {label || "\u00A0"}
        </span>
        <span className="text-muted-foreground">Advisory only</span>
      </div>
    </div>
  );
}
