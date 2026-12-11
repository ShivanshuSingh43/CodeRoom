import { Link } from "react-router-dom";
import { Code2, Eye, ListChecks, Video, Users, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui";
import { useAuth } from "@/stores/auth";

const FEATURES = [
  { icon: Code2, title: "One shared editor", text: "Monaco with live sync. Both of you see the same code, with lock and read-only controls for the interviewer." },
  { icon: Video, title: "Video that stays out of the way", text: "Camera, microphone and screen share via LiveKit, inside the room. Optional, and always visibly on or off." },
  { icon: ListChecks, title: "Real test execution", text: "Run examples and submit against hidden tests in an isolated sandbox. Candidates never see the hidden cases." },
  { icon: Eye, title: "Honest activity signals", text: "Tab switches, focus loss, paste and fullscreen exits, shown as observed events with context, never as a verdict." },
  { icon: Users, title: "Built for two", text: "One interviewer, one candidate, one room. An invite link, a timer, and nothing else in the way." },
  { icon: ShieldCheck, title: "Evaluation you control", text: "Rate, write feedback, and decide what the candidate sees. Private notes stay private." },
];

export default function Landing() {
  const { token } = useAuth();
  return (
    <div className="min-h-full">
      <header className="mx-auto flex max-w-6xl items-center justify-between p-4">
        <Logo />
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          {token ? <Link to="/dashboard"><Button size="sm">Open dashboard</Button></Link> : (
            <>
              <Link to="/login"><Button variant="ghost" size="sm">Log in</Button></Link>
              <Link to="/register"><Button size="sm">Get started</Button></Link>
            </>
          )}
        </nav>
      </header>
      <section className="mx-auto max-w-3xl px-4 pb-16 pt-16 text-center md:pt-24">
        <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">A room for technical interviews.</h1>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          Write code together, talk face to face, run it against real tests, and finish with a structured evaluation. For DSA practice, mock interviews, and hiring.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/register"><Button>Create an account</Button></Link>
          <Link to="/login"><Button variant="outline">Join an interview</Button></Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-px overflow-hidden rounded-lg border border-border bg-border px-0 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="bg-background p-6">
            <Icon className="mb-3 h-5 w-5 text-primary" aria-hidden />
            <h2 className="mb-1 font-medium">{title}</h2>
            <p className="text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-3xl px-4 py-16">
        <h2 className="mb-2 text-lg font-semibold">What monitoring can and cannot see</h2>
        <p className="text-sm text-muted-foreground">
          CodeRoom reports browser events from the interview tab: tab or window switches, focus changes, paste and copy inside the editor (sizes only, never contents), and fullscreen exits.
          It cannot see other devices or other applications, and none of these events prove misconduct. Candidates are told before joining, and interviewers see the events as context, not as a score of guilt.
        </p>
      </section>
      <footer className="border-t border-border p-6 text-center text-xs text-muted-foreground">CodeRoom</footer>
    </div>
  );
}
