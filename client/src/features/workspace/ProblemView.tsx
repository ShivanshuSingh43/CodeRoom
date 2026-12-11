import { Badge, difficultyTone } from "@/components/ui";
import { TOPIC_LABELS } from "@/lib/utils";
import type { Problem } from "@shared/types";

// All problem text is rendered as plain text (never as HTML), so a custom problem cannot inject markup.
const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-1.5"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>{children}</section>
);
const Code = ({ children }: { children: string }) => (
  <pre className="overflow-x-auto whitespace-pre rounded-md bg-muted px-3 py-2 font-mono text-xs">{children.replace(/\n$/, "") || " "}</pre>
);

export function ProblemView({ problem, showComplexity = true }: { problem: Problem; showComplexity?: boolean }) {
  return (
    <div className="space-y-5 text-sm">
      <div className="space-y-2">
        <h2 className="text-base font-semibold">{problem.title}</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={difficultyTone(problem.difficulty)}>{problem.difficulty}</Badge>
          {problem.topics.map((t) => <Badge key={t}>{TOPIC_LABELS[t] ?? t}</Badge>)}
        </div>
      </div>
      <p className="whitespace-pre-wrap leading-relaxed">{problem.description}</p>
      {(problem.inputFormat || problem.outputFormat) && (
        <Block title="Format">
          {problem.inputFormat && <p><span className="text-muted-foreground">Input: </span>{problem.inputFormat}</p>}
          {problem.outputFormat && <p><span className="text-muted-foreground">Output: </span>{problem.outputFormat}</p>}
        </Block>
      )}
      {problem.examples.length > 0 && (
        <Block title="Examples">
          <div className="space-y-3">
            {problem.examples.map((e, i) => (
              <div key={i} className="space-y-1">
                <div className="text-xs text-muted-foreground">Example {i + 1}</div>
                <Code>{`Input:\n${e.input}`}</Code>
                <Code>{`Output:\n${e.output}`}</Code>
                {e.explanation && <p className="text-xs text-muted-foreground">{e.explanation}</p>}
              </div>
            ))}
          </div>
        </Block>
      )}
      {problem.constraints.length > 0 && (
        <Block title="Constraints"><ul className="list-disc space-y-0.5 pl-5">{problem.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul></Block>
      )}
      {showComplexity && (problem.expectedComplexity.time || problem.expectedComplexity.space) && (
        <Block title="Expected complexity"><p>Time {problem.expectedComplexity.time || "—"} · Space {problem.expectedComplexity.space || "—"}</p></Block>
      )}
      <p className="text-xs text-muted-foreground">{problem.hiddenTestCaseCount > 0 ? `${problem.hiddenTestCaseCount} hidden tests run when you submit.` : "This problem has no hidden tests; use the examples."}</p>
    </div>
  );
}
