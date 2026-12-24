# Caisseboka242

PROMPT 1 – INITIALISATION CAISSEAFRICAPOS

Construis la fondation technique de mon SaaS CaisseAfricaPOS.

CaisseAfricaPOS est une solution africaine de point de vente destinée aux commerçants d'Afrique francophone.

Marché initial : Côte d'Ivoire.
Devise par défaut : XOF.
Langue principale : français.
Fuseau horaire par défaut : Africa/Abidjan.
Modèle : SaaS avec abonnement mensuel.
Essai gratuit : 14 jours.
Utilisateurs : un administrateur par boutique et un Super Admin pour toute la plateforme.

STACK :
React, TypeScript, Vite, Tailwind CSS, shadcn/ui et Supabase.

IDENTITÉ :
Bleu nuit, vert, blanc et gris clair.
Interface moderne, premium, minimaliste.

Crée :

La structure complète du projet.

Le système de routage.

Le système de connexion et inscription.

Les pages publiques.

Le layout de l'espace commerçant.

Le layout de l'espace Super Admin.

Les composants communs.

Le système de protection des routes.

Les états de chargement et les messages d'erreur.

Ne crée pas de fausses données présentées comme réelles.

Ne modifie pas le schéma Supabase sans présenter les migrations SQL correspondantes.

Commence par établir les fondations et vérifier leur fonctionnement.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://caisseboka242.lovable.app

## Utilisation hors ligne

L’application peut être installée depuis le navigateur et conserve le shell, les ressources et les dernières données consultées sur cet appareil. Ouvrez en ligne les pages dont vous aurez besoin avant de perdre la connexion.

La caisse met en attente les ventes et les mouvements de stock dans une file locale, puis les synchronise au retour du réseau. Chaque opération conserve son identifiant unique afin qu’une nouvelle tentative ne la duplique pas. Une vente reste en attente si le prix ou la disponibilité du produit a changé; vérifiez-la avant de la ressaisir.

Les autres modifications, notamment la gestion des produits, les paiements et les actions Super Admin, nécessitent encore une connexion. Les données hors ligne sont stockées dans le navigateur de l’appareil.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2a835377-2e6e-486a-bf18-6a93813a5813).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Deploy to GitHub Pages

The `main` branch deploys automatically through `.github/workflows/deploy-pages.yml`.
In the repository settings, enable **Pages → Build and deployment → GitHub Actions** and add
the `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` repository Actions secrets.
Then allow the deployed `https://<owner>.github.io/<repository>/` URL in Supabase's
authentication site and redirect URL settings.
