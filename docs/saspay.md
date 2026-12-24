# Paiement des abonnements avec SasPay

Cette intégration concerne les abonnements de la plateforme. Les ventes en caisse restent enregistrées selon leur parcours existant.

## Configuration

1. Appliquer `drizzle/migrations/0011_saspay.sql` à la base Supabase après les migrations précédentes.
2. Dans les secrets du serveur Lovable, définir `SASPAY_API_KEY`. Utiliser une clé `sk_test_…` pour le bac à sable ou `sk_live_…` en production, avec le droit PAYIN. Les tests ne prolongent aucun abonnement.
3. Dans le tableau de bord SasPay, créer un webhook vers `https://VOTRE-DOMAINE/api/saspay/webhook` et abonner `transaction.success`. Définir son secret de signature dans `SASPAY_WEBHOOK_SECRET` côté serveur.
4. Le serveur doit aussi disposer de `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` et `SUPABASE_SERVICE_ROLE_KEY` pour l’authentification et l’écriture contrôlée en base. Ne préfixer aucun secret par `VITE_`.

Le déploiement doit exécuter le serveur TanStack. GitHub Pages héberge des fichiers statiques et ne peut pas exécuter ces fonctions ou recevoir les webhooks.

Le prix et la durée proviennent du forfait en base. Le serveur vérifie le paiement auprès de SasPay avant toute activation. Le traitement en base est atomique et une même demande conserve sa clé d’idempotence. Le client peut aussi vérifier le paiement depuis la page Abonnement après redirection. Le parcours de déclaration manuelle reste disponible.

Références officielles [OpenAPI](https://docs.saspay.me/api-reference/openapi.json) et [webhooks](https://docs.saspay.me/api-reference/webhooks).
