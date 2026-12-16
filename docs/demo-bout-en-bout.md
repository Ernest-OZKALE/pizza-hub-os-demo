# Parcours de démonstration bout-en-bout — Pizza Hub OS

Ce document décrit le parcours complet reproductible en local (données fictives **Slice Up**, devise **EUR**, aucun paiement réel, aucune certification fiscale NF525).

---

## 1. Prérequis et lancement local

```bash
# 1. Installer les dépendances Node.js (Node 20 ou 22 recommandé)
npm install

# 2. Copier la configuration d'exemple (mode démo, Stripe et SMTP désactivés)
cp .env.example .env

# 3. Lancer la suite complète de 46 tests automatisés
npm test

# 4. Démarrer le serveur local de démonstration
npm start
```

Une fois le serveur lancé sur `http://localhost:3000`, ouvrir les écrans suivants dans des onglets distincts :
- **Accueil / Présentation démo** : `http://localhost:3000/`
- **Borne tactile salle** : `http://localhost:3000/kiosk.html`
- **Caisse POS comptoir** : `http://localhost:3000/pos.html`
- **Cuisine KDS (3 colonnes)** : `http://localhost:3000/kitchen.kds2.html`
- **Studio Écrans Menus 4K** : `http://localhost:3000/tv-studio`
- **Écran retrait client** : `http://localhost:3000/pickup.html`

---

## 2. Scénario reproductible en 12 étapes

1. **Catalogue & Borne (`kiosk.html`)** : ouvrir la borne tactile avec le catalogue fictif Slice Up en euros (Margherita 12,50 €, Reine 14,00 €, Quatre Fromages 14,50 €, Tiramisu 5,50 €, San Pellegrino 3,80 €).
2. **Options & suppléments** : ajouter deux produits avec options/suppléments (calculés côté serveur).
3. **Vérification prix et multi-TVA** : contrôler la ventilation 5,5 % (boissons emportées / produits éligibles), 10 % (restauration immédiate) et 20 % (alcools / prestations).
4. **Création de la commande** : valider la commande ; si réglée au comptoir, elle passe en statut `AWAITING_PAYMENT`.
5. **Paiement** : en mode démonstration, les paiements réels Stripe/TPE sont **désactivés** (`STRIPE_ENABLED=false`, état honnête : *paiement non configuré en production / simulation locale uniquement*).
6. **Caisse POS (`pos.html`)** : la commande apparaît en caisse avec son numéro, son détail et son total TTC. L'opérateur peut simuler un encaissement mixte (CB / espèces / titres-restaurant).
7. **Cuisine KDS (`kitchen.kds2.html`)** : dès validation, le bon arrive en temps réel sur l'écran cuisine dans la colonne `1. Garniture & Étirage`.
8. **Changement de statut** : déplacer le bon vers `2. Four & Cuisson`, puis `3. Comptoir & Retrait` (`Prête au comptoir`).
9. **Écran retrait & bipeur (`pickup.html`)** : le numéro de commande / bipeur se synchronise pour appeler le client.
10. **Studio Écrans Menus 4K (`tv-studio.html`)** : composer un mur de 2 ou 3 écrans portrait `9:16` ou paysage `16:9` parmi les 7 styles inclus.
11. **Rupture de stock (Mode 86)** : désactiver un ingrédient ou produit ; le catalogue et les écrans se synchronisent (prouvé par `tests/inventory-bom.test.js`).
12. **Clôture Z (démonstration technique)** : consulter le journal chaîné SHA-256 et l'export au format FEC 18 colonnes (prouvé par `tests/v10-suite.test.js` — **sans prétendre à une conformité fiscale NF525**).

---

## 3. Ce qui est prouvé vs ce qui ne l'est pas

### Prouvé par tests automatisés (`npm test` : 46/46 passants)
- **Calculs, multi-TVA, options côté serveur et anti-altération prix** (`tests/security-exploits/tour5-redteam-bypasses.test.js`, `tests/saas-billing` dans `v10-suite.test.js`).
- **Chaînage SHA-256, immutabilité SQLite des clôtures et export FEC 18 colonnes** (`tests/v10-suite.test.js`).
- **Mode hors-ligne POS avec idempotence par `client_uuid`** (`tests/v10-suite.test.js`).
- **Stocks ingrédients, recettes (BOM), marge food-cost, Mode 86 et restauration sur annulation** (`tests/inventory-bom.test.js`).
- **Bipeurs temps réel & suivi commande** (`tests/buzzer-checklist-catalog.test.js`).
- **Isolation multi-tenant (RLS applicatif), protection locale par IP/appairage et zéro-trust** (`tests/security-hardening-v12.test.js`, `tests/zero-trust-security.test.js`).
- **Hygiène CSP stricte (0 script inline sur 13 pages HTML)** (`tests/security-exploits/tour4-csp-and-prod-env.test.js`).

### Non prouvé / volontairement hors périmètre (Scénario C)
- **Paiements réels Stripe / TPE bancaires** : désactivés en démonstration.
- **Certification fiscale NF525** : non certifié ; la clôture Z est une démonstration d'architecture technique, pas une caisse fiscale agréée.
- **Déploiement WordPress/WooCommerce multi-boutiques en production** : le code de l'extension et du thème est inclus et vérifié syntaxiquement, mais nécessite une instance WordPress locale pour être activé.

---

## 4. Captures réelles des écrans

- [Borne de commande](screenshots/01-borne-commande.png)
- [Caisse POS](screenshots/02-caisse-pos.png)
- [Cuisine KDS (3 colonnes)](screenshots/03-cuisine-kds.png)
- [Studio Écrans Menus 4K](screenshots/04-studio-menus-4k.png)
- [Écran Retrait client](screenshots/05-suivi-retrait.png)

---

## 5. Script de vidéo démo (3 à 5 minutes)

- **0:00 – 0:35 (Problème & intention)** : expliquer le point de départ d'Ernest — retirer la complexité technique au restaurateur indépendant en reliant commande directe, caisse, cuisine et écrans muraux. Préciser clairement le statut : projet personnel de démonstration, 0 client, non certifié NF525.
- **0:35 – 1:30 (Borne & Caisse POS)** : composer une commande avec suppléments sur la borne, montrer la ventilation multi-TVA et la réception instantanée sur la caisse POS (`02-caisse-pos.png`).
- **1:30 – 2:30 (Cuisine KDS & Retrait)** : montrer l'arrivée du ticket sur le KDS 3 colonnes (`03-cuisine-kds.png`), passage au four puis au comptoir, et synchronisation de l'appel client.
- **2:30 – 3:20 (Studio Écrans Menus 4K)** : ouvrir `/tv-studio` (`04-studio-menus-4k.png`), basculer entre un pack portrait 9:16 et un style pizzeria/brasserie.
- **3:20 – 4:15 (Architecture, tests & limites honnêtes)** : montrer `npm test` (46/46 tests passants), le chaînage SHA-256, la protection locale par IP/appairage, et conclure sur les limites réelles (paiements non configurés, pas de certification NF525, étude de marché ayant motivé le Scénario C).
