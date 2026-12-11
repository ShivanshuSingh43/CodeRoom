import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CodePreview } from "./CodePreview";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-motion-scope relative min-h-full lg:grid lg:grid-cols-2">
      <div aria-hidden="true" className="auth-dot-grid pointer-events-none fixed inset-0 opacity-60" />
      <div aria-hidden="true" className="auth-radial-glow pointer-events-none fixed inset-0" />
      <div className="fixed right-4 top-4 z-20"><ThemeToggle /></div>

      <aside className="relative hidden border-r border-border bg-card/40 p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <Logo />
        <div className="mx-auto w-full max-w-lg space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground xl:text-3xl">
              Technical interviews, together.
            </h2>
            <p className="text-sm text-muted-foreground">
              A shared code editor, live test execution, and structured evaluation in one focused room.
            </p>
          </div>
          <CodePreview />
        </div>
        <p className="text-xs text-muted-foreground">CodeRoom</p>
      </aside>

      <main className="relative grid min-h-full place-items-center p-4 lg:p-8">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex justify-center lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
