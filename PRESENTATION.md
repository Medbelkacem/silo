# Silo : présentation détaillée

## 1. L'idée

En Algérie, un commerçant qui vend en ligne ou en gros rencontre souvent trois problèmes :

1. **Où stocker sa marchandise ?** Les entrepôts disponibles sont difficiles à trouver, surtout loin de chez soi.
2. **Comment livrer vite partout ?** Un vendeur de Batna qui livre à Oran ou Ouargla attend plusieurs jours.
3. **Comment encaisser sans risque ?** La plupart des clients paient à la livraison, beaucoup de colis reviennent, et il est difficile de savoir qui a l'argent.

**Silo répond aux trois en un seul parcours : trouver un entrepôt, y placer son stock, puis livrer ses clients depuis le stock le plus proche.**

Exemple : Atlas Électro, à Alger, loue un local à Bab Ezzouar et y envoie 10 télévisions. Quand un client d'Alger commande, le colis part de Bab Ezzouar et arrive le lendemain. Le client paie le livreur en espèces, et Silo enregistre qui doit combien à qui.

Silo est un **registre** : la plateforme ne fait transiter aucun argent. Elle note les montants dus et l'état de chaque paiement.

## 2. Les rôles en détail

### Vendeur (`/s`)

C'est le client principal de Silo.

- **Produits et stock** : son inventaire est **privé**. Il n'existe pas de catalogue public, et les autres vendeurs ne voient pas son stock. Il indique les quantités par lieu (son dépôt, les entrepôts loués) et reçoit une alerte quand un stock passe sous le seuil d'alerte.
- **Recherche d'entrepôts** : par wilaya, surface, type (sec, froid, congélation, sécurisé, extérieur), prix, avec une carte. Il peut enregistrer une recherche et recevoir une alerte quand un nouvel espace correspond.
- **Demande d'espace** : s'il ne trouve rien, il décrit son besoin (« 100 m² au sec à Oran »). Jusqu'à 20 propriétaires sont prévenus et répondent avec une offre. S'il accepte une offre, une demande de réservation est créée.
- **Réservation et transfert** : une fois la réservation acceptée, il envoie un transfert de stock. Le propriétaire compte ce qu'il reçoit, et les écarts éventuels sont enregistrés.
- **Nouvelle livraison** : il choisit le produit, la quantité, le client et le prix encaissé. Silo choisit le lieu le plus proche du client (puis le moins cher), réserve le stock, crée le colis avec son QR code et envoie au client un SMS avec le lien de suivi. Il peut aussi faire livrer à un **point de retrait**.
- **Clients** : pour chaque numéro de téléphone, Silo affiche un niveau de fiabilité calculé sur toute la plateforme : nouveau, fiable, mitigé ou risqué. Seuls les nombres de colis livrés ou retournés apparaissent, jamais les noms des autres vendeurs.
- **Règlements** : ce que la société de livraison lui doit après chaque vente, et les loyers qu'il doit aux propriétaires.

### Propriétaire de stock, ou hôte (`/h`)

- **Espaces** : il publie ses entrepôts avec photos, surface, palettes, services (réception, préparation, livraison, vidéosurveillance, accès 24h/24) et durée minimale. Son organisation doit être **vérifiée** par l'admin avant de publier.
- **Réservations** : il accepte ou refuse les demandes. À l'acceptation, un accord de stockage est généré et l'adresse exacte est révélée au vendeur.
- **Arrivages** : il réceptionne les transferts et confirme les quantités.
- **Commandes à préparer** : il prépare les colis qui partent de son entrepôt. Il voit le produit, la quantité, la commune et l'étiquette QR, mais **jamais le nom, le téléphone ou l'adresse du client**.
- **Points de retrait** : il peut tenir un comptoir où les clients viennent chercher leur colis avec leur code. Il encaisse alors l'argent lui-même.
- **Demandes d'espace** : il reçoit celles qui correspondent à ses espaces et y répond par une offre.

### Société de livraison (`/c`)

- **Tarifs** : un prix et un délai pour chaque trajet entre deux wilayas. C'est ce qui permet à Silo de proposer les sociétés capables de livrer une destination.
- **Colis** : elle les affecte à ses livreurs et suit leur avancement.
- **Livreurs** : elle rattache des comptes livreurs à sa société.
- **Caisse** : pour chaque livreur, l'argent encore en sa possession et celui déjà remis. Quand elle marque une somme reçue, ses frais de livraison passent en payé.
- **Codes bloqués** : après 3 codes faux, le colis est bloqué et seule la société peut le débloquer.

### Livreur (`/k`)

Application pensée pour le téléphone :

1. Il voit ses missions, puis **scanne le QR** au ramassage. Le stock baisse réellement à ce moment-là.
2. Il démarre la livraison : la page de suivi du client affiche alors un **code à 4 chiffres**. Le SMS ne contient jamais le code, seulement le lien.
3. Chez le client, il saisit le code et le montant encaissé. Si le montant diffère, il doit en indiquer la raison : remise, paiement partiel, article manquant.
4. En cas d'échec, il choisit un motif : client absent, injoignable, refus, adresse introuvable, report, pas d'argent. **Au 3ᵉ échec, le colis repart automatiquement** vers le vendeur.
5. **Mode hors ligne** : les actions sont gardées sur le téléphone et envoyées dès que le réseau revient.

### Client final (sans compte)

Il reçoit un SMS avec un lien `/track/…`. La page montre l'historique du colis, le nom de la société, le prénom du livreur et le code de livraison au bon moment. En point de retrait, il donne ce code au comptoir.

### Admin (`/a`)

- Vérification des organisations (hôtes, sociétés de livraison)
- Modération : retrait d'annonces
- **Litiges** : un litige gèle les montants concernés jusqu'à sa résolution
- **Journal d'audit** : chaque changement d'état est enregistré et ne peut être ni modifié ni effacé
- **SMS envoyés**, gestion des utilisateurs et des catégories

## 3. Le cycle de vie d'un colis

```
CREATED → ASSIGNED → PICKED_UP → OUT_FOR_DELIVERY → DELIVERED
                                     ↓
                              DELIVERY_FAILED (×3) → RETURN_IN_TRANSIT → RETURNED
                         ↘ AT_PICKUP_POINT → DELIVERED ou retour après 7 jours
```

La commande suit le colis : `CONFIRMED → IN_DELIVERY → COMPLETED / RETURNED / CANCELLED`.

Ces transitions sont des **machines à états** écrites deux fois avec les mêmes règles : `api/app/domain/transitions.py` côté backend et `web/src/lib/domain/transitions.ts` côté frontend. Une transition interdite est refusée.

## 4. L'argent (registre seulement)

Après une livraison, Silo crée des lignes de règlement :

- **COMPANY** : la société garde ses frais de livraison.
- **Vente** (`BUYER_MARGIN`) : celui qui a encaissé (la société, ou le point de retrait) doit au vendeur le prix encaissé moins les frais.
- **HOST_FEE** : le vendeur doit son loyer mensuel au propriétaire.

Chaque ligne est **due**, **payée** ou **gelée** (en cas de litige). Des notes de 1 à 5 étoiles sont possibles après une livraison ou une location.

## 5. Les technologies

### Backend : `api/`

| Outil | Rôle |
|---|---|
| **Python 3.13 + FastAPI** | API REST, routes organisées par rôle (`seller`, `host`, `company`, `courier`, `admin`, `public`…) |
| **SQLAlchemy 2** | Modèle de données (utilisateurs, organisations, produits, espaces, commandes, colis, règlements…) |
| **Alembic** | Migrations de la base (6 versions) |
| **PostgreSQL 16** | Base de données. `pg_trgm` et `unaccent` donnent une recherche tolérante aux fautes et aux accents ; un trigger interdit de modifier le journal d'événements. |
| **JWT en cookie + Argon2** | Sessions et hachage des mots de passe |
| **HMAC** | Le code à 4 chiffres est calculé, pas stocké : la base ne garde qu'une empreinte |
| **Pydantic** | Validation des données entrantes |
| **uv, pytest, Ruff** | Dépendances, tests, lint |

### Frontend : `web/`

| Outil | Rôle |
|---|---|
| **Next.js 16 (App Router) + React 19 + TypeScript** | Interface, un espace par rôle (`/s`, `/h`, `/c`, `/k`, `/a`) |
| **Tailwind CSS 4** | Mise en forme : barre du bas sur téléphone, menu latéral sur ordinateur |
| **TanStack Query** | Chargement et cache des données de l'API |
| **next-intl** | Français, arabe (de droite à gauche) et anglais |
| **MapLibre** | Carte des entrepôts |
| **html5-qrcode / qrcode** | Scan des QR par le livreur, impression des étiquettes |
| **PWA + Dexie (IndexedDB)** | Application installable, mode hors ligne du livreur |
| **Zod** | Validation des formulaires |
| **Vitest + Playwright** | Tests unitaires et parcours complets dans un vrai navigateur |

### Infrastructure

- **Docker Compose** en local : PostgreSQL sur le port 5477, l'API sur 8010, le site sur 3001.
- **Vercel** : un seul projet avec deux services. `/api/*` va vers FastAPI, tout le reste vers Next.js.
- **SMS** : le fournisseur se configure. En développement, les messages s'affichent dans la console et dans la page admin `/a/sms`.

## 6. Choix importants (voir `DECISIONS.md`)

- **Pas de vente entre commerçants** : Silo sert à stocker et livrer, pas à vendre du gros. Il n'y a ni recherche publique de produits ni panier.
- **Vérification seulement là où elle protège** : un propriétaire doit être vérifié pour publier et une société pour être proposée. Un vendeur n'en a pas besoin puisque son stock est privé.
- **Confidentialité** : l'adresse d'un entrepôt n'apparaît qu'après accord, et l'hôte ne voit jamais les coordonnées du client.
- **Données d'exemple sans étiquette** : la plateforme se présente comme le vrai produit. Les données d'exemple sont repérées seulement en base, pour que `--reset` puisse les retirer.

## 7. Données d'exemple

`cd api && uv run python -m app.demo --reset` charge environ trois mois d'activité :

- 18 organisations : 9 vendeurs, 4 propriétaires de stock, 4 sociétés de livraison, plus l'équipe admin
- 29 comptes, dont 8 livreurs
- 63 produits, 20 entrepôts, 10 points de retrait
- environ 450 livraisons dans tous les états, avec leur historique complet
- règlements, notes, litiges, réservations, transferts et demandes d'espace

Mot de passe de tous les comptes : `silo2026`. La liste des comptes est dans le `README.md`.
