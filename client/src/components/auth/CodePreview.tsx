import { useEffect, useState } from "react";

const SAMPLE_LINES = [
  "function twoSum(nums: number[], target: number) {",
  "  const seen = new Map<number, number>();",
  "  for (let i = 0; i < nums.length; i++) {",
  "    const need = target - nums[i];",
  "    if (seen.has(need)) return [seen.get(need)!, i];",
  "    seen.set(nums[i], i);",
  "  }",
  "  return [];",
  "}",
];

const FULL_TEXT = SAMPLE_LINES.join("\n");
const TYPE_MS = 55;
const PAUSE_END_MS = 2800;
const PAUSE_START_MS = 600;

export function CodePreview() {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false
  );
  const [count, setCount] = useState(() => (reducedMotion ? FULL_TEXT.length : 0));

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) setCount(FULL_TEXT.length);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setCount(FULL_TEXT.length);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const clear = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    const scheduleNext = (current: number) => {
      clear();
      if (cancelled || document.visibilityState === "hidden") return;

      if (current < FULL_TEXT.length) {
        timer = setTimeout(() => {
          setCount((prev) => {
            const next = Math.min(prev + 1, FULL_TEXT.length);
            scheduleNext(next);
            return next;
          });
        }, TYPE_MS);
      } else {
        timer = setTimeout(() => {
          setCount(0);
          timer = setTimeout(() => scheduleNext(0), PAUSE_START_MS);
        }, PAUSE_END_MS);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        clear();
      } else {
        setCount((prev) => {
          scheduleNext(prev);
          return prev;
        });
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    scheduleNext(count);

    return () => {
      cancelled = true;
      clear();
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // Intentionally runs on reducedMotion changes only; internal state drives next ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const visible = reducedMotion ? FULL_TEXT : FULL_TEXT.slice(0, count);
  const lines = visible.split("\n");

  return (
    <div
      aria-hidden="true"
      className="rounded-lg border border-border bg-background/90 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="ml-2 font-mono text-[11px] text-muted-foreground">solution.ts</span>
        </div>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Illustration
        </span>
      </div>
      <div className="relative p-4 font-mono text-xs leading-6 text-foreground/90">
        <div className="min-h-[216px]">
          {SAMPLE_LINES.map((_, idx) => {
            const lineText = lines[idx] ?? "";
            const isCaretLine = !reducedMotion && idx === lines.length - 1;
            const showPeerCursor = idx === 4 && lineText.length >= 20;
            return (
              <div key={idx} className="flex items-center gap-3 whitespace-pre">
                <span className="w-4 select-none text-right text-[11px] text-muted-foreground/50">
                  {idx + 1}
                </span>
                <span className="relative">
                  <span>{lineText}</span>
                  {isCaretLine && (
                    <span className="ml-0.5 inline-block h-4 w-[2px] align-middle bg-primary motion-safe:animate-auth-caret" />
                  )}
                  {showPeerCursor && (
                    <span className="ml-2 inline-flex items-center gap-1 align-middle">
                      <span className="inline-block h-3.5 w-[2px] bg-success" />
                      <span className="rounded bg-success/15 px-1 py-px text-[10px] leading-tight text-success">
                        peer cursor
                      </span>
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
