import { useState, type FormEvent } from "react";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { toast } from "@/stores/toast";
import type { User } from "@shared/types";

export default function Profile() {
  const { user, setUser } = useAuth();
  const p = (user?.profile ?? {}) as Record<string, string | string[] | undefined>;
  const [f, setF] = useState({
    name: user?.name ?? "", headline: (p.headline as string) ?? "", bio: (p.bio as string) ?? "",
    company: (p.company as string) ?? "", github: (p.github as string) ?? "", skills: ((p.skills as string[]) ?? []).join(", "),
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ user: User }>("/auth/me", {
        method: "PATCH",
        body: { name: f.name, profile: { headline: f.headline, bio: f.bio, company: f.company, github: f.github, skills: f.skills.split(",").map((s) => s.trim()).filter(Boolean) } },
      });
      setUser(res.user);
      toast.success("Profile saved");
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={save} className="mx-auto max-w-xl space-y-6">
      <div><h1 className="text-xl font-semibold">Profile</h1><p className="text-sm text-muted-foreground">{user?.email} · {user?.role}</p></div>
      <Card className="space-y-4 p-5">
        <Field label="Name" htmlFor="n"><Input id="n" required minLength={2} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Headline" htmlFor="h"><Input id="h" value={f.headline} onChange={(e) => set("headline", e.target.value)} /></Field>
        <Field label="Company" htmlFor="c"><Input id="c" value={f.company} onChange={(e) => set("company", e.target.value)} /></Field>
        <Field label="GitHub" htmlFor="g"><Input id="g" value={f.github} onChange={(e) => set("github", e.target.value)} /></Field>
        <Field label="Skills" htmlFor="s" hint="Comma separated"><Input id="s" value={f.skills} onChange={(e) => set("skills", e.target.value)} /></Field>
        <Field label="Bio" htmlFor="b"><Textarea id="b" value={f.bio} onChange={(e) => set("bio", e.target.value)} /></Field>
      </Card>
      <div className="flex justify-end"><Button type="submit" loading={busy}>Save changes</Button></div>
    </form>
  );
}
