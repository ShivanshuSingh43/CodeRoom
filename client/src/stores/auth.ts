import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Role, User } from "@shared/types";

interface AuthState {
  token: string | null;
  user: User | null;
  ready: boolean; // true once the stored token has been validated (or there is none)
  setSession: (token: string, user: User) => void;
  setUser: (user: User) => void;
  clear: () => void;
  setReady: () => void;
}

// The token lives in localStorage so sessions survive reloads. Trade-off: readable by any XSS;
// the app renders no untrusted HTML to keep that risk low.
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      ready: false,
      setSession: (token, user) => set({ token, user, ready: true }),
      setUser: (user) => set({ user }),
      clear: () => set({ token: null, user: null, ready: true }),
      setReady: () => set({ ready: true }),
    }),
    { name: "coderoom.session", partialize: (s) => ({ token: s.token, user: s.user }) }
  )
);

export type { Role };
