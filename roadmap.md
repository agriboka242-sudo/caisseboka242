# Authentification et multi-boutiques
- [x] Inscription avec profil, puis assistant de création d'une boutique unique.
- [x] Contrôles d'accès, déconnexion et récupération du mot de passe.
- [x] 20 tests automatisés, formulaires publics, redirections sans session et vérification des contraintes et politiques en base.
- [ ] Tests réels d'inscription, connexion, création, déconnexion, récupération et isolation entre deux comptes : bloqués par l'absence de compte autorisé, création du compte de test refusée.
- [x] Migrations SQL présentées et appliquées ; changements prêts à enregistrer.
# Espace Super Admin
- [x] 10 pages /admin, validation transactionnelle des paiements, journal d'audit, forfaits, paramètres.
- [x] Page Abonnement commerçant : choix du forfait, instructions, déclaration du paiement mobile money avec preuve, suivi.
- [ ] Vérification réelle avec un compte Super Admin : aucun compte n'a encore ce rôle.

# Produits, catégories et stocks
- [x] Catalogue, photos privées, catégories et suppression contrôlée.
- [x] Entrées, sorties, ajustements, inventaires, historique et alertes.
- [x] Isolation boutique, opérations atomiques et identifiants anti-double décompte.
- [x] Tests automatisés et migrations SQL appliquées.
- [ ] Vérification réelle en session commerçant : création du compte de test refusée.

# Caisse et ventes
- [x] Caisse : panier, espèces ou mobile money noté à la main, vente et stock en une seule opération, anti-double décompte.
- [x] Liste des ventes.
- [ ] SasPay pour les forfaits : encaissement depuis l'application, puis activation manuelle par le Super Admin. Connexion sécurisée SasPay à autoriser avant le branchement et les tests.
- [ ] Vérification réelle en session commerçant.

# Notifications de forfait
- [ ] Confirmation sécurisée de réception du paiement par le Super Admin, sans activation automatique.
- [ ] Notifications persistantes : paiement reçu et abonnement activé, avec lecture réservée au destinataire.
- [ ] Cloche commerçant, état lu/non lu et actualisation régulière.
- [ ] Migration SQL présentée, tests des règles et vérification du parcours authentifié.
