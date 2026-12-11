import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "@/components/RequireAuth";
import { Toaster } from "@/components/Toaster";
import { PageLoading } from "@/components/ui";
import { AppLayout } from "@/layouts/AppLayout";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useLanguages } from "@/stores/languages";
import type { User } from "@shared/types";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";

// Heavier pages (Monaco, LiveKit) load on demand.
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const CreateInterview = lazy(() => import("@/pages/CreateInterview"));
const JoinInterview = lazy(() => import("@/pages/JoinInterview"));
const History = lazy(() => import("@/pages/History"));
const Report = lazy(() => import("@/pages/Report"));
const Profile = lazy(() => import("@/pages/Profile"));
const Problems = lazy(() => import("@/pages/Problems"));
const Workspace = lazy(() => import("@/pages/Workspace"));

export default function App() {
  const { token, setUser, clear, setReady } = useAuth();
  const loadLanguages = useLanguages((s) => s.load);
  const resetLanguages = useLanguages((s) => s.reset);

  // Validate any stored session once on load.
  useEffect(() => {
    if (!token) { setReady(); return; }
    api<{ user: User }>("/auth/me").then((r) => { setUser(r.user); setReady(); }).catch(() => clear());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (token) void loadLanguages();
    else resetLanguages();
  }, [token, loadLanguages, resetLanguages]);

  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route element={<RequireAuth />}>
            <Route path="/join/:roomId" element={<JoinInterview />} />
            <Route path="/interviews/:roomId/room" element={<Workspace />} />
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/interviews" element={<History />} />
              <Route path="/interviews/:roomId/report" element={<Report />} />
              <Route path="/problems" element={<Problems />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>

          <Route element={<RequireAuth role="interviewer" />}>
            <Route element={<AppLayout />}>
              <Route path="/interviews/new" element={<CreateInterview />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster />
    </BrowserRouter>
  );
}
