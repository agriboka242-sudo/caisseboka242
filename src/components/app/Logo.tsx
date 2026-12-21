import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" className={inverted ? "fill-primary-foreground/10" : "fill-primary"} />
      <path d="M9 22 15 9h2l6 13h-3.2l-1.3-3h-5l-1.3 3z" className="fill-primary-foreground" />
      <circle cx="16" cy="16.4" r="1.6" className="fill-success" />
    </svg>
  );
}

export function Logo({ to = "/", inverted = false }: { to?: "/" | "/app" | "/admin"; inverted?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2">
      <LogoMark inverted={inverted} />
      <span className={cn("text-lg font-extrabold tracking-tight", inverted ? "text-sidebar-accent-foreground" : "text-primary")}>
        Caisse<span className="text-success">AfricaPOS</span>
      </span>
    </Link>
  );
}
