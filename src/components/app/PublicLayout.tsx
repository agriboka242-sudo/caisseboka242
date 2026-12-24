import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Logo } from "./Logo";
import { accountQueryOptions, homePathFor } from "@/lib/account";
import { useHydrated } from "@/hooks/use-hydrated";

function SessionButton() {
  const hydrated = useHydrated();
  const { data } = useQuery({ ...accountQueryOptions(), enabled: hydrated });
  if (hydrated && data) {
    return (
      <Button asChild size="sm" className="bg-success text-success-foreground hover:bg-success/90">
        <Link to={homePathFor(data)}>Mon espace</Link>
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="ghost" size="sm"><Link to="/auth">Connexion</Link></Button>
      <Button asChild size="sm" className="bg-success text-success-foreground hover:bg-success/90">
        <Link to="/auth" search={{ mode: "signup" }}>Essai gratuit</Link>
      </Button>
    </div>
  );
}

export function PublicLayout({ children, showLocation = true }: { children: ReactNode; showLocation?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
            <Link to="/fonctionnalites" activeProps={{ className: "text-foreground" }}>Fonctionnalités</Link>
            <Link to="/tarifs" activeProps={{ className: "text-foreground" }}>Tarifs</Link>
          </nav>
          <SessionButton />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <div className="flex gap-5">
            <Link to="/fonctionnalites">Fonctionnalités</Link>
            <Link to="/tarifs">Tarifs</Link>
            <Link to="/auth">Connexion</Link>
          </div>
          <p>© {new Date().getFullYear()} CaisseAfricaPOS{showLocation ? " · Abidjan, Côte d'Ivoire" : ""}</p>
        </div>
      </footer>
    </div>
  );
}
