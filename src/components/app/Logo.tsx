import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function LogoMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect
        width="32"
        height="32"
        rx="9"
        className={inverted ? "fill-primary-foreground/10" : "fill-primary"}
      />
      <path
        d="m11.2 7.8 2.9.4 1.5-.8 2.6.7 1.7 2.2 2.8 1.1-.7 2.2 1.1 1.5-1.4 2.5-.3 2.5-1.9 1.8-1 3.2-2 2.3-1.5-2.7-.7-3-1.9-2-1.4-2.8-1.6-2.6-.9-3.2 1.1-1.6z"
        className="fill-primary-foreground"
      />
      <path d="m22.5 22.6 1.1 1.4-.5 3.1-.8-.8.2-2.2z" className="fill-success" />
    </svg>
  );
}

export function Logo({
  to = "/",
  inverted = false,
}: {
  to?: "/" | "/app" | "/admin";
  inverted?: boolean;
}) {
  return (
    <Link to={to} className="flex items-center gap-2">
      <LogoMark inverted={inverted} />
      <span
        className={cn(
          "text-lg font-extrabold tracking-tight",
          inverted ? "text-sidebar-accent-foreground" : "text-primary",
        )}
      >
        Caisse<span className="text-success">AfricaPOS</span>
      </span>
    </Link>
  );
}
