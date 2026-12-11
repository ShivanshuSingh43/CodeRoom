import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { BookOpen, History, LayoutDashboard, LogOut, Plus, User as UserIcon } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge, Button } from "@/components/ui";
import { useAuth } from "@/stores/auth";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";

export function AppLayout() {
  const { user, clear } = useAuth();
  const navigate = useNavigate();
  const isInterviewer = user?.role === "interviewer";

  const links = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ...(isInterviewer ? [{ to: "/interviews/new", label: "New interview", icon: Plus }] : []),
    { to: "/interviews", label: "History", icon: History },
    { to: "/problems", label: "Problems", icon: BookOpen },
    { to: "/profile", label: "Profile", icon: UserIcon },
  ];

  const logout = async () => {
    try { await api("/auth/logout", { method: "POST" }); } catch { /* token may already be invalid; clear locally regardless */ }
    clear();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col border-b border-border md:h-screen md:w-56 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:py-4"><Logo to="/dashboard" /><ThemeToggle /></div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0" aria-label="Main">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/dashboard"}
              className={({ isActive }) => cn("flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground", isActive && "bg-muted text-foreground")}>
              <Icon className="h-4 w-4" aria-hidden />{label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden space-y-2 border-t border-border p-3 md:block">
          <div className="text-sm font-medium leading-tight">{user?.name}</div>
          <div className="flex items-center justify-between">
            <Badge tone={isInterviewer ? "primary" : "neutral"}>{user?.role}</Badge>
            <Button variant="ghost" size="sm" onClick={logout}><LogOut className="h-3.5 w-3.5" />Log out</Button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto md:h-screen">
        <div className="mx-auto max-w-6xl p-4 md:p-8"><Outlet /></div>
        <div className="border-t border-border p-3 md:hidden">
          <Button variant="ghost" size="sm" onClick={logout}><LogOut className="h-3.5 w-3.5" />Log out ({user?.name})</Button>
        </div>
      </main>
    </div>
  );
}
