import { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Badge, Spinner, Textarea } from "@/components/ui";
import { useLanguages } from "@/stores/languages";
import { cn } from "@/lib/utils";
import type { CustomRunResult, RunResult, RunSummary } from "@shared/types";
import type { RunLog } from "./useRoom";

const Pre = ({ children, tone }: { children: string; tone?: "error" }) => (
  <pre className={cn("max-h-56 overflow-auto whitespace-pre-wrap rounded-md bg-muted px-3 py-2 font-mono text-xs", tone === "error" && "text-danger")}>{children || " "}</pre>
);

function CustomResult({ r }: { r: CustomRunResult }) {
  const ok = r.statusId === 3;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge tone={ok ? "success" : "danger"}>{r.status}</Badge>
        {r.timeMs != null && <span className="text-muted-foreground">Time: {r.timeMs} ms</span>}
        {r.memoryKb != null && <span className="text-muted-foreground">Memory: {(r.memoryKb / 1024).toFixed(1)} MB</span>}
      </div>
      {r.compileOutput && (
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-danger">Compilation Error</div>
          <Pre tone="error">{r.compileOutput}</Pre>
        </div>
      )}
      {r.stderr && (
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-danger">Standard Error</div>
          <Pre tone="error">{r.stderr}</Pre>
        </div>
      )}
      {(r.stdout || (!r.compileOutput && !r.stderr)) && (
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-muted-foreground">Standard Output</div>
          <Pre>{r.stdout || "(no output)"}</Pre>
        </div>
      )}
    </div>
  );
}

function CasesResult({ r, kind }: { r: RunSummary; kind: "samples" | "submission" }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Badge tone={r.total > 0 && r.passed === r.total ? "success" : "danger"}>{r.passed}/{r.total} passed</Badge>
        {kind === "submission" && r.hiddenTotal > 0 && <span className="text-xs text-muted-foreground">hidden: {r.hiddenPassed}/{r.hiddenTotal}</span>}
      </div>
      {r.compileError && (
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-danger">Compilation Error</div>
          <Pre tone="error">{r.compileError}</Pre>
        </div>
      )}
      <div className="divide-y divide-border rounded-md border border-border">
        {r.cases.map((c, i) => (
          <details key={i} className="group text-xs">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-1.5">
              {c.passed ? <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="passed" /> : <XCircle className="h-3.5 w-3.5 text-danger" aria-label="failed" />}
              <span className="font-medium">{c.label}</span>
              <span className="text-muted-foreground">{c.status}</span>
              <span className="ml-auto flex items-center gap-2 tabular-nums text-muted-foreground">
                {c.timeMs != null && <span>{c.timeMs} ms</span>}
                {c.memoryKb != null && <span>{(c.memoryKb / 1024).toFixed(1)} MB</span>}
              </span>
            </summary>
            {c.isHidden ? <p className="px-3 pb-2 text-muted-foreground">Details of hidden tests are not shown.</p> : (
              <div className="space-y-1.5 px-3 pb-2">
                <div className="text-muted-foreground">Input</div><Pre>{c.input ?? ""}</Pre>
                <div className="text-muted-foreground">Expected</div><Pre>{c.expected ?? ""}</Pre>
                <div className="text-muted-foreground">Actual</div><Pre>{c.actual ?? ""}</Pre>
                {c.stderr && (
                  <>
                    <div className="text-danger">Standard Error</div>
                    <Pre tone="error">{c.stderr}</Pre>
                  </>
                )}
              </div>
            )}
          </details>
        ))}
      </div>
    </div>
  );
}

function RunSections({ r }: { r: RunResult }) {
  return (
    <div className="space-y-3">
      {r.examples && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-foreground">Examples</div>
          <CasesResult r={r.examples} kind="samples" />
        </div>
      )}
      {r.custom && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-foreground">Custom input</div>
          <CustomResult r={r.custom} />
        </div>
      )}
    </div>
  );
}

export function OutputConsole({ runs, running, stdin, onStdin }: { runs: RunLog[]; running: boolean; stdin: string; onStdin: (v: string) => void }) {
  const langLabel = useLanguages((s) => s.label);
  const [tab, setTab] = useState<"output" | "input">("output");
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { setSel(null); }, [runs.length]); // follow the newest run
  const run = sel != null ? runs.find((r) => r.id === sel) : runs[runs.length - 1];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-border px-2">
        {(["output", "input"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn("px-2.5 py-2 text-xs font-medium capitalize", tab === t ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground")}>{t === "input" ? "Custom input" : "Output"}</button>
        ))}
        {running && <span className="ml-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Spinner className="h-3 w-3" />Running…</span>}
        {runs.length > 1 && tab === "output" && (
          <select aria-label="Earlier runs" className="ml-auto h-6 rounded border border-input bg-background px-1 text-xs" value={run?.id} onChange={(e) => setSel(Number(e.target.value))}>
            {runs.map((r) => <option key={r.id} value={r.id}>{new Date(r.at).toLocaleTimeString()} · {r.type}</option>)}
          </select>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "input" ? (
          <Textarea value={stdin} onChange={(e) => onStdin(e.target.value)} placeholder="Text given to your program on stdin when you press Run" className="h-full min-h-[80px] font-mono text-xs" aria-label="Custom input" />
        ) : !run ? (
          <p className="text-sm text-muted-foreground">Press Run to test your code on the examples and your custom input. Submit also runs the hidden tests.</p>
        ) : (
          <div className="space-y-2">
            {run.by && <p className="text-xs text-muted-foreground">{run.type === "submission" ? "Submitted" : "Run"} by {run.by.name} ({run.by.role}){run.language ? ` · ${langLabel(run.language)}` : ""}</p>}
            {run.type === "error" ? <Pre tone="error">{run.error?.message ?? "Execution failed"}</Pre>
              : run.type === "run" ? <RunSections r={run.result as RunResult} />
              : <CasesResult r={run.result as RunSummary} kind="submission" />}
          </div>
        )}
      </div>
    </div>
  );
}
