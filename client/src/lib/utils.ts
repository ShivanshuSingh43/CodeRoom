import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const formatDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export const formatDuration = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${String(s).padStart(2, "0")}s`;
};

export const TOPIC_LABELS: Record<string, string> = {
  arrays: "Arrays", strings: "Strings", "binary-search": "Binary Search", recursion: "Recursion",
  "linked-lists": "Linked Lists", stack: "Stack", queue: "Queue", trees: "Trees", graphs: "Graphs",
  "dynamic-programming": "Dynamic Programming", greedy: "Greedy", sorting: "Sorting", hashing: "Hashing",
};
