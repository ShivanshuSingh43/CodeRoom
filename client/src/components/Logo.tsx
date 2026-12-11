import { Link } from "react-router-dom";

export const Logo = ({ to = "/" }: { to?: string }) => (
  <Link to={to} className="flex items-center gap-2 font-display text-base font-semibold tracking-tight">
    <img src="/logo.png" alt="" className="h-7 w-7 rounded-md object-cover" />
    CodeRoom
  </Link>
);
