# Pizza Hub OS — Démonstration portfolio d'un écosystème de restauration complet

Un prototype complet qui relie commande en ligne marque blanche, borne tactile, caisse POS multi-TVA, écran cuisine KDS, studio d'écrans menus 4K et administration multi-sites au sein d'une même architecture Node.js + WordPress/WooCommerce.

---

## Statut du projet (à lire en premier)

- **Nature** : projet personnel de démonstration et de portfolio (Scénario C), figé sur le périmètre fonctionnel actuel.
- **Exploitation commerciale** : **0 client, 0 revendeur, 0 vente**. Ce projet n'est pas commercialisé.
- **Données** : uniquement des démos fictives (ex. *Slice Up*, catalogue factice en euros).
- **Paiements & e-mails** : **désactivés par défaut** (`STRIPE_ENABLED=false`, `SMTP_ENABLED=false`) ; aucun paiement réel n'est configuré de bout en bout.
- **Fiscalité** : **non certifié NF525**. Les mécanismes de clôture Z chaînée SHA-256 et d'export FEC 18 colonnes sont présentés comme démonstration d'architecture technique, et ne constituent pas une caisse fiscale agréée.
- **Développement** : conçu, architecturé, intégré, revu et testé par Ernest avec assistance IA.

---

## Pourquoi ce projet

Quand un restaurateur indépendant ouvre ou informatise son établissement, il se retrouve souvent à empiler quatre outils incompatibles : une tablette pour les plateformes, une caisse séparée, des tickets papier qui se perdent en cuisine et des écrans muraux figés.

L'intention de départ d'Ernest n'était pas de bâtir une entreprise commerciale, mais de **prouver qu'il pouvait concevoir et assembler un système complet, cohérent et qualitatif de bout en bout**, pensé pour retirer la charge mentale technique au restaurateur : thèmes prédéfinis, synchronisation automatique de la carte et actions en un clic.

---

## Ce que contient le système

| Surface | Technologie | Rôle |
|---|---|---|
| **Site de commande marque blanche** | Thème WordPress (`themes/pizza-hub-storefront`) | Boutique WooCommerce personnalisable avec plusieurs ambiances |
| **Extension de pilotage WordPress** | Plugin PHP (`plugins/pizza-hub-manager`) | Synchronisation catalogue, appairage 1-clic et verrouillage IP local des écrans |
| **Borne tactile salle** | HTML/JS (`public/kiosk.html`) | Prise de commande en salle synchronisée avec la caisse (`AWAITING_PAYMENT`) |
| **Caisse POS multi-TVA** | HTML/JS + Node.js (`public/pos.html`) | Encaissement, ventilation TVA 5,5 / 10 / 20 %, mode hors-ligne, clôture Z technique |
| **Cuisine KDS (3 colonnes)** | HTML/JS + Socket.IO (`public/kitchen.kds2.html`) | Suivi temps réel *Garniture / Four / Comptoir*, minuteurs et appel bipeur |
| **Studio Écrans Menus 4K** | HTML/JS (`public/tv-studio.html`) | Composition de murs d'écrans portrait 9:16 et paysage 16:9 (7 styles, 4 packs) |
| **Suivi client & Table QR** | HTML/JS (`public/pickup.html`, `public/app.html`) | Affichage d'appel en salle et suivi de commande |
| **Super-Admin & Modèle Revendeur** | HTML/JS + API (`public/super-admin.html`, `public/reseller.html`) | Isolation multi-tenant (SQLite RLS applicatif) et gestion de parc |
| **Pont d'impression local** | Node.js (`print-bridge/bridge.js`) | Impression thermique ESC/POS 80 mm avec contrôle d'origine |
| **Landing de démonstration** | HTML/Tailwind (`public/landing.html`) | Page de présentation portfolio honnête (sans offre commerciale trompeuse) |

---

## Aperçus réels des écrans

| Caisse POS comptoir | Cuisine KDS (3 colonnes) |
|---|---|
| ![Caisse POS](docs/screenshots/02-caisse-pos.png) | ![Cuisine KDS](docs/screenshots/03-cuisine-kds.png) |

| Studio Écrans Menus 4K | Borne tactile salle |
|---|---|
| ![Studio Menus 4K](docs/screenshots/04-studio-menus-4k.png) | ![Borne tactile](docs/screenshots/01-borne-commande.png) |

---

## Architecture

```mermaid
flowchart LR
  WP["WordPress + WooCommerce<br/>(Plugin Manager + Thème Storefront)"]
  API["Serveur Node.js / Express<br/>(server.js + routes/ + services/)"]
  DB[("SQLite WAL<br/>Isolation tenant_id")]
  WS["Socket.IO Temps Réel"]

  WP <-->|"REST API + Appairage"| API
  API <--> DB
  API <--> WS

  WS --> KIOSK["Borne Tactile (kiosk.html)"]
  WS --> POS["Caisse POS (pos.html)"]
  WS --> KDS["Cuisine KDS (kitchen.kds2.html)"]
  WS --> TV["Studio Menus 4K (tv-studio.html)"]
  WS --> PICKUP["Retrait & Bipeurs (pickup.html)"]
  POS --> BRIDGE["Print Bridge ESC/POS 80mm"]
```

Détails complets dans [docs/architecture.md](docs/architecture.md).

---

## Parcours de démonstration bout-en-bout

Le scénario complet en 12 étapes (catalogue Slice Up en euros, options, multi-TVA, passage en caisse POS, cuisine KDS, bipeur, Studio Menus 4K, Mode 86 et clôture Z technique) ainsi qu'un script de vidéo démo de 3 à 5 minutes sont documentés dans [docs/demo-bout-en-bout.md](docs/demo-bout-en-bout.md).

---

## Installation locale et prérequis

Prérequis : **Node.js 20+** (testé sur Node 22/24). PHP 8.2+ et WordPress sont optionnels et requis uniquement si vous souhaitez activer l'extension et le thème dans une instance WordPress locale.

```bash
# 1. Installer les dépendances
npm install

# 2. Créer la configuration locale (mode démo, paiements et e-mails désactivés)
cp .env.example .env

# 3. Lancer la suite de tests automatisés
npm test

# 4. Démarrer le serveur de démonstration
npm start
```

Ouvrir ensuite `http://localhost:3000/`.

---

## Variables d'environnement

Toutes les variables sont documentées sans aucune valeur réelle dans [.env.example](.env.example) :
- `DEMO_MODE=true` : active l'environnement de démonstration isolé.
- `STRIPE_ENABLED=false` et `SMTP_ENABLED=false` : désactivent par défaut tout paiement réel et tout envoi d'e-mail externe.
- `SESSION_SECRET`, `ADMIN_SECRET`, `RESELLER_TOKEN_SECRET` : secrets cryptographiques locaux à définir dans `.env`.

---

## Tests et vérifications

La commande `npm test` exécute **46 tests automatisés** (`node:test`) couvrant la logique métier et la sécurité :
- Calculs de prix côté serveur, multi-TVA et anti-altération client (`tests/security-exploits/tour5-redteam-bypasses.test.js`) ;
- Chaînage SHA-256 des clôtures, immutabilité SQLite, export FEC 18 colonnes et idempotence hors-ligne (`tests/v10-suite.test.js`) ;
- Stocks ingrédients, recettes (BOM) et Mode 86 (`tests/inventory-bom.test.js`) ;
- Bipeurs temps réel, suivi commande et catalogue hybride (`tests/buzzer-checklist-catalog.test.js`) ;
- Isolation multi-tenant (RLS applicatif), protection locale IP/appairage, anti-SSRF, CSP stricte (0 script inline sur 13 pages HTML) et zéro-trust (`tests/security-hardening-v12.test.js`, `tests/zero-trust-security.test.js`, `tests/security-exploits/*.test.js`).

Résultat vérifié sur cet export : **46/46 tests passants**.

---

## Décisions techniques et limites connues

Les arbitrages d'architecture (choix WordPress/WooCommerce + Node.js, SQLite WAL, synchronisation Socket.IO, hors-ligne POS, verrouillage IP local) ainsi que tout ce qu'exigerait une vraie mise en production commerciale (certification NF525, intégration paiements réelle, support matériel, haute disponibilité, renommage de marque) sont détaillés dans [docs/decisions-et-limites.md](docs/decisions-et-limites.md).

---

## Étude de marché (résumé honnête)

Une étude de marché menée avant la mise en pause commerciale a montré que :
- la quasi-totalité des briques (commande directe, borne, caisse POS, KDS, écrans TV) existe déjà chez des acteurs établis et certifiés en France et à l'international ;
- le positionnement tarifaire testé (89 € HT/mois logiciel seul, ~217 € HT/mois avec matériel) se heurtait à des éditeurs disposant d'une certification fiscale, d'un support matériel terrain et d'une force commerciale ;
- le projet a donc été volontairement figé en **démonstration portfolio (Scénario C)** plutôt que lancé commercialement.

---

## Homonymes et absence d'affiliation

- **Pizza Hub** : nom déjà utilisé par un thème WordPress tiers et par une marque déposée au Royaume-Uni dans le secteur de la restauration. Ce dépôt n'a aucun lien avec ces entités.
- **NodeCore** : nom déjà utilisé par un projet open source actif (dRPC). Aucun lien ni affiliation.

---

## Documentation complémentaire

- [docs/audit-avant-github.md](docs/audit-avant-github.md) : audit complet, inventaire et exclusions avant publication
- [docs/architecture.md](docs/architecture.md) : architecture technique, routes et flux de données
- [docs/demo-bout-en-bout.md](docs/demo-bout-en-bout.md) : parcours reproductible en 12 étapes et script vidéo
- [docs/decisions-et-limites.md](docs/decisions-et-limites.md) : arbitrages techniques et limites de production
- [docs/securite-et-licences.md](docs/securite-et-licences.md) : contrôles de sécurité vérifiés, risques acceptés et licences
- [CHANGELOG.md](CHANGELOG.md) : journal de bord daté

---

## Licence et crédits

Distribué sous licence **GNU GPL v2 ou ultérieure (`GPL-2.0-or-later`)** par cohérence avec les composants WordPress. Voir [LICENSE](LICENSE).  
Polices web : `Plus Jakarta Sans`, `Barlow Condensed` et `JetBrains Mono` (SIL OFL 1.1).

## Auteur

**Ernest** — conception produit, architecture full-stack (Node.js, Express, SQLite, Socket.IO, PHP/WordPress/WooCommerce, HTML/CSS/Tailwind), sécurité applicative et tests automatisés.
