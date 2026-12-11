import { useToasts } from "@/stores/toast";
import { cn } from "@/lib/utils";

const tone = { info: "border-border", success: "border-success/50", error: "border-danger/60", warn: "border-warn/60" };

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} onClick={() => dismiss(t.id)} className={cn("pointer-events-auto rounded-md border bg-card px-3 py-2 text-left text-sm shadow-lg", tone[t.kind])}>
          {t.text}
        </button>
      ))}
    </div>
  );
}
