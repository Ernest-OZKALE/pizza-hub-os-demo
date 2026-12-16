# Pizza Hub OS

Un écosystème complet pour la restauration indépendante que j'ai conçu et développé de bout en bout : site de commande en ligne marque blanche, borne tactile salle, caisse POS multi-TVA, écran cuisine KDS temps réel, studio d'écrans menus 4K, pont d'impression thermique ESC/POS et console multi-sites.

---

## À propos de ce dépôt

Ce projet est une **démonstration technique et portfolio** figée sur son périmètre actuel :
- **Données de démo** : catalogue fictif (*Slice Up*, devise euro), aucune donnée client réelle.
- **Paiements et e-mails** : désactivés par défaut en local (`STRIPE_ENABLED=false`, `SMTP_ENABLED=false`).
- **Fiscalité** : la clôture Z chaînée SHA-256 et l'export au format FEC 18 colonnes sont une démonstration d'architecture technique ; le logiciel n'est pas certifié NF525.

---

## Pourquoi j'ai construit Pizza Hub OS

En restauration rapide ou pizzeria indépendante, ouvrir ou informatiser son établissement oblige souvent à empiler quatre outils incompatibles : une tablette pour les plateformes, une caisse séparée, des tickets papier qui se perdent au four et des écrans muraux figés.

Mon objectif a été de concevoir un système cohérent de A à Z qui retire toute cette complexité technique au restaurateur : une seule carte synchronisée partout, des thèmes prédéfinis, des actions en un clic et une communication temps réel entre la salle, le comptoir et la cuisine.

---

## Ce que contient le système

| Surface | Technologie | Rôle |
|---|---|---|
| **Site de commande marque blanche** | Thème WordPress (`themes/pizza-hub-storefront`) | Boutique WooCommerce personnalisable avec ambiances prédéfinies |
| **Extension de pilotage WordPress** | Plugin PHP (`plugins/pizza-hub-manager`) | Synchronisation catalogue, appairage 1-clic et verrouillage IP local des écrans |
| **Borne tactile salle** | HTML / JS (`public/kiosk.html`) | Prise de commande en salle synchronisée avec la caisse (`AWAITING_PAYMENT`) |
| **Caisse POS multi-TVA** | HTML / JS + Node.js (`public/pos.html`) | Encaissement, ventilation TVA 5,5 / 10 / 20 %, mode hors-ligne, clôture Z technique |
| **Cuisine KDS (3 colonnes)** | HTML / JS + Socket.IO (`public/kitchen.kds2.html`) | Suivi temps réel *Garniture / Four / Comptoir*, minuteurs et appel bipeur |
| **Studio Écrans Menus 4K** | HTML / JS (`public/tv-studio.html`) | Composition de murs d'écrans portrait 9:16 et paysage 16:9 (7 styles, 4 packs) |
| **Suivi client & Table QR** | HTML / JS (`public/pickup.html`, `public/app.html`) | Affichage d'appel en salle et suivi de commande |
| **Super-Admin & Modèle Revendeur** | HTML / JS + API (`public/super-admin.html`, `public/reseller.html`) | Isolation multi-tenant (SQLite RLS applicatif) et gestion de parc |
| **Pont d'impression local** | Node.js (`print-bridge/bridge.js`) | Impression thermique ESC/POS 80 mm avec contrôle d'origine |
| **Page de présentation** | HTML / Tailwind (`public/landing.html`) | Présentation interactive du projet et simulateur local |

---

## Aperçus des écrans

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

Le scénario complet en 12 étapes (catalogue Slice Up en euros, options, multi-TVA, passage en caisse POS, cuisine KDS, bipeur, Studio Menus 4K, Mode 86 et clôture Z technique) est documenté dans [docs/demo-bout-en-bout.md](docs/demo-bout-en-bout.md).

---

## Installation locale

Prérequis : **Node.js 20+**. PHP 8.2+ et WordPress sont optionnels et nécessaires uniquement pour activer l'extension et le thème dans une instance WordPress locale.

```bash
# 1. Installer les dépendances
npm install

# 2. Copier la configuration locale (mode démo, paiements et e-mails désactivés)
cp .env.example .env

# 3. Lancer la suite de 46 tests automatisés
npm test

# 4. Démarrer le serveur local
npm start
```

Ouvrir ensuite `http://localhost:3000/`.

---

## Variables d'environnement

Toutes les variables sont documentées dans [.env.example](.env.example) :
- `DEMO_MODE=true` : active l'environnement de démonstration isolé.
- `STRIPE_ENABLED=false` et `SMTP_ENABLED=false` : désactivent par défaut tout paiement réel et tout envoi d'e-mail externe.
- `SESSION_SECRET`, `ADMIN_SECRET`, `RESELLER_TOKEN_SECRET` : secrets cryptographiques locaux à définir dans `.env`.

---

## Tests et sécurité

La commande `npm test` exécute **46 tests automatisés** (`node:test`) :
- Calculs de prix côté serveur, multi-TVA et anti-altération client (`tests/security-exploits/tour5-redteam-bypasses.test.js`) ;
- Chaînage SHA-256 des clôtures, immutabilité SQLite, export FEC 18 colonnes et idempotence hors-ligne (`tests/v10-suite.test.js`) ;
- Stocks ingrédients, recettes (BOM) et Mode 86 (`tests/inventory-bom.test.js`) ;
- Bipeurs temps réel, suivi commande et catalogue hybride (`tests/buzzer-checklist-catalog.test.js`) ;
- Isolation multi-tenant (RLS applicatif), protection locale IP/appairage, anti-SSRF, CSP stricte (0 script inline sur 13 pages HTML) et zéro-trust (`tests/security-hardening-v12.test.js`, `tests/zero-trust-security.test.js`, `tests/security-exploits/*.test.js`).

---

## Documentation complémentaire

- [docs/architecture.md](docs/architecture.md) : architecture technique, routes et flux temps réel
- [docs/demo-bout-en-bout.md](docs/demo-bout-en-bout.md) : parcours reproductible en 12 étapes
- [docs/decisions-et-limites.md](docs/decisions-et-limites.md) : arbitrages techniques et limites connues
- [docs/securite-et-licences.md](docs/securite-et-licences.md) : contrôles de sécurité vérifiés, assets et licences
- [SECURITY.md](SECURITY.md) : politique de sécurité
- [CHANGELOG.md](CHANGELOG.md) : journal de bord

---

## Licence

Distribué sous licence **GNU GPL v2 ou ultérieure (`GPL-2.0-or-later`)** par cohérence avec les composants WordPress. Voir [LICENSE](LICENSE).

## Auteur

**Ernest OZKALE** — conception produit, architecture full-stack (Node.js, Express, SQLite, Socket.IO, PHP / WordPress / WooCommerce, HTML / CSS / Tailwind), sécurité applicative et tests automatisés.
