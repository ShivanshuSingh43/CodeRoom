import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/stores/auth";
import { PageLoading } from "@/components/ui";
import type { Role } from "@shared/types";

export function RequireAuth({ role }: { role?: Role }) {
  const { token, user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <PageLoading />;
  if (!token || !user) return <Navigate to="/login" replace state={{ next: location.pathname + location.search }} />;
  if (role && user.role !== role) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
