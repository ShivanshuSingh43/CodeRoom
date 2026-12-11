import { create } from "zustand";
import { api } from "@/services/api";
import type { LanguageInfo, LanguageKey } from "@shared/types";

interface LanguagesState {
  configured: boolean;
  loaded: boolean;
  list: LanguageInfo[];
  load: (force?: boolean) => Promise<void>;
  reset: () => void;
  get: (key: LanguageKey) => LanguageInfo | undefined;
  label: (key: LanguageKey) => string;
  monacoId: (key: LanguageKey) => string;
}

let inflight: Promise<void> | null = null;

export const useLanguages = create<LanguagesState>((set, get) => ({
  configured: false,
  loaded: false,
  list: [],
  load: async (force = false) => {
    if (!force && get().loaded) return;
    if (inflight) return inflight;
    inflight = api<{ configured: boolean; languages: LanguageInfo[] }>("/languages")
      .then((res) => {
        set({ configured: res.configured, loaded: true, list: res.languages });
      })
      .catch(() => {
        // Leave current state intact; next navigation or reload can retry.
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  },
  reset: () => set({ configured: false, loaded: false, list: [] }),
  get: (key) => get().list.find((l) => l.key === key),
  label: (key) => get().list.find((l) => l.key === key)?.label ?? key,
  monacoId: (key) => get().list.find((l) => l.key === key)?.monacoId ?? "plaintext",
}));
