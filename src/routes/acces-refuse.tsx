import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/acces-refuse")({
  head: () => ({
    meta: [
      { title: "Accès refusé — CaisseAfricaPOS" },
      { name: "description", content: "Vous n'avez pas accès à cette page." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Accès refusé — CaisseAfricaPOS" },
      { property: "og:description", content: "Vous n'avez pas accès à cette page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <ShieldX className="size-12 text-destructive" />
      <h1 className="text-2xl font-bold">Accès refusé</h1>
      <p className="max-w-sm text-muted-foreground">Votre compte n'a pas les droits nécessaires pour ouvrir cette page.</p>
      <Button asChild><Link to="/app">Retour à mon espace</Link></Button>
    </div>
  ),
});
