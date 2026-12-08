# Authentification et multi-boutiques
- [x] Inscription avec profil, puis assistant de création d'une boutique unique.
- [x] Contrôles d'accès, déconnexion et récupération du mot de passe.
- [x] 20 tests automatisés, formulaires publics, redirections sans session et vérification des contraintes et politiques en base.
- [ ] Tests réels d'inscription, connexion, création, déconnexion, récupération et isolation entre deux comptes : bloqués par l'absence de compte autorisé, création du compte de test refusée.
- [x] Migrations SQL présentées et appliquées ; changements prêts à enregistrer.
# Espace Super Admin
- [x] 10 pages /admin, validation transactionnelle des paiements, journal d'audit, forfaits, paramètres.
- [ ] Formulaire commerçant pour déclarer un paiement avec preuve (non demandé dans cette étape).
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
- [ ] SasPay : en attente de l'usage voulu (caisse, abonnements ou les deux), de la clé API et du secret de webhook. Le fichier SKILL.md SasPay reçu sert de référence.
- [ ] Vérification réelle en session commerçant.
