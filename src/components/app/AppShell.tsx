import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { LogOut, Menu, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "./Logo";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  soon?: boolean;
  exact?: boolean;
}

function Nav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav className="grid gap-1">
      {items.map(({ to, label, icon: Icon, soon, exact }) =>
        soon ? (
          <span key={label} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/45">
            <Icon className="size-4" />
            <span className="flex-1">{label}</span>
            <span className="rounded bg-sidebar-accent px-1.5 py-0.5 text-[10px] uppercase tracking-wide">Bientôt</span>
          </span>
        ) : (
          <Link
            key={label}
            to={to}
            onClick={onNavigate}
            activeOptions={{ exact: exact ?? false }}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
            activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-semibold" }}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        ),
      )}
    </nav>
  );
}

export function AppShell({ items, badge, userLabel, home, children, headerActions }: { items: NavItem[]; badge: string; userLabel: string; home: "/app" | "/admin"; children: ReactNode; headerActions?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function signOut() {
    setSigningOut(true);
    setSignOutError(null);
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) { setSignOutError("Déconnexion impossible. Réessayez."); setSigningOut(false); return; }
    navigate({ to: "/auth", replace: true });
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6 bg-sidebar p-4">
      <div className="px-2 pt-2">
        <Logo to={home} inverted />
        <span className="mt-3 inline-block rounded-full bg-sidebar-primary/15 px-2.5 py-0.5 text-xs font-medium text-sidebar-primary">{badge}</span>
      </div>
      <div className="flex-1"><Nav items={items} onNavigate={() => setOpen(false)} /></div>
      <div className="border-t border-sidebar-border pt-4">
        <p className="truncate px-3 text-xs text-sidebar-foreground/60">{userLabel}</p>
        <Button variant="ghost" disabled={signingOut} onClick={signOut} className="mt-2 flex w-full justify-start gap-3 px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent">
          <LogOut className="size-4" /> Déconnexion
        </Button>
        {signOutError && <p role="alert" className="px-3 text-xs text-sidebar-foreground">{signOutError}</p>}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">{sidebar}</aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 border-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>
      <div className="lg:pl-64">
        <header className={`sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur ${headerActions ? "" : "lg:hidden"}`}>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Ouvrir le menu"><Menu /></Button>
          <div className="lg:hidden"><Logo to={home} /></div>
          <div className="ml-auto">{headerActions}</div>
        </header>
        <main className="mx-auto max-w-6xl p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
